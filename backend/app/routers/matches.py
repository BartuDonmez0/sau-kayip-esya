"""Eşleşme, sohbet ve teslim akışı (hırsızlık önleme).

    (skor ≥ eşik) chatting ──iki taraf onaylar──► approved ──bulan, sahibin teslim kodunu girer──► returned
                     └── ret / şikayetle engelle ──► rejected

- Herkese açık ilan listesi yok; eşleşmeyi sistem kurar, kullanıcı skor görmez.
- Onaya kadar taraflar yalnız rolüyle görünür; ad, iletişim ve fotoğraf çift onaydan sonra açılır.
- Çift onayda 4 haneli teslim kodu üretilir, yalnız sahibe gösterilir. Bulan kişi buluşmada bu kodu
  girince teslim kesinleşir: kod yanlışsa ya da hiç buluşulmadıysa "teslim edildi" işaretlenemez.
- Her adım canlı kanaldan (WebSocket) iki tarafa, push ile kapalı uygulamaya, webhook'tan dış sistemlere gider.
"""
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Item, Match, Message, Report, User
from ..notifications import push
from ..realtime import hub
from ..schemas import (ChatSummary, Contact, CounterpartItem, DeliveryPlanIn, DeliveryPlanOut,
                       DeliveryResponseIn, HandoverIn, MatchOut, MessageIn, MessageOut, ReportIn)
from ..security import current_member, user_id_from_token
from ..webhooks import emit, match_payload

router = APIRouter(tags=["matches"])

REVEALED = ("approved", "returned")
CHAT_OPEN = ("chatting", "approved")
OPEN = ("suggested", "requested", "chatting")
SHOWN = ("chatting", "approved", "returned")  # kullanıcı yalnız bunları görür; aday ve ret gizli


def role_of(m: Match, user_id: int) -> str:
    return "owner" if m.lost_item.owner_id == user_id else "finder"


def _reported(db: Session | None, m: Match, user: User) -> bool:
    if db is None:
        return False
    return db.scalar(select(func.count()).select_from(Report).where(
        Report.match_id == m.id, Report.reporter_id == user.id)) > 0


def match_out(m: Match, user: User, db: Session | None = None) -> MatchOut:
    role = role_of(m, user.id)
    mine, other = (m.lost_item, m.found_item) if role == "owner" else (m.found_item, m.lost_item)
    revealed = m.status in REVEALED
    counterpart = CounterpartItem(
        id=other.id, category=other.category, title=other.title, color=other.color,
        location_name=other.location_name, event_date=other.event_date,
    )
    if revealed:
        counterpart.description = other.description or other.ai_description
        counterpart.has_photo = other.photo_path is not None
    if role == "finder":
        # Bulan kişi elindeki eşyayı doğrulayabilmek için kayıp ilanını görür;
        # sahibin gizli bilgileri yalnız eşleşme kurulduktan (sohbet açıldıktan) sonra görünür.
        counterpart.description = other.description
        if m.status in SHOWN:
            counterpart.secret_details = other.secret_details
    contact = None
    if revealed:
        u = other.owner
        contact = Contact(full_name=u.full_name, email=u.email, phone=u.phone)
    return MatchOut(
        id=m.id, status=m.status, role=role, my_item_id=mine.id, other=counterpart, contact=contact,
        can_message=m.status in CHAT_OPEN,
        my_ok=m.owner_ok if role == "owner" else m.finder_ok,
        other_ok=m.finder_ok if role == "owner" else m.owner_ok,
        message_count=db.scalar(select(func.count()).select_from(Message).where(Message.match_id == m.id)) if db else 0,
        other_online=hub.online(other.owner_id),
        delivery_plan=(DeliveryPlanOut(
            meeting_place=m.delivery_meeting_place, proposed_at=m.delivery_proposed_at,
            proposed_by=("owner" if m.delivery_proposed_by == m.lost_item.owner_id else "finder"),
            status=m.delivery_status,
        ) if m.status in REVEALED and m.delivery_status else None),
        handover_code=m.handover_code if role == "owner" and m.status == "approved" else None,
        reported=_reported(db, m, user),
    )


def notify(m: Match, event: str, actor_id: int | None = None) -> None:
    """Durum değişikliğini iki tarafa canlı, dış sistemlere webhook ile duyurur."""
    emit(event, match_payload(m))
    for item, other in ((m.lost_item, m.found_item), (m.found_item, m.lost_item)):
        hub.publish(item.owner_id, {
            "type": "match", "event": event, "match_id": m.id, "status": m.status,
            "title": other.title, "by_me": actor_id == item.owner_id,
        })
        if actor_id != item.owner_id:
            push([item.owner_id], event, other.title, {"match_id": m.id})


