from datetime import date
from types import SimpleNamespace

from PIL import Image, ImageDraw

from app import matching, visual
from app.matching import score_pair
from app.visual import visual_similarity


def save(path, color, stripe=None):
    image = Image.new("RGB", (96, 96), color)
    if stripe:
        ImageDraw.Draw(image).rectangle((32, 0, 63, 95), fill=stripe)
    image.save(path)
    return str(path)


def item(photo_path):
    return SimpleNamespace(category="cuzdan", color="siyah", lat=None, lng=None,
                           location_name=None, event_date=date(2026, 10, 20),
                           identifiers=[], embed_source="minilm", photo_path=photo_path,
                           description="", ai_description=None, secret_details="")


def test_visual_descriptor_is_repeatable_and_explicitly_uncalibrated(tmp_path, monkeypatch):
    monkeypatch.setattr(visual.settings, "visual_image_model", "")
    a = save(tmp_path / "a.jpg", "navy", "white")
    same = save(tmp_path / "same.jpg", "navy", "white")
    different = save(tmp_path / "different.jpg", "red", "yellow")
    result = visual_similarity(a, same)
    other = visual_similarity(a, different)
    assert result["score"] == visual_similarity(a, same)["score"]
    assert result["score"] > other["score"]
    assert result["calibrated"] is False
    assert result["method"] == "local_hsv_grid_edge_histogram_v1"


def test_visual_shadow_is_admin_breakdown_only(tmp_path, monkeypatch):
    monkeypatch.setattr(matching, "visual_similarity", lambda *_: {
        "score": 0.42, "method": "test_descriptor", "calibrated": False, "status": "descriptor_similarity_only"
    })
    a = save(tmp_path / "a.jpg", "navy", "white")
    b = save(tmp_path / "b.jpg", "red", "yellow")
    no_photo_score, _ = score_pair(item(None), item(None), 0.7)
    with_photo_score, breakdown = score_pair(item(a), item(b), 0.7)
    assert with_photo_score == no_photo_score
    assert breakdown["parts"]["visual"] is not None
    assert breakdown["visual_meta"]["calibrated"] is False


def test_missing_or_unreadable_visuals_do_not_fail(tmp_path):
    assert visual_similarity(None, None)["status"] == "missing_photo"
    assert visual_similarity(str(tmp_path / "missing.jpg"), str(tmp_path / "other.jpg"))["score"] is None


def test_learned_embedding_selected_and_labelled(tmp_path, monkeypatch):
    a = save(tmp_path / "a.jpg", "navy")
    b = save(tmp_path / "b.jpg", "red")
    monkeypatch.setattr(visual.settings, "visual_image_model", "test-local-model")
    monkeypatch.setattr(visual, "_learned_descriptor", lambda path, mtime, model: (1.0, 0.0) if path == a else (0.8, 0.6))
    result = visual_similarity(a, b)
    assert result["method"] == "fastembed:test-local-model"
    assert result["score"] == 0.8
    assert result["calibrated"] is False


def test_learned_model_failure_falls_back_to_local_descriptor(tmp_path, monkeypatch):
    a = save(tmp_path / "a.jpg", "navy", "white")
    b = save(tmp_path / "b.jpg", "navy", "white")
    monkeypatch.setattr(visual.settings, "visual_image_model", "missing-model")
    monkeypatch.setattr(visual, "_learned_descriptor", lambda *_: None)
    result = visual_similarity(a, b)
    assert result["method"] == visual.METHOD
    assert result["score"] > 0.99
