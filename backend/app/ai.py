"""Fotoğraf analizi ve metin gömme (embedding).

- OCR: Tesseract (Türkçe + İngilizce), yerel. Kart/kimlik üzerindeki yazıları okur.
- Renk: fotoğrafın orta bölgesindeki baskın renk (Pillow), yerel.
- CLIP (model önbellekteyse): fotoğraftan yerel kategori önerisi üretir; belirsizse OCR/rules kullanılır.
- DeepSeek (anahtar varsa): OCR metninden kişisel tanımlayıcıları çıkarır; görsel görmez.
- Embedding: çok dilli MiniLM (fastembed/ONNX), yerel. İnternet ve anahtar gerekmez.
Anahtar yoksa ya da DeepSeek düşerse OCR + anahtar kelime kuralları devam eder.
"""
import colorsys
import re
import io
import json
import logging
import math
from functools import lru_cache

import httpx
import pytesseract
from PIL import Image, ImageOps

from .config import settings
from .text import normalize

log = logging.getLogger(__name__)

CATEGORIES = [
    "cuzdan", "anahtar", "telefon", "kimlik_kart", "kitap_defter", "canta",
    "elektronik", "gozluk", "kiyafet", "taki_saat", "diger",
]
COLORS = [
    "siyah", "beyaz", "gri", "kahverengi", "bej", "kirmizi", "turuncu", "sari",
    "yesil", "mavi", "lacivert", "mor", "pembe", "gumus", "altin", "cok_renkli",
]
CATEGORY_TITLES = {
    "cuzdan": "cüzdan", "anahtar": "anahtar", "telefon": "telefon",
    "kimlik_kart": "kart", "kitap_defter": "kitap veya defter",
    "canta": "çanta", "elektronik": "elektronik eşya", "gozluk": "gözlük",
    "kiyafet": "kıyafet", "taki_saat": "takı veya saat",
}
COLOR_TITLES = {"kirmizi": "kırmızı", "sari": "sarı", "yesil": "yeşil",
                "gumus": "gümüş", "altin": "altın", "cok_renkli": "çok renkli"}
OCR_BRANDS = {
    "samsung": "Samsung", "apple": "Apple", "sony": "Sony", "jbl": "JBL",
    "lenovo": "Lenovo", "asus": "Asus", "logitech": "Logitech",
    "xiaomi": "Xiaomi", "huawei": "Huawei", "eastpak": "Eastpak",
    "nike": "Nike", "adidas": "Adidas",
}

# DeepSeek yokken OCR metninden kategori tahmini.
VISION_CATEGORY_PROMPTS = {
    "cuzdan": "a photo of a wallet or purse", "anahtar": "a photo of keys or a keychain",
    "telefon": "a photo of a mobile phone", "kimlik_kart": "a photo of an identity card or student ID",
    "kitap_defter": "a photo of a book or notebook", "canta": "a photo of a bag or backpack",
    "elektronik": "a photo of electronic accessories or a USB device", "gozluk": "a photo of eyeglasses",
    "kiyafet": "a photo of clothing", "taki_saat": "a photo of jewelry or a wristwatch",
    "diger": "a photo of another personal item",
}

KEYWORD_CATEGORIES = [
    ("kimlik_kart", ("kimlik", "identity", "ogrenci", "student", "visa", "mastercard", "troy", "banka", "ehliyet")),
    ("telefon", ("iphone", "samsung", "xiaomi", "huawei", "redmi", "oppo")),
    ("kitap_defter", ("isbn", "yayin", "yayinlari", "baski", "chapter", "bolum")),
    ("elektronik", ("airpods", "jbl", "lenovo", "asus", "logitech", "usb")),
]

SYSTEM_PROMPT = f"""Sakarya Üniversitesi kayıp eşya uygulaması için çalışıyorsun.
Kullanıcı bir eşya fotoğrafından OCR ile okunmuş (gürültülü olabilir) yazıları ve fotoğrafın baskın rengini verir.
Görseli göremezsin; yalnız bu bilgilere dayan, uydurma. Sonucu yalnız JSON olarak döndür.
Alanlar:
- category: {", ".join(CATEGORIES)} listesinden biri; yazıdan çıkaramıyorsan "diger".
- title: kısa Türkçe başlık (ör. "Öğrenci kartı", "Samsung telefon"); kişi adı, numara, tarih YAZMA. Emin değilsen boş.
- brand: yazıda geçen marka/model, yoksa boş.
- description: yalnız yazıdan çıkan genel bilgi (ör. "Sakarya Üniversitesi öğrenci kartı"); KİŞİSEL BİLGİ YAZMA. Yoksa boş.
- names: okunabilen kişi ad ve soyadları (OCR hatalarını düzelt).
- dates: tarihler, YYYY-AA-GG biçiminde.
- numbers: 5+ haneli numaralar (öğrenci no vb.).
Örnek çıktı:
{{"category": "kimlik_kart", "title": "Öğrenci kartı", "brand": "", "description": "Sakarya Üniversitesi öğrenci kartı",
"names": ["Ayşe Kaya"], "dates": ["2004-03-12"], "numbers": ["2201234567"]}}"""