def _get(db: Session, match_id: int, user: User) -> Match:
    m = db.get(Match, match_id)
    if m is None or user.id not in (m.lost_item.owner_id, m.found_item.owner_id) or m.status not in SHOWN + ("rejected",):
        raise HTTPException(404, "Eşleşme bulunamadı")
    return m


def _get_for_update(db: Session, match_id: int, user: User) -> Match:
    m = db.scalar(select(Match).where(Match.id == match_id).with_for_update())
    if m is None or user.id not in (m.lost_item.owner_id, m.found_item.owner_id) or m.status not in SHOWN + ("rejected",):
        raise HTTPException(404, "Eşleşme bulunamadı")
    return m


@router.get("/items/{item_id}/matches", response_model=list[MatchOut])
def item_matches(item_id: int, user: User = Depends(current_member), db: Session = Depends(get_db)):
    item = db.get(Item, item_id)
    if item is None or item.owner_id != user.id:
        raise HTTPException(404, "İlan bulunamadı")
    q = select(Match).where(or_(Match.lost_item_id == item_id, Match.found_item_id == item_id),
                            Match.status.in_(SHOWN))
    return [match_out(m, user, db) for m in db.scalars(q.order_by(Match.created_at.desc()))]


@router.get("/matches/{match_id}", response_model=MatchOut)
def get_match(match_id: int, user: User = Depends(current_member), db: Session = Depends(get_db)):
    return match_out(_get(db, match_id, user), user, db)


