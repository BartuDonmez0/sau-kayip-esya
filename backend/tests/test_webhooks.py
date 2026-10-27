import hashlib
import hmac
import json

from app import webhooks
from app.config import settings


def test_signature_verifies_with_shared_secret(monkeypatch):
    monkeypatch.setattr(settings, "webhook_secret", "s3cret")
    body = json.dumps({"event": "match.created", "data": {"match_id": 1}}).encode()
    expected = "sha256=" + hmac.new(b"s3cret", body, hashlib.sha256).hexdigest()
    assert webhooks.sign(body) == expected


def test_emit_sends_signed_body_without_secrets(monkeypatch):
    sent = []
    monkeypatch.setattr(settings, "webhook_urls", "https://example.test/hook")
    monkeypatch.setattr(webhooks, "_deliver", lambda url, body, event: sent.append((url, json.loads(body), event)))
    monkeypatch.setattr(webhooks.threading, "Thread", lambda target, args, daemon: type("T", (), {"start": lambda self: target(*args)})())
    webhooks.emit("message.created", {"match_id": 7, "from": "finder"})
    url, payload, event = sent[0]
    assert url == "https://example.test/hook" and event == "message.created"
    assert payload["data"] == {"match_id": 7, "from": "finder"}
