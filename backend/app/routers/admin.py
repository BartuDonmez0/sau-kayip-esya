"""Yönetici paneli: yalnız izleme. Tüm kullanıcılar, ilanlar, eşleşmeler (skor ve bileşenleriyle,
eşik altı adaylar dahil) ve sohbetler. Yönetici ilan vermez, eşleşmeye taraf olmaz."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from datetime import datetime, timezone

from ..models import Item, Match, Message, Report, User
from ..schemas import AdminItem, AdminMatch, AdminMessage, AdminReport, AdminStats, AdminUser, SuspendIn
from ..security import current_admin

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(current_admin)])


def _item(i: Item) -> AdminItem:
    return AdminItem(
        id=i.id, kind=i.kind, status=i.status, category=i.category, title=i.title, description=i.description,
        color=i.color, location_name=i.location_name, event_date=i.event_date, secret_details=i.secret_details,
        has_photo=i.photo_path is not None, owner_id=i.owner_id, owner_name=i.owner.full_name,
        owner_email=i.owner.email, created_at=i.created_at,
    )


def _match(m: Match, db: Session) -> AdminMatch:
    last = db.scalar(select(Message.created_at).where(Message.match_id == m.id).order_by(Message.created_at.desc()).limit(1))
    return AdminMatch(
        id=m.id, status=m.status, score=m.score, percent=round(m.score * 100),
        auto=m.score >= settings.auto_match_score, owner_ok=m.owner_ok, finder_ok=m.finder_ok, parts=m.breakdown.get("parts", {}),
        visual_meta=m.breakdown.get("visual_meta"),
        reasons=m.breakdown.get("reasons", []), lost=_item(m.lost_item), found=_item(m.found_item),
        message_count=db.scalar(select(func.count()).select_from(Message).where(Message.match_id == m.id)),
        created_at=m.created_at, last_message_at=last,
    )


@router.get("/stats", response_model=AdminStats)
def stats(db: Session = Depends(get_db)):
    count = lambda q: db.scalar(select(func.count()).select_from(q.subquery()))  # noqa: E731
    by_status = dict(db.execute(select(Match.status, func.count()).group_by(Match.status)).all())
    return AdminStats(
        users=count(select(User.id).where(User.is_admin.is_(False))),
        lost_open=count(select(Item.id).where(Item.kind == "lost", Item.status == "open")),
        found_open=count(select(Item.id).where(Item.kind == "found", Item.status == "open")),
        items_total=count(select(Item.id)),
        matches=by_status, messages=count(select(Message.id)),
        auto_match_percent=round(settings.auto_match_score * 100),
        reports_open=count(select(Report.id).where(Report.status == "open")),
    )


@router.get("/users", response_model=list[AdminUser])
def users(db: Session = Depends(get_db)):
    rows = db.scalars(select(User).where(User.is_admin.is_(False)).order_by(User.created_at.desc())).all()
    out = []
    for u in rows:
        kinds = dict(db.execute(select(Item.kind, func.count()).where(Item.owner_id == u.id).group_by(Item.kind)).all())
        reports = db.scalar(select(func.count()).select_from(Report).where(
            Report.reported_id == u.id, Report.status == "open"))
        out.append(AdminUser(id=u.id, email=u.email, full_name=u.full_name, phone=u.phone, created_at=u.created_at,
                             lost=kinds.get("lost", 0), found=kinds.get("found", 0),
                             suspended=u.suspended, reports=reports))
    return out


@router.get("/users/{user_id}/items", response_model=list[AdminItem])
def user_items(user_id: int, db: Session = Depends(get_db)):
    return [_item(i) for i in db.scalars(select(Item).where(Item.owner_id == user_id).order_by(Item.created_at.desc()))]


@router.get("/items", response_model=list[AdminItem])
def items(db: Session = Depends(get_db)):
    return [_item(i) for i in db.scalars(select(Item).order_by(Item.created_at.desc()))]


@router.get("/matches", response_model=list[AdminMatch])
def matches(db: Session = Depends(get_db)):
    """Tüm eşleşmeler: otomatik kurulanlar ve eşik altında kalan adaylar, yüksek skor üstte."""
    return [_match(m, db) for m in db.scalars(select(Match).order_by(Match.score.desc()))]


@router.get("/matches/{match_id}", response_model=AdminMatch)
def match(match_id: int, db: Session = Depends(get_db)):
    m = db.get(Match, match_id)
    if m is None:
        raise HTTPException(404, "Eşleşme bulunamadı")
    return _match(m, db)


@router.get("/matches/{match_id}/messages", response_model=list[AdminMessage])
def messages(match_id: int, db: Session = Depends(get_db)):
    m = db.get(Match, match_id)
    if m is None:
        raise HTTPException(404, "Eşleşme bulunamadı")
    rows = db.scalars(select(Message).where(Message.match_id == m.id).order_by(Message.created_at)).all()
    owner_id = m.lost_item.owner_id
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_({r.sender_id for r in rows})))}
    return [AdminMessage(id=r.id, sender_name=users[r.sender_id].full_name,
                         sender_role="owner" if r.sender_id == owner_id else "finder",
                         body=r.body, created_at=r.created_at, read=r.read_at is not None) for r in rows]


def _report(r: Report) -> AdminReport:
    return AdminReport(
        id=r.id, match_id=r.match_id, match_title=f"{r.match.lost_item.title} ↔ {r.match.found_item.title}",
        reporter_id=r.reporter_id, reporter_name=r.reporter.full_name,
        reported_id=r.reported_id, reported_name=r.reported.full_name, reported_suspended=r.reported.suspended,
        reason=r.reason, note=r.note, blocked=r.blocked, status=r.status, created_at=r.created_at,
    )


@router.get("/reports", response_model=list[AdminReport])
def reports(db: Session = Depends(get_db)):
    """Şikayetler: açıklar üstte, en yeni önce."""
    rows = db.scalars(select(Report).order_by((Report.status == "resolved"), Report.created_at.desc())).all()
    return [_report(r) for r in rows]


@router.post("/reports/{report_id}/resolve", response_model=AdminReport)
def resolve_report(report_id: int, db: Session = Depends(get_db)):
    r = db.get(Report, report_id)
    if r is None:
        raise HTTPException(404, "Şikayet bulunamadı")
    r.status, r.resolved_at = "resolved", datetime.now(timezone.utc)
    db.commit()
    return _report(r)


@router.post("/users/{user_id}/suspend", response_model=AdminUser)
def suspend_user(user_id: int, body: SuspendIn, db: Session = Depends(get_db)):
    """Askıya alınan hesap giriş yapamaz ve mevcut oturumu da 403 alır."""
    u = db.get(User, user_id)
    if u is None or u.is_admin:
        raise HTTPException(404, "Kullanıcı bulunamadı")
    u.suspended = body.suspended
    db.commit()
    return next(x for x in users(db) if x.id == user_id)
