"""Giden webhook'lar: eşleşme, sahiplenme, onay, teslim ve mesaj olaylarını dış sistemlere bildirir
(Discord/Slack köprüsü, n8n, kampüs bildirim servisi...).

Her istek gövdesi HMAC-SHA256 ile imzalanır: `X-Kayip-Signature: sha256=<hex>`. Alıcı aynı
WEBHOOK_SECRET ile gövdeyi imzalayıp karşılaştırarak isteğin bizden geldiğini doğrular.

Gövdede gizli bilgi, iletişim bilgisi ve mesaj metni yoktur; yalnız olay, kimlikler ve başlıklar.
Gönderim arka plan iş parçacığında yapılır, başarısız olursa istek akışını bozmaz.
"""
import hashlib
import hmac
import json
import logging
import threading
from datetime import datetime, timezone

import httpx

from .config import settings

log = logging.getLogger(__name__)

EVENTS = {"report.created", "match.created", "match.confirmed", "chat.rejected", "match.approved", "match.returned", "message.created", "delivery.proposed", "delivery.confirmed", "delivery.reschedule_requested"}


def sign(body: bytes) -> str:
    return "sha256=" + hmac.new(settings.webhook_secret.encode(), body, hashlib.sha256).hexdigest()


def _deliver(url: str, body: bytes, event: str) -> None:
    try:
        resp = httpx.post(url, content=body, timeout=10, headers={
            "Content-Type": "application/json",
            "X-Kayip-Event": event,
            "X-Kayip-Signature": sign(body),
        })
        log.info("webhook %s -> %s: %s", event, url, resp.status_code)
    except Exception as exc:
        log.warning("webhook %s -> %s başarısız: %s", event, url, exc)


def emit(event: str, data: dict) -> None:
    assert event in EVENTS, event
    if not settings.webhook_url_list:
        return
    body = json.dumps({
        "event": event,
        "at": datetime.now(timezone.utc).isoformat(),
        "data": data,
    }, ensure_ascii=False).encode()
    for url in settings.webhook_url_list:
        threading.Thread(target=_deliver, args=(url, body, event), daemon=True).start()


def match_payload(m) -> dict:
    return {
        "match_id": m.id,
        "status": m.status,
        "score_percent": round(m.score * 100),
        "owner_ok": m.owner_ok, "finder_ok": m.finder_ok,
        "lost_item": {"id": m.lost_item.id, "title": m.lost_item.title, "category": m.lost_item.category},
        "found_item": {"id": m.found_item.id, "title": m.found_item.title, "category": m.found_item.category},
    }