@router.post("/matches/{match_id}/reject", response_model=MatchOut)
def reject(match_id: int, user: User = Depends(current_member), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status != "chatting":
        raise HTTPException(409, "Bu eşleşme artık kapatılamaz")
    m.status = "rejected"
    db.commit()
    notify(m, "chat.rejected", user.id)
    return match_out(m, user, db)


@router.post("/matches/{match_id}/approve", response_model=MatchOut)
def approve(match_id: int, user: User = Depends(current_member), db: Session = Depends(get_db)):
    """İki taraflı onay: her taraf kendi onayını verir; ikisi de onaylayınca eşleşme kesinleşir,
    ad ve iletişim bilgileri karşılıklı açılır."""
    m = _get(db, match_id, user)
    if m.status != "chatting":
        raise HTTPException(409, "Bu eşleşme onaylanamaz")
    if role_of(m, user.id) == "owner":
        m.owner_ok = True
    else:
        m.finder_ok = True
    if not (m.owner_ok and m.finder_ok):
        db.commit()
        notify(m, "match.confirmed", user.id)
        return match_out(m, user, db)
    m.status = "approved"
    m.handover_code = f"{secrets.randbelow(10_000):04d}"
    m.lost_item.status = m.found_item.status = "matched"
    # Aynı eşya için açık kalan diğer eşleşmeler kapanır.
    for other in db.scalars(select(Match).where(
            or_(Match.found_item_id == m.found_item_id, Match.lost_item_id == m.lost_item_id),
            Match.id != m.id, Match.status.in_(OPEN))):
        other.status = "rejected"
        notify(other, "chat.rejected")
    db.commit()
    notify(m, "match.approved", user.id)
    return match_out(m, user, db)


@router.post("/matches/{match_id}/delivery-plan", response_model=MatchOut)
def propose_delivery(match_id: int, body: DeliveryPlanIn, user: User = Depends(current_member), db: Session = Depends(get_db)):
    """Approved match participants can set a private delivery proposal."""
    m = _get_for_update(db, match_id, user)
    if m.status != "approved":
        raise HTTPException(409, "Önce iki taraf da eşleşmeyi onaylamalı")
    if body.proposed_at.tzinfo is None or body.proposed_at.utcoffset() is None:
        raise HTTPException(422, "Teslim zamanı saat dilimi içermeli")
    if body.proposed_at <= datetime.now(timezone.utc):
        raise HTTPException(422, "Teslim zamanı gelecekte olmalı")
    expired = m.delivery_proposed_at is not None and m.delivery_proposed_at <= datetime.now(timezone.utc)
    if m.delivery_status is None or m.delivery_status == "confirmed" or expired:
        pass
    elif m.delivery_status == "reschedule_requested" and m.delivery_proposed_by != user.id:
        raise HTTPException(409, "Teslim saatini eşleşme sahibi onaylamalı")
    else:
        raise HTTPException(409, "Teslim planı zaten bekliyor veya onaylandı")
    m.delivery_meeting_place = body.meeting_place.strip()
    if not m.delivery_meeting_place:
        raise HTTPException(422, "Buluşma yeri gerekli")
    m.delivery_proposed_at = body.proposed_at
    m.delivery_proposed_by = user.id
    m.delivery_status = "proposed"
    db.commit()
    notify(m, "delivery.proposed", user.id)
    return match_out(m, user, db)


@router.post("/matches/{match_id}/delivery-plan/confirm", response_model=MatchOut)
def respond_delivery(match_id: int, body: DeliveryResponseIn, user: User = Depends(current_member), db: Session = Depends(get_db)):
    """Counterpart confirms proposal or requests a new time; revised time awaits proposer confirmation."""
    m = _get_for_update(db, match_id, user)
    if m.status != "approved" or m.delivery_status not in ("proposed", "reschedule_requested"):
        raise HTTPException(409, "Bekleyen teslim planı yok")
    if m.delivery_proposed_by == user.id:
        raise HTTPException(403, "Planı yalnız karşı taraf yanıtlayabilir")
    if body.proposed_at is None:
        if m.delivery_proposed_at is None or m.delivery_proposed_at <= datetime.now(timezone.utc):
            raise HTTPException(409, "Teslim planının süresi geçti; yeni plan önerilmeli")
        m.delivery_status = "confirmed"
        event = "delivery.confirmed"
    else:
        if body.proposed_at.tzinfo is None or body.proposed_at.utcoffset() is None:
            raise HTTPException(422, "Teslim zamanı saat dilimi içermeli")
        if body.proposed_at <= datetime.now(timezone.utc):
            raise HTTPException(422, "Teslim zamanı gelecekte olmalı")
        m.delivery_proposed_at = body.proposed_at
        m.delivery_proposed_by = user.id
        m.delivery_status = "reschedule_requested"
        event = "delivery.reschedule_requested"
    db.commit()
    notify(m, event, user.id)
    return match_out(m, user, db)


@router.post("/matches/{match_id}/returned", response_model=MatchOut)
def returned(match_id: int, body: HandoverIn, user: User = Depends(current_member), db: Session = Depends(get_db)):
    """Teslimi bulan kişi, buluşmada sahibin söylediği 4 haneli kodla tamamlar."""
    m = _get_for_update(db, match_id, user)
    if m.status != "approved":
        raise HTTPException(409, "Önce iki taraf da eşleşmeyi onaylamalı")
    if role_of(m, user.id) != "finder":
        raise HTTPException(403, "Teslimi bulan kişi, senin teslim kodunla tamamlar")
    if m.handover_attempts >= settings.handover_max_attempts:
        raise HTTPException(429, "Çok fazla hatalı kod. Yönetimle iletişime geç.")
    if not secrets.compare_digest(body.code, m.handover_code or ""):
        m.handover_attempts += 1
        db.commit()
        left = settings.handover_max_attempts - m.handover_attempts
        raise HTTPException(400, f"Kod yanlış. {left} deneme hakkın kaldı." if left else "Kod yanlış. Deneme hakkın bitti.")
    m.status = "returned"
    m.returned_at = datetime.now(timezone.utc)
    m.lost_item.status = m.found_item.status = "returned"
    db.commit()
    notify(m, "match.returned", user.id)
    return match_out(m, user, db)


def _sender_label(m: Match, sender_id: int) -> str:
    owner = sender_id == m.lost_item.owner_id
    if m.status in REVEALED:
        return (m.lost_item.owner if owner else m.found_item.owner).full_name
    return "Eşya sahibi" if owner else "Bulan kişi"


def _message_out(m: Match, msg: Message, viewer_id: int) -> MessageOut:
    return MessageOut(id=msg.id, mine=msg.sender_id == viewer_id, sender=_sender_label(m, msg.sender_id),
                      body=msg.body, created_at=msg.created_at, read=msg.read_at is not None)


@router.get("/matches/{match_id}/messages", response_model=list[MessageOut])
def list_messages(match_id: int, user: User = Depends(current_member), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    rows = db.scalars(select(Message).where(Message.match_id == m.id).order_by(Message.created_at)).all()
    # Okuyan kişiye gelen mesajlar okundu sayılır; gönderen tarafa ✓✓ olarak canlı bildirilir.
    unread = [r for r in rows if r.sender_id != user.id and r.read_at is None]
    if unread:
        stamp = datetime.now(timezone.utc)
        for r in unread:
            r.read_at = stamp
        db.commit()
        other_id = m.found_item.owner_id if role_of(m, user.id) == "owner" else m.lost_item.owner_id
        hub.publish(other_id, {"type": "read", "match_id": m.id, "ids": [r.id for r in unread]})
    return [_message_out(m, r, user.id) for r in rows]


@router.get("/chats", response_model=list[ChatSummary])
def chats(user: User = Depends(current_member), db: Session = Depends(get_db)):
    """WhatsApp tarzı sohbet listesi: sistemin kurduğu eşleşmeler, en yeni üstte."""
    my_items = select(Item.id).where(Item.owner_id == user.id)
    rows = db.scalars(select(Match).where(
        or_(Match.lost_item_id.in_(my_items), Match.found_item_id.in_(my_items)),
        Match.status.in_(SHOWN))).all()
    out = []
    for m in rows:
        role = role_of(m, user.id)
        other = m.found_item if role == "owner" else m.lost_item
        last = db.scalar(select(Message).where(Message.match_id == m.id).order_by(Message.created_at.desc()).limit(1))
        unread = db.scalar(select(func.count()).select_from(Message).where(
            Message.match_id == m.id, Message.sender_id != user.id, Message.read_at.is_(None)))
        out.append(ChatSummary(
            match_id=m.id, status=m.status, role=role, title=other.title, category=other.category,
            name=_sender_label(m, other.owner_id),
            last_message=last.body if last else None,
            last_at=last.created_at if last else m.created_at,
            unread=unread,
            other_online=hub.online(other.owner_id),
        ))
    return sorted(out, key=lambda c: c.last_at or datetime.min.replace(tzinfo=timezone.utc), reverse=True)


@router.post("/matches/{match_id}/messages", response_model=MessageOut)
def send_message(match_id: int, body: MessageIn, user: User = Depends(current_member), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status not in CHAT_OPEN:
        raise HTTPException(409, "Bu sohbet kapandı")
    minute_ago = datetime.now(timezone.utc) - timedelta(minutes=1)
    recent = db.scalar(select(func.count()).select_from(Message).where(
        Message.sender_id == user.id, Message.created_at >= minute_ago))
    if recent >= 20:
        raise HTTPException(429, "Çok hızlı mesaj gönderiyorsun")
    msg = Message(match_id=m.id, sender_id=user.id, body=body.body.strip())
    db.add(msg)
    db.commit()
    emit("message.created", {**match_payload(m), "message_id": msg.id, "from": role_of(m, user.id)})
    # Uygulaması kapalı olan alıcıya push; metin push'a konmaz (gizlilik).
    other_item = m.found_item if role_of(m, user.id) == "owner" else m.lost_item
    mine_item = m.lost_item if other_item is m.found_item else m.found_item
    if not hub.online(other_item.owner_id):
        push([other_item.owner_id], "message.created", mine_item.title, {"match_id": m.id})
    for uid in (m.lost_item.owner_id, m.found_item.owner_id):
        hub.publish(uid, {"type": "message", "match_id": m.id,
                          "message": _message_out(m, msg, uid).model_dump(mode="json")})
    return _message_out(m, msg, user.id)


@router.post("/matches/{match_id}/report", response_model=MatchOut)
def report(match_id: int, body: ReportIn, user: User = Depends(current_member), db: Session = Depends(get_db)):
    """Karşı tarafı şikayet et; `block` ise sohbet de kapanır (ilan aramaya devam eder)."""
    m = _get(db, match_id, user)
    other_id = m.found_item.owner_id if role_of(m, user.id) == "owner" else m.lost_item.owner_id
    if db.scalar(select(func.count()).select_from(Report).where(
            Report.match_id == m.id, Report.reporter_id == user.id)):
        raise HTTPException(409, "Bu sohbet için zaten şikayette bulundun")
    db.add(Report(match_id=m.id, reporter_id=user.id, reported_id=other_id, reason=body.reason,
                  note=body.note.strip(), blocked=body.block))
    blocked = body.block and m.status in CHAT_OPEN
    if blocked:
        m.status = "rejected"
        for it in (m.lost_item, m.found_item):
            if it.status == "matched":
                it.status = "open"
    db.commit()
    emit("report.created", {"match_id": m.id, "reason": body.reason, "blocked": blocked})
    if blocked:
        notify(m, "chat.rejected", user.id)
    return match_out(m, user, db)


@router.websocket("/ws")
async def live(ws: WebSocket, token: str = ""):
    user_id = user_id_from_token(token)
    if user_id is None:
        await ws.close(code=4401)
        return
    await hub.connect(user_id, ws)
    try:
        while True:
            await ws.receive_text()  # istemci ara sıra "ping" yollar; içerik önemsiz
    except WebSocketDisconnect:
        pass
    finally:
        hub.disconnect(user_id, ws)
