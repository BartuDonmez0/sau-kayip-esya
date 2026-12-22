import io

from PIL import Image, ImageDraw, ImageFont

from app import ai


def jpeg(image):
    stream = io.BytesIO()
    image.save(stream, "JPEG")
    return stream.getvalue()


def test_photo_suggestions_strip_personal_data(monkeypatch):
    monkeypatch.setattr(ai, "ocr", lambda _img: "Ayşe Kaya 2201234567")
    monkeypatch.setattr(ai.settings, "deepseek_api_key", "test-key")
    monkeypatch.setattr(ai, "_deepseek", lambda *_: {
        "category": "kimlik_kart", "title": "Ayşe Kaya öğrenci kartı 2201234567",
        "brand": "ayse@example.edu", "description": "Ayşe Kaya adına öğrenci kartı",
        "names": ["Ayşe Kaya"], "dates": [], "numbers": ["2201234567"],
    })
    result = ai.analyze_photo(jpeg(Image.new("RGB", (320, 240), "#5b7799")))
    public = " ".join(result[k] for k in ("title", "brand", "description"))
    assert "Ayşe" not in public
    assert "2201234567" not in public
    assert "@" not in public
    assert result["category"] == "kimlik_kart"


def test_quality_warnings_are_nonblocking_and_specific():
    dark = Image.new("RGB", (320, 240), "black")
    warnings = ai.image_quality_warnings(dark)
    assert len(warnings) == 2
    assert any("bulanık" in warning for warning in warnings)
    assert any("karanlık" in warning for warning in warnings)
    # Analyzer still returns a draft for the same low-quality photo.
    result = ai.analyze_photo(jpeg(dark))
    assert "suggestion" not in result  # suggestions remain the existing editable fields
    assert result["quality_warnings"]


def test_local_category_creates_safe_editable_title_without_brand(monkeypatch):
    monkeypatch.setattr(ai, "ocr", lambda _img: "")
    monkeypatch.setattr(ai, "_vision_category", lambda _path: "canta")
    monkeypatch.setattr(ai.settings, "deepseek_api_key", "")
    result = ai.analyze_photo(jpeg(Image.new("RGB", (320, 240), "black")))
    assert result["title"] == "Siyah çanta"
    assert result["brand"] == ""
    assert result["description"] == ""


def test_local_ocr_reads_private_number_from_card_photo():
    image = Image.new("RGB", (1600, 800), "white")
    draw = ImageDraw.Draw(image)
    draw.text((120, 220), "STUDENT NO 2201234567", fill="black", font=ImageFont.load_default(size=96))
    text = ai.ocr(image)
    assert "2201234567" in "".join(ch for ch in text if ch.isdigit())


def test_cached_fastembed_clip_encoders_run_locally(tmp_path):
    image_path = tmp_path / "card.jpg"
    Image.new("RGB", (224, 224), "navy").save(image_path)
    image_model, text_model = ai._vision_models()
    image_vector = next(iter(image_model.embed([str(image_path)])))
    text_vector = next(iter(text_model.embed(["a photo of a student identity card"])))
    assert len(image_vector) == len(text_vector) == 512
    assert all(value == value for value in image_vector)
    assert all(value == value for value in text_vector)


def test_explicit_ocr_category_beats_conflicting_clip_label(monkeypatch):
    monkeypatch.setattr(ai, "ocr", lambda _img: "SAKARYA UNIVERSITY STUDENT CARD")
    monkeypatch.setattr(ai, "_vision_category", lambda _path: "canta")
    monkeypatch.setattr(ai.settings, "deepseek_api_key", "")
    result = ai.analyze_photo(jpeg(Image.new("RGB", (320, 240), "white")))
    assert result["category"] == "kimlik_kart"
    assert result["title"].endswith("öğrenci kartı")


def test_local_brand_requires_exact_ocr_whitelist_hit(monkeypatch):
    monkeypatch.setattr(ai, "ocr", lambda _img: "JBL wireless speaker")
    monkeypatch.setattr(ai, "_vision_category", lambda _path: None)
    monkeypatch.setattr(ai.settings, "deepseek_api_key", "")
    result = ai.analyze_photo(jpeg(Image.new("RGB", (320, 240), "black")))
    assert result["brand"] == "JBL"

    monkeypatch.setattr(ai, "ocr", lambda _img: "wireless speaker")
    result = ai.analyze_photo(jpeg(Image.new("RGB", (320, 240), "black")))
    assert result["brand"] == ""


def test_card_public_draft_ignores_untrusted_model_text(monkeypatch):
    monkeypatch.setattr(ai, "ocr", lambda _img: "SAKARYA UNIVERSITY STUDENT CARD")
    monkeypatch.setattr(ai.settings, "deepseek_api_key", "test-key")
    monkeypatch.setattr(ai, "_deepseek", lambda *_: {
        "category": "kimlik_kart", "title": "Ayşe Kaya öğrenci kartı",
        "brand": "Ayşe Kaya", "description": "Kart sahibi Ayşe Kaya",
        "names": [], "dates": [], "numbers": [],
    })
    result = ai.analyze_photo(jpeg(Image.new("RGB", (320, 240), "white")))
    assert "Ayşe" not in result["title"]
    assert "Ayşe" not in result["description"]
    assert result["brand"] == ""
    assert result["title"].endswith("öğrenci kartı")
