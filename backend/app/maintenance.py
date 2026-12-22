"""Periyodik bakım (API süreci içinde, saatlik):

- Süresi dolan açık ilanın sahibine bir kez "Hâlâ arıyor musun?" sorulur (canlı + push).
- Soru `listing_grace_days` gün cevapsız kalırsa ilan kapanır; havuz eski ilanlarla kirlenmez.
- Günde bir kez açık kayıp ilanları yeniden eşleştirilir: ağırlık/eşik değişince ya da eski ilan
  yeni bulunanlarla kaçırıldıysa yakalanır. `run_matching` var olan eşleşmeyi tekrar açmaz.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from .config import settings
from .db import SessionLocal
from .matching import run_matching
from .models import Item
from .notifications import push
from .realtime import hub

log = logging.getLogger(__name__)
_last_rematch: datetime | None = None


def expire_listings(now: datetime | None = None) -> tuple[int, int]:
    """(hatırlatılan, kapanan) sayısını döner."""
    now = now or datetime.now(timezone.utc)
    reminded = closed = 0
    with SessionLocal() as db:
        due = db.scalars(select(Item).where(
            Item.status == "open", Item.reminded_at.is_(None), Item.active_until <= now)).all()
        for it in due:
            it.reminded_at = now
            reminded += 1
        stale = db.scalars(select(Item).where(
            Item.status == "open", Item.reminded_at <= now - timedelta(days=settings.listing_grace_days))).all()
        for it in stale:
            it.status = "closed"
            closed += 1
        db.commit()
        for it in due:
            hub.publish(it.owner_id, {"type": "item", "event": "item.reminder", "item_id": it.id, "title": it.title})
            push([it.owner_id], "item.reminder", it.title, {"item_id": it.id})
        for it in stale:
            hub.publish(it.owner_id, {"type": "item", "event": "item.expired", "item_id": it.id, "title": it.title})
    return reminded, closed


def rematch_open_items() -> int:
    with SessionLocal() as db:
        ids = db.scalars(select(Item.id).where(Item.status == "open", Item.kind == "lost")).all()
        return sum(run_matching(db, i) for i in ids)


def run_once() -> None:
    global _last_rematch
    reminded, closed = expire_listings()
    now = datetime.now(timezone.utc)
    created = 0
    if _last_rematch is None or now - _last_rematch >= timedelta(hours=settings.rematch_hours):
        created = rematch_open_items()
        _last_rematch = now
    if reminded or closed or created:
        log.info("bakım: %d hatırlatma, %d kapanan ilan, %d yeni eşleşme", reminded, closed, created)


async def loop() -> None:
    while True:
        try:
            await asyncio.to_thread(run_once)
        except Exception:  # bakım hatası API'yi düşürmesin
            log.exception("bakım döngüsü hatası")
        await asyncio.sleep(settings.maintenance_minutes * 60)
