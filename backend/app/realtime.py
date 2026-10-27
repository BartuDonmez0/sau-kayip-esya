"""Canlı kanal: her kullanıcı tek bir WebSocket açar (`/ws?token=...`), sunucu ona ait olayları iter
(yeni eşleşme, sohbet isteği, kabul/ret, mesaj, onay).

Uç noktalar senkron (thread havuzunda) çalışır; `publish` iş parçacığından güvenle çağrılır ve
gönderimi olay döngüsüne bırakır. Tek süreçlik bellek içi yayın: birden çok API süreci olursa
Redis pub/sub gibi ortak bir kanal gerekir.
"""
import asyncio
import json
import logging
from collections import defaultdict

from fastapi import WebSocket

log = logging.getLogger(__name__)


class Hub:
    def __init__(self) -> None:
        self.conns: dict[int, set[WebSocket]] = defaultdict(set)
        self.loop: asyncio.AbstractEventLoop | None = None

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop

    async def connect(self, user_id: int, ws: WebSocket) -> None:
        await ws.accept()
        self.conns[user_id].add(ws)

    def disconnect(self, user_id: int, ws: WebSocket) -> None:
        self.conns[user_id].discard(ws)

    def online(self, user_id: int) -> bool:
        return bool(self.conns.get(user_id))

    async def _send(self, user_id: int, text: str) -> None:
        for ws in list(self.conns.get(user_id, ())):
            try:
                await ws.send_text(text)
            except Exception:
                self.disconnect(user_id, ws)

    def publish(self, user_id: int, payload: dict) -> None:
        if self.loop is None or not self.conns.get(user_id):
            return
        text = json.dumps(payload, default=str, ensure_ascii=False)
        asyncio.run_coroutine_threadsafe(self._send(user_id, text), self.loop)


hub = Hub()
