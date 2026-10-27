"""Fotoğraf analizi ve metin gömme (embedding).

- OCR: Tesseract (Türkçe + İngilizce), yerel. Kart/kimlik üzerindeki yazıları okur.
- Renk: fotoğrafın orta bölgesindeki baskın renk (Pillow), yerel.
- DeepSeek (anahtar varsa): OCR metni + renkten kategori, başlık, marka ve kişisel bilgileri
  (isim, tarih, numara) yapılandırır. DeepSeek görsel görmez; yalnız okunan yazıyla çalışır.
- Embedding: çok dilli MiniLM (fastembed/ONNX), yerel. İnternet ve anahtar gerekmez.
Anahtar yoksa ya da DeepSeek düşerse OCR + anahtar kelime kuralları devam eder.
"""
import colorsys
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

# DeepSeek yokken OCR metninden kategori tahmini.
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


def analyze_photo(jpeg: bytes) -> dict:
    """Her zaman category/title/color/description/visible_text içeren bir sözlük döner;
    `source` hangi yolun kullanıldığını söyler."""
    img = Image.open(io.BytesIO(jpeg)).convert("RGB")
    color = dominant_color(img)
    text = ocr(img)
    result = {
        "source": "local", "category": guess_category(text), "title": "", "color": color, "brand": "",
        "description": "", "visible_text": text, "names": [], "dates": [], "numbers": [],
    }
    if settings.deepseek_api_key and text:
        try:
            ds = _deepseek(text, color)
            result.update({k: ds[k] for k in ("title", "brand", "description", "names", "dates", "numbers") if ds.get(k)})
            if ds.get("category") in CATEGORIES:
                result["category"] = ds["category"]
            result["source"] = "deepseek"
        except Exception as exc:  # ağ yok, bakiye bitti, beklenmeyen yanıt
            log.warning("DeepSeek başarısız, yerel sonuç kullanılıyor: %s", exc)
    return result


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
