"""Sahiplenme akışı (hırsızlık önleme).

- Ortada herkese açık ilan listesi yok; kimse "bulunanlar"a göz atıp sahiplenemez.
- Eşleşmeyi sistem önerir; kayıp sahibi bulunan eşyanın yalnız genel bilgilerini görür
  (kategori, renk, yer, tarih). Fotoğraf ve açıklama gizli.
- Sahibi "Bu benim" derken kanıt mesajı yazar (içinde ne vardı, ayırt edici iz vb.).
- Bulan kişi bu mesajı ve sahibin gizli bilgilerini elindeki eşyayla karşılaştırıp onaylar.
- Onaydan sonra iki taraf birbirinin iletişim bilgisini ve fotoğrafı görür.
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Item, Match, Message, User
from ..schemas import ClaimIn, Contact, ConversationOut, CounterpartItem, MatchOut, MessageIn, MessageOut
from ..security import current_user
from ..webhooks import emit, match_payload

router = APIRouter(tags=["matches"])

REVEALED = ("approved", "returned")
# Yazışma sahiplenme talebiyle açılır: bulan kişi onaylamadan önce soru sorabilsin.
CHAT_OPEN = ("claimed", "approved", "returned")


def match_out(m: Match, user: User, db: Session | None = None) -> MatchOut:
    role = "owner" if m.lost_item.owner_id == user.id else "finder"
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
        # Bulan kişi elindeki eşyayı doğrulayabilmek için kayıp ilanını tam görür;
        # sahibin gizli bilgileri yalnız sahiplenme talebi geldiğinde açılır.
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
        other=counterpart, claim_message=m.claim_message if role == "finder" or m.status != "suggested" else None,
        contact=contact,
        can_message=m.status in ("claimed", "approved"),
        message_count=db.scalar(select(func.count()).select_from(Message).where(Message.match_id == m.id)) if db else 0,
    )


def visible():
    """Eşik altındaki öneriler gösterilmez; başlamış bir akış (talep, onay) eşikten bağımsız görünür."""
    return or_(Match.score >= settings.match_show_score, Match.status != "suggested")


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
                            Match.status != "rejected", visible())
    if item.kind == "found":
        # Bulan kişi önerileri değil, gelen sahiplenme taleplerini görür.
        q = q.where(Match.status != "suggested")
    return [match_out(m, user) for m in db.scalars(q.order_by(Match.score.desc()))]


@router.get("/conversations", response_model=list[ConversationOut])
def conversations(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Yazışması açık eşleşmeler, son mesaja göre. Okunmamış = son kendi mesajımdan sonra gelenler."""
    mine = select(Item.id).where(Item.owner_id == user.id)
    ms = db.scalars(select(Match).where(
        or_(Match.lost_item_id.in_(mine), Match.found_item_id.in_(mine)), Match.status.in_(CHAT_OPEN))).all()
    out = []
    for m in ms:
        rows = db.scalars(select(Message).where(Message.match_id == m.id).order_by(Message.created_at)).all()
        last = rows[-1] if rows else None
        last_mine = max((i for i, r in enumerate(rows) if r.sender_id == user.id), default=-1)
        unread = sum(1 for r in rows[last_mine + 1:] if r.sender_id != user.id)
        mo = match_out(m, user)
        mine_item = m.lost_item if mo.role == "owner" else m.found_item
        out.append(ConversationOut(
            match_id=m.id, status=m.status, role=mo.role, kind=mine_item.kind, title=mine_item.title,
            last_body=last.body if last else None, last_at=last.created_at if last else m.claimed_at or m.created_at,
            last_mine=bool(last and last.sender_id == user.id), unread=unread,
        ))
    return sorted(out, key=lambda c: c.last_at, reverse=True)