def ocr(img: Image.Image) -> str:
    gray = ImageOps.grayscale(img)
    if gray.width < 1200:  # küçük fotoğraflarda Tesseract büyütmeyle daha iyi okur
        scale = 1200 / gray.width
        gray = gray.resize((1200, int(gray.height * scale)))
    try:
        text = pytesseract.image_to_string(ImageOps.autocontrast(gray), lang="tur+eng", timeout=20)
    except Exception as exc:
        log.warning("OCR başarısız: %s", exc)
        return ""
    return " ".join(text.split())


def guess_category(text: str) -> str:
    t = normalize(text)
    for category, words in KEYWORD_CATEGORIES:
        if any(w in t for w in words):
            return category
    return "diger"


def _deepseek(ocr_text: str, color: str) -> dict:
    resp = httpx.post(
        f"{settings.deepseek_base_url}/chat/completions",
        headers={"Authorization": f"Bearer {settings.deepseek_api_key}"},
        json={
            "model": settings.deepseek_model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"Baskın renk: {color}\nOCR metni: {ocr_text or '(yazı okunamadı)'}"},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.1,
            "max_tokens": 800,
        },
        timeout=40,
    )
    resp.raise_for_status()
    return json.loads(resp.json()["choices"][0]["message"]["content"])


@lru_cache(maxsize=1)
def _vision_models():
    from fastembed import TextEmbedding

    from .visual import _image_model

    return (_image_model(),
            TextEmbedding(model_name=settings.visual_text_model, cache_dir=settings.embed_cache_dir))


@lru_cache(maxsize=1)
def _vision_prompt_vectors():
    _, text_model = _vision_models()
    categories = tuple(VISION_CATEGORY_PROMPTS)
    vectors = tuple(tuple(_unit([float(v) for v in vector])) for vector in
                    text_model.embed([VISION_CATEGORY_PROMPTS[c] for c in categories]))
    return categories, vectors


def _vision_category(image_path: str | None) -> str | None:
    if not image_path or not settings.visual_image_model or not settings.visual_text_model:
        return None
    try:
        image_model, _ = _vision_models()
        image_vec = _unit([float(v) for v in next(iter(image_model.embed([image_path])))])
        categories, text_vecs = _vision_prompt_vectors()
        scores = sorted(((sum(a * b for a, b in zip(image_vec, vector)), category)
                         for category, vector in zip(categories, text_vecs)), reverse=True)
        best, second = scores[0], scores[1]
        # Conservative zero-shot threshold and margin; otherwise rely on OCR/rules.
        return best[1] if best[0] >= 0.20 and best[0] - second[0] >= 0.025 else None
    except Exception as exc:
        log.info("CLIP önerisi kullanılamadı; OCR sonucu korunuyor: %s", exc)
        return None


