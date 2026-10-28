"""Uygulama kapalıyken bildirim: Expo push.

Yalnız cihaz token'ı kaydolmuş kullanıcılara gider (derlenmiş iOS/Android uygulaması). Web'de
bildirim tarayıcının kendi Notification API'siyle, canlı kanaldan gelen olaydan üretilir.

Gizlilik: push metni Expo/Apple/Google sunucularından geçer; içine mesaj metni, gizli bilgi
veya iletişim bilgisi konmaz. Yalnız olay türü ve ilan başlığı.
"""
import logging
import threading

import httpx
from sqlalchemy import select

from .config import settings
from .db import SessionLocal
from .models import User

log = logging.getLogger(__name__)

# Olay → (başlık, gövde şablonu). {title}: karşı tarafın ilan başlığı.
EVENT_TEXT = {
    "match.created": ("Eşleşme bulundu", "“{title}” ilanıyla eşleştin, sohbet açıldı."),
    "match.confirmed": ("Karşı taraf onayladı", "“{title}” eşleşmesini sen de onaylayabilirsin."),
    "match.approved": ("İkiniz de onayladınız", "“{title}” için iletişim bilgileri açıldı."),
    "match.returned": ("Teslim tamamlandı", "“{title}” sahibine ulaştı."),
    "chat.rejected": ("Sohbet kapandı", "“{title}” eşleşmesi kapatıldı."),
    "delivery.proposed": ("Teslim planı önerildi", "“{title}” için yer ve saat önerildi."),
    "delivery.confirmed": ("Teslim planı onaylandı", "“{title}” buluşması kesinleşti."),
    "delivery.reschedule_requested": ("Yeni saat önerildi", "“{title}” için yeni teslim saati önerildi."),
    "message.created": ("Yeni mesaj", "“{title}” sohbetinde yeni mesaj var."),
    "item.reminder": ("Hâlâ arıyor musun?", "“{title}” ilanının süresi doldu. Uzatmak için dokun."),
}


def _send(tokens: list[str], title: str, body: str, data: dict) -> None:
    try:
        httpx.post(settings.expo_push_url, timeout=10, json=[
            {"to": t, "title": title, "body": body, "data": data, "sound": "default"} for t in tokens])
    except httpx.HTTPError as e:
        log.warning("push gönderilemedi: %s", e)


def push(user_ids: list[int], event: str, title: str, data: dict) -> None:
    """Arka planda gönderir; hata kullanıcı işlemini bozmaz."""
    if not settings.expo_push_url or event not in EVENT_TEXT or not user_ids:
        return
    with SessionLocal() as db:
        tokens = [t for t in db.scalars(select(User.push_token).where(User.id.in_(user_ids))) if t]
    if not tokens:
        return
    head, tpl = EVENT_TEXT[event]
    threading.Thread(target=_send, args=(tokens, head, tpl.format(title=title), {"event": event, **data}),
                     daemon=True).start()
