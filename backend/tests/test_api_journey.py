import io
import re
from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont
from sqlalchemy.orm import Session

from app import ai
from app.config import settings
from app.db import engine, get_db
from app.main import app
from app.models import Item, Match, Upload, User
from app.security import create_token
from app.text import extract_identifiers
from app.routers import items as item_routes


@pytest.fixture
def api_db(monkeypatch, tmp_path):
    connection = engine.connect()
    transaction = connection.begin()
    seed = Session(bind=connection, join_transaction_mode="create_savepoint")
    people = {
        "owner": User(email="journey-owner@example.test", password_hash="test", full_name="Kayıp Sahibi", phone="111", is_admin=False),
        "finder": User(email="journey-finder@example.test", password_hash="test", full_name="Bulucu", phone="222", is_admin=False),
        "outsider": User(email="journey-outsider@example.test", password_hash="test", full_name="Başka Üye", is_admin=False),
        "admin": User(email="journey-admin@example.test", password_hash="test", full_name="Yönetici", is_admin=True),
    }
    seed.add_all(people.values())
    seed.flush()
    tokens = {key: create_token(person.id) for key, person in people.items()}
    seed.commit()

    def override_get_db():
        session = Session(bind=connection, join_transaction_mode="create_savepoint")
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path / "uploads"))
    monkeypatch.setattr(settings, "deepseek_api_key", "")
    monkeypatch.setattr(settings, "webhook_urls", "")
    monkeypatch.setattr(ai, "embed", lambda _text: ([0.0] * settings.embed_dim, "minilm"))
    monkeypatch.setattr(item_routes, "_match_in_background", lambda _item_id: None)
    try:
        yield TestClient(app), seed, tokens, people
    finally:
        app.dependency_overrides.pop(get_db, None)
        seed.close()
        transaction.rollback()
        connection.close()


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def photo_bytes():
    image = Image.new("RGB", (1400, 900), "white")
    draw = ImageDraw.Draw(image)
    draw.rectangle((80, 80, 1320, 820), outline="navy", width=12)
    draw.text((130, 160), "SAKARYA UNIVERSITY STUDENT CARD", fill="black", font=ImageFont.load_default(size=48))
    draw.text((130, 280), "STUDENT NO 2201234567", fill="black", font=ImageFont.load_default(size=56))
    exif = Image.Exif()
    exif[270] = "private metadata must be removed"
    stream = io.BytesIO()
    image.save(stream, "JPEG", exif=exif)
    return stream.getvalue()


def create_item(client, token, kind, title, upload_id=None):
    body = {
        "kind": kind, "category": "kimlik_kart", "title": title,
        "description": "Lacivert kenarlı kart", "color": "mavi",
        "location_name": "Kütüphane", "event_date": date.today().isoformat(),
        "secret_details": "köşesinde yıldız çıkartması",
    }
    if upload_id:
        body["upload_id"] = upload_id
    response = client.post("/items", headers=auth(token), json=body)
    assert response.status_code == 200, response.text
    return response.json()