@router.get("/matches/{match_id}", response_model=MatchOut)
def get_match(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return match_out(_get(db, match_id, user), user, db)


@router.post("/matches/{match_id}/claim", response_model=MatchOut)
def claim(match_id: int, body: ClaimIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.lost_item.owner_id != user.id:
        raise HTTPException(403, "Yalnız kayıp ilanının sahibi sahiplenebilir")
    if m.status != "suggested":
        raise HTTPException(409, "Bu eşleşme için zaten işlem yapılmış")
    day_ago = datetime.now(timezone.utc) - timedelta(days=1)
    recent = db.scalar(select(func.count()).select_from(Match).join(Match.lost_item).where(
        Item.owner_id == user.id, Match.claimed_at >= day_ago))
    if recent >= settings.max_claims_per_day:
        raise HTTPException(429, "Günlük sahiplenme sınırına ulaştın")
    m.status, m.claim_message, m.claimed_at = "claimed", body.message.strip(), datetime.now(timezone.utc)
    db.commit()
    emit("match.claimed", match_payload(m))
    return match_out(m, user, db)


@router.post("/matches/{match_id}/approve", response_model=MatchOut)
def approve(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.found_item.owner_id != user.id:
        raise HTTPException(403, "Yalnız bulan kişi onaylayabilir")
    if m.status != "claimed":
        raise HTTPException(409, "Onaylanacak sahiplenme talebi yok")
    m.status = "approved"
    m.lost_item.status = m.found_item.status = "matched"
    # Aynı eşya için bekleyen diğer talepler reddedilir.
    for other in db.scalars(select(Match).where(
            or_(Match.found_item_id == m.found_item_id, Match.lost_item_id == m.lost_item_id),
            Match.id != m.id, Match.status.in_(["suggested", "claimed"]))):
        other.status = "rejected"
    db.commit()
    emit("match.approved", match_payload(m))
    return match_out(m, user, db)


@router.post("/matches/{match_id}/reject", response_model=MatchOut)
def reject(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status not in ("suggested", "claimed"):
        raise HTTPException(409, "Bu eşleşme reddedilemez")
    m.status = "rejected"
    db.commit()
    emit("match.rejected", match_payload(m))
    return match_out(m, user, db)


@router.post("/matches/{match_id}/returned", response_model=MatchOut)
def returned(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status != "approved":
        raise HTTPException(409, "Önce eşleşme onaylanmalı")
    m.status = "returned"
    m.lost_item.status = m.found_item.status = "returned"
    db.commit()
    emit("match.returned", match_payload(m))
    return match_out(m, user, db)


def _sender_label(m: Match, sender_id: int) -> str:
    owner = sender_id == m.lost_item.owner_id
    if m.status in REVEALED:
        return (m.lost_item.owner if owner else m.found_item.owner).full_name
    return "Eşya sahibi" if owner else "Bulan kişi"


@router.get("/matches/{match_id}/messages", response_model=list[MessageOut])
def list_messages(match_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    rows = db.scalars(select(Message).where(Message.match_id == m.id).order_by(Message.created_at)).all()
    return [MessageOut(id=r.id, mine=r.sender_id == user.id, sender=_sender_label(m, r.sender_id),
                       body=r.body, created_at=r.created_at) for r in rows]


@router.post("/matches/{match_id}/messages", response_model=MessageOut)
def send_message(match_id: int, body: MessageIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = _get(db, match_id, user)
    if m.status not in ("claimed", "approved"):
        raise HTTPException(409, "Mesajlaşma sahiplenme talebinden sonra açılır")
    minute_ago = datetime.now(timezone.utc) - timedelta(minutes=1)
    recent = db.scalar(select(func.count()).select_from(Message).where(
        Message.sender_id == user.id, Message.created_at >= minute_ago))
    if recent >= 20:
        raise HTTPException(429, "Çok hızlı mesaj gönderiyorsun")
    msg = Message(match_id=m.id, sender_id=user.id, body=body.body.strip())
    db.add(msg)
    db.commit()
    emit("message.created", {**match_payload(m), "message_id": msg.id,
                             "from": "owner" if user.id == m.lost_item.owner_id else "finder"})
    return MessageOut(id=msg.id, mine=True, sender=_sender_label(m, user.id), body=msg.body, created_at=msg.created_at)
