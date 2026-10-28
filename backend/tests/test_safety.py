"""Teslim kodu deneme sınırı, şikayet/engelle, askıya alma, ilan süresi ve push gizliliği."""
from datetime import datetime, timedelta, timezone

from app import maintenance, notifications
from app.config import settings
from app.models import Item, Match, Report, User

from .test_api_journey import api_db, auth, create_item  # noqa: F401  (fixture)


def _chat(client, db, tokens):
    lost = create_item(client, tokens["owner"], "lost", "Kayıp kart")
    found = create_item(client, tokens["finder"], "found", "Bulunan kart")
    m = Match(lost_item_id=lost["id"], found_item_id=found["id"], score=0.9, breakdown={}, status="chatting")
    db.add(m)
    db.commit()
    return m.id, lost, found


def test_handover_code_locks_after_max_attempts(api_db):
    client, db, tokens, _ = api_db
    match_id, _, _ = _chat(client, db, tokens)
    client.post(f"/matches/{match_id}/approve", headers=auth(tokens["owner"]))
    client.post(f"/matches/{match_id}/approve", headers=auth(tokens["finder"]))
    code = client.get(f"/matches/{match_id}", headers=auth(tokens["owner"])).json()["handover_code"]
    wrong = "0000" if code != "0000" else "1111"
    for _ in range(settings.handover_max_attempts):
        assert client.post(f"/matches/{match_id}/returned", headers=auth(tokens["finder"]), json={"code": wrong}).status_code == 400
    # Doğru kod bile artık kabul edilmez.
    assert client.post(f"/matches/{match_id}/returned", headers=auth(tokens["finder"]), json={"code": code}).status_code == 429


def test_report_with_block_closes_chat_and_admin_can_suspend(api_db):
    client, db, tokens, people = api_db
    match_id, lost, _ = _chat(client, db, tokens)
    r = client.post(f"/matches/{match_id}/report", headers=auth(tokens["owner"]),
                    json={"reason": "harassment", "note": "kaba mesajlar", "block": True})
    assert r.status_code == 200 and r.json()["status"] == "rejected" and r.json()["reported"] is True
    assert client.post(f"/matches/{match_id}/report", headers=auth(tokens["owner"]), json={"reason": "spam"}).status_code == 409
    assert client.post(f"/matches/{match_id}/messages", headers=auth(tokens["finder"]), json={"body": "selam"}).status_code == 409
    assert db.get(Item, lost["id"]).status == "open"

    assert client.get("/admin/reports", headers=auth(tokens["owner"])).status_code == 403
    rows = client.get("/admin/reports", headers=auth(tokens["admin"])).json()
    row = next(x for x in rows if x["match_id"] == match_id)
    assert row["reported_id"] == people["finder"].id and row["blocked"] and row["status"] == "open"
    assert client.get("/admin/stats", headers=auth(tokens["admin"])).json()["reports_open"] >= 1

    s = client.post(f"/admin/users/{people['finder'].id}/suspend", headers=auth(tokens["admin"]), json={"suspended": True})
    assert s.status_code == 200 and s.json()["suspended"] is True
    assert client.get("/auth/me", headers=auth(tokens["finder"])).status_code == 403
    client.post(f"/admin/users/{people['finder'].id}/suspend", headers=auth(tokens["admin"]), json={"suspended": False})
    assert client.get("/auth/me", headers=auth(tokens["finder"])).status_code == 200
    assert client.post(f"/admin/reports/{row['id']}/resolve", headers=auth(tokens["admin"])).json()["status"] == "resolved"


def test_listing_reminder_then_extend_then_close(api_db, monkeypatch):
    client, db, tokens, _ = api_db
    item = create_item(client, tokens["owner"], "lost", "Eski kayıp")
    assert item["active_until"] is not None
    monkeypatch.setattr(maintenance, "SessionLocal", lambda: _NoClose(db))
    monkeypatch.setattr(maintenance, "push", lambda *a, **k: None)
    now = datetime.now(timezone.utc) + timedelta(days=settings.listing_days + 1)

    maintenance.expire_listings(now)
    mine = next(i for i in client.get("/items/mine", headers=auth(tokens["owner"])).json() if i["id"] == item["id"])
    assert mine["needs_answer"] is True and mine["status"] == "open"

    ext = client.post(f"/items/{item['id']}/extend", headers=auth(tokens["owner"]))
    assert ext.status_code == 200 and ext.json()["needs_answer"] is False

    db.get(Item, item["id"]).reminded_at = now - timedelta(days=settings.listing_grace_days + 1)
    db.commit()
    maintenance.expire_listings(now)
    db.expire_all()
    assert db.get(Item, item["id"]).status == "closed"


def test_push_body_never_contains_message_text(monkeypatch):
    sent = []
    monkeypatch.setattr(notifications, "_send", lambda tokens, title, body, data: sent.append((title, body, data)))
    monkeypatch.setattr(notifications.threading, "Thread", _Inline)
    monkeypatch.setattr(notifications, "SessionLocal", lambda: _Fake(["ExponentPushToken[x]"]))
    notifications.push([1], "message.created", "Siyah cüzdan", {"match_id": 5})
    title, body, data = sent[0]
    assert title == "Yeni mesaj" and "Siyah cüzdan" in body and data == {"event": "message.created", "match_id": 5}


class _NoClose:
    """Testin geri alınan oturumunu bakım koduna verir; `with` bloğu kapatmasın."""
    def __init__(self, db):
        self.db = db

    def __enter__(self):
        return self.db

    def __exit__(self, *exc):
        return False


class _Fake:
    def __init__(self, tokens):
        self.tokens = tokens

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def scalars(self, _q):
        return self.tokens


class _Inline:
    def __init__(self, target, args, daemon):
        self.target, self.args = target, args

    def start(self):
        self.target(*self.args)