def test_photo_upload_details_double_approval_delivery_and_admin_visibility(api_db, monkeypatch):
    client, db, tokens, people = api_db
    monkeypatch.setattr(ai, "_vision_category", lambda _path: None)  # no model download in deterministic API test
    monkeypatch.setattr(ai, "ocr", lambda _img: "SAKARYA UNIVERSITY STUDENT CARD STUDENT NO 2201234567")

    upload = client.post("/uploads", headers=auth(tokens["owner"]),
                         files={"file": ("card.jpg", photo_bytes(), "image/jpeg")})
    assert upload.status_code == 200, upload.text
    upload_data = upload.json()
    assert isinstance(upload_data["quality_warnings"], list)
    suggestion_text = repr(upload_data["suggestion"])
    assert "2201234567" not in suggestion_text
    assert not re.search(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", suggestion_text)
    upload_row = db.query(Upload).filter_by(id=upload_data["upload_id"]).one()
    assert Image.open(upload_row.path).getexif().get(270) is None

    lost = create_item(client, tokens["owner"], "lost", "Kayıp öğrenci kartı", upload_data["upload_id"])
    found = create_item(client, tokens["finder"], "found", "Bulunan öğrenci kartı")
    lost_row = db.get(Item, lost["id"])
    old_ids = set(lost_row.identifiers)
    details = client.patch(f"/items/{lost['id']}/details", headers=auth(tokens["owner"]),
                           json={"secret_details": "mor yıldız anahtarlık"})
    assert details.status_code == 200, details.text
    db.expire_all()
    refreshed_ids = set(db.get(Item, lost["id"]).identifiers)
    assert extract_identifiers("mor yıldız anahtarlık") <= refreshed_ids
    assert "n:2201234567" in refreshed_ids  # Retain OCR-derived identifiers when secret details change.
    removed_secret_ids = extract_identifiers("köşesinde yıldız çıkartması") - extract_identifiers("mor yıldız anahtarlık")
    assert removed_secret_ids.isdisjoint(refreshed_ids)
    assert removed_secret_ids <= old_ids
    assert client.patch(f"/items/{lost['id']}/details", headers=auth(tokens["outsider"]),
                        json={"secret_details": "başkasının ilanı"}).status_code == 404
    assert client.patch(f"/items/{lost['id']}/details", headers=auth(tokens["admin"]),
                        json={"secret_details": "admin üye değildir"}).status_code == 403

    match = Match(lost_item_id=lost["id"], found_item_id=found["id"], score=0.82,
                  breakdown={"parts": {"visual": 0.7}, "visual_meta": {"calibrated": False}}, status="chatting")
    db.add(match)
    db.commit()
    match_id = match.id

    hidden = client.get(f"/matches/{match_id}", headers=auth(tokens["owner"])).json()
    assert hidden["contact"] is None
    assert "score" not in hidden and "parts" not in hidden
    assert client.get(f"/items/{lost['id']}/photo", headers=auth(tokens["outsider"])).status_code == 403
    assert client.get(f"/items/{lost['id']}/photo", headers=auth(tokens["finder"])).status_code == 403

    first = client.post(f"/matches/{match_id}/approve", headers=auth(tokens["owner"]))
    assert first.status_code == 200 and first.json()["contact"] is None
    approved = client.post(f"/matches/{match_id}/approve", headers=auth(tokens["finder"]))
    assert approved.status_code == 200
    assert approved.json()["contact"]["email"] == people["owner"].email
    shared_photo = client.get(f"/items/{lost['id']}/photo", headers=auth(tokens["finder"]))
    assert shared_photo.status_code == 200 and shared_photo.headers["content-type"] == "image/jpeg"
    admin_matches = client.get("/admin/matches", headers=auth(tokens["admin"]))
    assert admin_matches.status_code == 200
    admin_match = next(row for row in admin_matches.json() if row["id"] == match_id)
    assert admin_match["parts"]["visual"] == 0.7
    assert admin_match["visual_meta"]["calibrated"] is False

    proposed_at = datetime.now(timezone.utc) + timedelta(days=1)
    plan = client.post(f"/matches/{match_id}/delivery-plan", headers=auth(tokens["owner"]),
                       json={"meeting_place": "Öğrenci Merkezi", "proposed_at": proposed_at.isoformat()})
    assert plan.status_code == 200 and plan.json()["delivery_plan"]["status"] == "proposed"
    confirmed = client.post(f"/matches/{match_id}/delivery-plan/confirm", headers=auth(tokens["finder"]), json={})
    assert confirmed.status_code == 200 and confirmed.json()["delivery_plan"]["status"] == "confirmed"
    # Teslim kodu yalnız sahibe görünür; teslimi bulan kişi bu kodla tamamlar.
    code = client.get(f"/matches/{match_id}", headers=auth(tokens["owner"])).json()["handover_code"]
    assert re.fullmatch(r"\d{4}", code)
    assert client.get(f"/matches/{match_id}", headers=auth(tokens["finder"])).json()["handover_code"] is None
    assert client.post(f"/matches/{match_id}/returned", headers=auth(tokens["owner"]), json={"code": code}).status_code == 403
    wrong = "0000" if code != "0000" else "1111"
    bad = client.post(f"/matches/{match_id}/returned", headers=auth(tokens["finder"]), json={"code": wrong})
    assert bad.status_code == 400 and "deneme" in bad.json()["detail"]
    returned = client.post(f"/matches/{match_id}/returned", headers=auth(tokens["finder"]), json={"code": code})
    assert returned.status_code == 200 and returned.json()["status"] == "returned"
    assert db.get(Item, lost["id"]).status == "returned"
    assert db.get(Item, found["id"]).status == "returned"

    assert client.get("/admin/journey-metrics", headers=auth(tokens["owner"])).status_code == 403
    assert client.get("/admin/journey-metrics", headers=auth(tokens["admin"])).status_code == 200


def test_run_matching_recovers_visual_candidate_outside_text_top_50(api_db, monkeypatch):
    from sqlalchemy import select

    from app import matching

    client, db, tokens, people = api_db
    query_vector = [1.0] + [0.0] * (settings.embed_dim - 1)
    distractor_vector = [0.3, (1 - 0.3 ** 2) ** 0.5] + [0.0] * (settings.embed_dim - 2)
    target_vector = [0.2, (1 - 0.2 ** 2) ** 0.5] + [0.0] * (settings.embed_dim - 2)
    source = "visual_test"
    monkeypatch.setitem(matching.SEMANTIC_RANGE, source, (0.35, 0.85))
    lost = Item(owner_id=people["owner"].id, kind="lost", category="cuzdan", status="open",
                title="Kayıp", description="", color="mavi", location_name=None,
                event_date=date.today(), photo_path="query-photo.jpg", secret_details="", identifiers=[],
                embedding=query_vector, embed_source=source)
    db.add(lost)
    db.flush()
    distractions = [Item(owner_id=people["finder"].id, kind="found", category="telefon", status="open",
                         title=f"Distractor {i}", description="", color=None, location_name=None,
                         event_date=date.today() - timedelta(days=5), secret_details="", identifiers=[],
                         embedding=distractor_vector, embed_source=source)
                   for i in range(50)]
    target = Item(owner_id=people["finder"].id, kind="found", category="cuzdan", status="open",
                  title="Görsel aday", description="", color="mavi", location_name=None,
                  event_date=date.today() + timedelta(days=1), photo_path="target-photo.jpg",
                  secret_details="", identifiers=[], embedding=target_vector, embed_source=source)
    db.add_all([*distractions, target])
    db.commit()
    target_id, lost_id = target.id, lost.id

    distance = Item.embedding.cosine_distance(query_vector).label("distance")
    text_top_50 = db.scalars(select(Item).where(
        Item.kind == "found", Item.status == "open", Item.owner_id != people["owner"].id,
        Item.embed_source == source,
    ).order_by(distance).limit(50)).all()
    assert target_id not in {item.id for item in text_top_50}

    monkeypatch.setattr(matching, "visual_similarity", lambda path_a, path_b: {
        "score": 0.91, "method": "fastembed:cached-test", "calibrated": False,
        "status": "descriptor_similarity_only",
    } if path_a and path_b else {
        "score": None, "method": "local_hsv_grid_edge_histogram_v1", "calibrated": False,
        "status": "missing_photo",
    })
    monkeypatch.setattr(matching, "emit", lambda *_: None)
    monkeypatch.setattr(matching.hub, "publish", lambda *_: None)
    assert matching.run_matching(db, lost_id) == 0  # Suggested candidates do not open chats.
    recovered = db.scalar(select(Match).where(Match.lost_item_id == lost_id,
                                               Match.found_item_id == target_id))
    assert recovered is not None and recovered.status == "suggested"
    assert recovered.breakdown["parts"]["semantic"] == 0.0  # Original text cosine remains in use.
    assert recovered.breakdown["parts"]["visual"] == 0.91
    assert recovered.breakdown["visual_meta"]["candidate_added"] is True