def analyze_photo(jpeg: bytes, image_path: str | None = None) -> dict:
    """Her zaman category/title/color/description/visible_text içeren bir sözlük döner;
    `source` hangi yolun kullanıldığını söyler."""
    img = Image.open(io.BytesIO(jpeg)).convert("RGB")
    color = dominant_color(img)
    text = ocr(img)
    result = {
        "source": "local", "category": guess_category(text), "title": "", "color": color, "brand": "",
        "description": "", "visible_text": text, "names": [], "dates": [], "numbers": [],
    }
    ocr_category = result["category"]
    vision_category = _vision_category(image_path) if ocr_category == "diger" else None
    if vision_category and ocr_category == "diger":
        result["category"] = vision_category
        result["source"] = "fastembed_clip"
    if settings.deepseek_api_key and text:
        try:
            ds = _deepseek(text, color)
            result.update({k: ds[k] for k in ("title", "brand", "description") if isinstance(ds.get(k), str)})
            ocr_words = set(re.findall(r"[a-z0-9]+", normalize(text)))
            ocr_digits = "".join(re.findall(r"\d", text))
            for key in ("names", "dates", "numbers"):
                values = ds.get(key)
                accepted = []
                if isinstance(values, list):
                    for value in values[:20]:
                        if not isinstance(value, str) or len(value) > 80:
                            continue
                        digits = "".join(re.findall(r"\d", value))
                        words = set(re.findall(r"[a-z0-9]+", normalize(value)))
                        if (digits and digits in ocr_digits) or (words and words <= ocr_words):
                            accepted.append(value)
                result[key] = accepted
            if ds.get("category") in CATEGORIES and ocr_category == "diger" and not vision_category:
                result["category"] = ds["category"]
            result["source"] = "deepseek" if not vision_category else "fastembed_clip"
        except Exception as exc:  # ağ yok, bakiye bitti, beklenmeyen yanıt
            log.warning("DeepSeek başarısız, yerel sonuç kullanılıyor: %s", exc)
    result["category"] = result.get("category") if result.get("category") in CATEGORIES else guess_category(text)
    category_title = CATEGORY_TITLES.get(result["category"], "")
    if result["category"] == "kimlik_kart" and any(word in normalize(text) for word in ("student", "ogrenci")):
        category_title = "öğrenci kartı"
    color_title = COLOR_TITLES.get(result["color"], result["color"]) if result.get("color") else None
    result["title"] = (f"{color_title.capitalize()} {category_title}" if color_title else category_title.capitalize())
    # Public copy uses fixed category/color labels; model prose cannot expose OCR personal data.
    result["description"] = ""
    ocr_normalized = normalize(text)
    result["brand"] = next((label for name, label in OCR_BRANDS.items()
                            if re.search(rf"(?<![a-z0-9]){re.escape(name)}(?![a-z0-9])", ocr_normalized)), "")
    result["quality_warnings"] = image_quality_warnings(img)
    return result


def image_quality_warnings(img: Image.Image) -> list[str]:
    """Cheap advisory checks; low quality never blocks upload."""
    gray = ImageOps.grayscale(img).resize((min(256, img.width), min(256, img.height)))
    pixels = list(gray.getdata())
    mean = sum(pixels) / max(len(pixels), 1)
    variance = sum((p - mean) ** 2 for p in pixels) / max(len(pixels), 1)
    warnings = []
    if min(img.size) < 160 or variance < 45:
        warnings.append("Fotoğraf bulanık veya ayrıntılar zor seçiliyor; daha net bir fotoğraf deneyebilirsin.")
    if mean < 48:
        warnings.append("Fotoğraf karanlık görünüyor; daha aydınlık bir ortamda tekrar çekebilirsin.")
    elif mean > 225:
        warnings.append("Fotoğraf çok aydınlık görünüyor; parlamayı azaltıp tekrar çekebilirsin.")
    return warnings


@lru_cache(maxsize=1)
def _embedder():
    from fastembed import TextEmbedding

    return TextEmbedding(model_name=settings.embed_model, cache_dir=settings.embed_cache_dir)


def embed(text: str) -> tuple[list[float], str]:
    vec = next(iter(_embedder().embed([text])))
    return _unit([float(v) for v in vec]), "minilm"


def _unit(vec: list[float]) -> list[float]:
    n = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / n for v in vec]


def dominant_color(img: Image.Image) -> str:
    """Fotoğrafın orta bölgesindeki baskın rengi Türkçe renk adına çevirir."""
    w, h = img.size
    img = img.crop((w // 5, h // 5, w * 4 // 5, h * 4 // 5)).resize((48, 48))
    pal = img.quantize(colors=5)
    _, idx = sorted(pal.getcolors(), reverse=True)[0]
    r, g, b = pal.getpalette()[idx * 3: idx * 3 + 3]
    return rgb_to_name(r, g, b)


def rgb_to_name(r: int, g: int, b: int) -> str:
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    deg = h * 360
    if v < 0.18:
        return "siyah"
    if s < 0.15:
        return "beyaz" if v > 0.85 else "gri"
    if 20 <= deg < 45 and v < 0.65:
        return "kahverengi"
    if 30 <= deg < 55 and s < 0.35:
        return "bej"
    if deg < 15 or deg >= 345:
        return "kirmizi" if v > 0.35 else "kahverengi"
    if deg < 40:
        return "turuncu"
    if deg < 70:
        return "sari"
    if deg < 165:
        return "yesil"
    if deg < 250:
        return "lacivert" if v < 0.45 else "mavi"
    if deg < 290:
        return "mor"
    return "pembe"
