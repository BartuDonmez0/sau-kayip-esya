"""Form yolculuğunun içerik toplamayan, yalnız yöneticiye açık ölçümü."""
from datetime import datetime, timedelta, timezone
from statistics import median
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, Integer, String, UniqueConstraint, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Mapped, Session, mapped_column

from .db import Base, get_db
from .models import Match, User
from .security import current_admin, current_member

router = APIRouter(tags=["journey"])


class JourneySession(Base):
    __tablename__ = "journey_sessions"
    __table_args__ = (UniqueConstraint("user_id", "session_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, index=True)
    session_id: Mapped[str] = mapped_column(String(64))
    kind: Mapped[str] = mapped_column(String(5))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    elapsed_seconds: Mapped[int | None] = mapped_column(Integer)


class JourneyEvent(BaseModel):
    session_id: str = Field(min_length=8, max_length=64, pattern=r"^[a-zA-Z0-9_-]+$")
    kind: Literal["lost", "found"]
    event: Literal["started", "submitted"]
    elapsed_seconds: int | None = Field(default=None, ge=0, le=86400)


@router.post("/journey-events", status_code=204)
def record_event(body: JourneyEvent, user: User = Depends(current_member), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    values = dict(user_id=user.id, session_id=body.session_id, kind=body.kind,
                  started_at=now, submitted_at=None, elapsed_seconds=None)
    if body.event == "submitted":
        values.update(submitted_at=now, elapsed_seconds=body.elapsed_seconds)
        values["started_at"] = now - timedelta(seconds=body.elapsed_seconds or 0)
    stmt = insert(JourneySession).values(**values)
    if body.event == "submitted":
        stmt = stmt.on_conflict_do_update(
            index_elements=[JourneySession.user_id, JourneySession.session_id],
            set_={"submitted_at": now, "elapsed_seconds": body.elapsed_seconds},
            where=JourneySession.submitted_at.is_(None),
        )
    else:
        stmt = stmt.on_conflict_do_nothing(index_elements=[JourneySession.user_id, JourneySession.session_id])
    db.execute(stmt)
    db.commit()


@router.get("/admin/journey-metrics", dependencies=[Depends(current_admin)])
def journey_metrics(db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    since = now - timedelta(days=30)
    base = select(JourneySession).where(JourneySession.started_at >= since)
    rows = list(db.scalars(base).all())
    submitted = [r for r in rows if r.submitted_at is not None]
    durations = [r.elapsed_seconds for r in submitted if r.elapsed_seconds is not None]
    unfinished = sum(r.submitted_at is None and r.started_at < now - timedelta(minutes=30) for r in rows)
    statuses = dict(db.execute(select(Match.status, func.count()).where(Match.created_at >= since).group_by(Match.status)).all())
    return {"started": len(rows), "submitted": len(submitted), "unfinished": unfinished,
            "median_seconds": median(durations) if durations else None,
            "rejected": statuses.get("rejected", 0), "returned": statuses.get("returned", 0),
            "resolved": statuses.get("returned", 0) + statuses.get("rejected", 0)}
