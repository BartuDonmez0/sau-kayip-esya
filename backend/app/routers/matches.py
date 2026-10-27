"""Eşleşme, sohbet isteği ve teslim akışı (hırsızlık önleme).

    suggested ──istek──► requested ──kabul──► chatting ──bulan onaylar──► approved ──► returned
         └───────────── ret (her aşamada, approved öncesi) ─────────────► rejected

- Herkese açık ilan listesi yok; eşleşmeyi sistem önerir.
- İki taraftan biri kısa bir mesajla sohbet isteği gönderir; karşı taraf kabul eder ya da reddeder.
  Kayıp sahibi istekte eşyanın kendisine ait olduğunu gösteren bir ayrıntı yazar.
- Sohbet kabulle açılır; o ana kadar taraflar yalnız rolüyle görünür.
- Teslimi yalnız bulan kişi onaylar; ad, iletişim ve fotoğraf ancak o zaman açılır.
- Her adım canlı kanaldan (WebSocket) iki tarafa, webhook'tan dış sistemlere bildirilir.
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Item, Match, Message, User
from ..realtime import hub
from ..schemas import ChatSummary, ClaimIn, Contact, CounterpartItem, MatchOut, MessageIn, MessageOut
from ..security import current_user, user_id_from_token
from ..webhooks import emit, match_payload

router = APIRouter(tags=["matches"])

REVEALED = ("approved", "returned")
CHAT_OPEN = ("chatting", "approved")
OPEN = ("suggested", "requested", "chatting")


def role_of(m: Match, user_id: int) -> str:
    return "owner" if m.lost_item.owner_id == user_id else "finder"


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
        # sahibin gizli bilgileri yalnız istek/sohbet başladıktan sonra açılır.
        counterpart.description = other.description
        if m.status != "suggested":
            counterpart.secret_details = other.secret_details
    contact = None
    if revealed:
        u = other.owner
        contact = Contact(full_name=u.full_name, email=u.email, phone=u.phone)
    return MatchOut(
        id=m.id, status=m.status, score=m.score, percent=round(m.score * 100),
        reasons=m.breakdown.get("reasons", []), role=role, my_item_id=mine.id,
        other=counterpart, claim_message=m.claim_message, requested_by=m.requested_by,
        contact=contact,
        can_message=m.status in CHAT_OPEN,
        message_count=db.scalar(select(func.count()).select_from(Message).where(Message.match_id == m.id)) if db else 0,
        other_online=hub.online(other.owner_id),
    )


def notify(m: Match, event: str, actor_id: int | None = None) -> None:
    """Durum değişikliğini iki tarafa canlı, dış sistemlere webhook ile duyurur."""
    emit(event, match_payload(m))
    for item, other in ((m.lost_item, m.found_item), (m.found_item, m.lost_item)):
        hub.publish(item.owner_id, {
            "type": "match", "event": event, "match_id": m.id, "status": m.status,
            "title": other.title, "by_me": actor_id == item.owner_id,
        })


def _get(db: Session, match_id: int, user: User) -> Match:
    m = db.get(Match, match_id)
    if m is None or user.id not in (m.lost_item.owner_id, m.found_item.owner_id):
        raise HTTPException(404, "Eşleşme bulunamadı")
    return m


@router.get("/items/{item_id}/matches", response_model=list[MatchOut])
def item_matches(item_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    item = db.get(Item, item_id)
    if item is None or item.owner_id != user.id:
        raise HTTPException(404, "İlan bulunamadı")
    q = select(Match).where(or_(Match.lost_item_id == item_id, Match.found_item_id == item_id),
                            Match.status != "rejected")
    return [match_out(m, user, db) for m in db.scalars(q.order_by(Match.score.desc()))]


@router.get("/matches/{match_id}", response_model=MatchOut)
def get_match(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return match_out(_get(db, match_id, user), user, db)


@router.post("/matches/{match_id}/request", response_model=MatchOut)
def request_chat(match_id: int, body: ClaimIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status != "suggested":
        raise HTTPException(409, "Bu eşleşme için zaten istek var")
    day_ago = datetime.now(timezone.utc) - timedelta(days=1)
    my_items = select(Item.id).where(Item.owner_id == user.id)
    recent = db.scalar(select(func.count()).select_from(Match).where(
        Match.claimed_at >= day_ago,
        or_(and_(Match.requested_by == "owner", Match.lost_item_id.in_(my_items)),
            and_(Match.requested_by == "finder", Match.found_item_id.in_(my_items)))))
    if recent >= settings.max_claims_per_day:
        raise HTTPException(429, "Günlük istek sınırına ulaştın")
    m.status, m.requested_by = "requested", role_of(m, user.id)
    m.claim_message, m.claimed_at = body.message.strip(), datetime.now(timezone.utc)
    db.commit()
    notify(m, "chat.requested", user.id)
    return match_out(m, user, db)


@router.post("/matches/{match_id}/accept", response_model=MatchOut)
def accept_chat(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status != "requested":
        raise HTTPException(409, "Bekleyen sohbet isteği yok")
    if role_of(m, user.id) == m.requested_by:
        raise HTTPException(403, "İsteği karşı taraf kabul etmeli")
    m.status = "chatting"
    db.commit()
    notify(m, "chat.accepted", user.id)
    return match_out(m, user, db)


@router.post("/matches/{match_id}/reject", response_model=MatchOut)
def reject(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status not in OPEN:
        raise HTTPException(409, "Bu eşleşme reddedilemez")
    m.status = "rejected"
    db.commit()
    notify(m, "chat.rejected", user.id)
    return match_out(m, user, db)


@router.post("/matches/{match_id}/approve", response_model=MatchOut)
def approve(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.found_item.owner_id != user.id:
        raise HTTPException(403, "Teslimi yalnız bulan kişi onaylar")
    if m.status != "chatting":
        raise HTTPException(409, "Önce sohbet başlamalı")
    m.status = "approved"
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


@router.post("/matches/{match_id}/returned", response_model=MatchOut)
def returned(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status != "approved":
        raise HTTPException(409, "Önce teslim onaylanmalı")
    m.status = "returned"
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
def list_messages(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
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
def chats(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """WhatsApp tarzı sohbet listesi: istek gönderilmiş ya da sohbeti açık eşleşmeler, en yeni üstte."""
    my_items = select(Item.id).where(Item.owner_id == user.id)
    rows = db.scalars(select(Match).where(
        or_(Match.lost_item_id.in_(my_items), Match.found_item_id.in_(my_items)),
        Match.status.in_(["requested", "chatting", "approved", "returned"]))).all()
    out = []
    for m in rows:
        role = role_of(m, user.id)
        other = m.found_item if role == "owner" else m.lost_item
        last = db.scalar(select(Message).where(Message.match_id == m.id).order_by(Message.created_at.desc()).limit(1))
        unread = db.scalar(select(func.count()).select_from(Message).where(
            Message.match_id == m.id, Message.sender_id != user.id, Message.read_at.is_(None)))
        out.append(ChatSummary(
            match_id=m.id, status=m.status, role=role, title=other.title, category=other.category,
            name=_sender_label(m, other.owner_id), percent=round(m.score * 100),
            last_message=last.body if last else m.claim_message,
            last_at=last.created_at if last else m.claimed_at,
            unread=unread, pending_my_answer=m.status == "requested" and m.requested_by != role,
            other_online=hub.online(other.owner_id),
        ))
    return sorted(out, key=lambda c: c.last_at or datetime.min.replace(tzinfo=timezone.utc), reverse=True)


@router.post("/matches/{match_id}/messages", response_model=MessageOut)
def send_message(match_id: int, body: MessageIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status not in CHAT_OPEN:
        raise HTTPException(409, "Sohbet, istek kabul edilince açılır")
    minute_ago = datetime.now(timezone.utc) - timedelta(minutes=1)
    recent = db.scalar(select(func.count()).select_from(Message).where(
        Message.sender_id == user.id, Message.created_at >= minute_ago))
    if recent >= 20:
        raise HTTPException(429, "Çok hızlı mesaj gönderiyorsun")
    msg = Message(match_id=m.id, sender_id=user.id, body=body.body.strip())
    db.add(msg)
    db.commit()
    emit("message.created", {**match_payload(m), "message_id": msg.id, "from": role_of(m, user.id)})
    for uid in (m.lost_item.owner_id, m.found_item.owner_id):
        hub.publish(uid, {"type": "message", "match_id": m.id,
                          "message": _message_out(m, msg, uid).model_dump(mode="json")})
    return _message_out(m, msg, user.id)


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
