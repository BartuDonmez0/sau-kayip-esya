"""Fotoğraf analizi ve metin gömme (embedding).

Gemini anahtarı varsa: görselden kategori/renk/marka/açıklama + okunabilen yazılar (OCR),
ve anlamsal embedding. Anahtar yoksa ya da çağrı düşerse yerel yedek çalışır:
baskın renk (Pillow) + karakter trigram hash embedding. Demo internetsiz de çalışır.
"""
import base64
import hashlib
import io
import json
import logging
import math
import re
import colorsys

import httpx
from PIL import Image

from .config import settings
from .text import normalize

log = logging.getLogger(__name__)

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models"

CATEGORIES = [
    "cuzdan", "anahtar", "telefon", "kimlik_kart", "kitap_defter", "canta",
    "elektronik", "gozluk", "kiyafet", "taki_saat", "diger",
]
COLORS = [
    "siyah", "beyaz", "gri", "kahverengi", "bej", "kirmizi", "turuncu", "sari",
    "yesil", "mavi", "lacivert", "mor", "pembe", "gumus", "altin", "cok_renkli",
]

VISION_PROMPT = """Bu fotoğraf Sakarya Üniversitesi kayıp eşya uygulamasına yüklendi.
Fotoğraftaki ana eşyayı tanımla ve yalnız JSON döndür.
- category: şu listeden biri: {cats}
- title: kısa Türkçe başlık (ör. "Siyah deri cüzdan"). Kişi adı, numara, tarih YAZMA.
- color: ana renk, şu listeden biri: {colors}
- brand: görünen marka/model, yoksa boş metin.
- description: 1-2 cümle; malzeme, doku, desen, ayırt edici özellikler (çıkartma, çizik, anahtarlık vb.).
  Kişi adı, kimlik/öğrenci numarası, doğum tarihi gibi KİŞİSEL BİLGİ YAZMA.
- visible_text: fotoğrafta okunabilen tüm yazılar (kimlik, öğrenci kartı, banka kartı üzerindekiler dahil), aynen.
- names: okunabilen kişi ad ve soyadları.
- dates: okunabilen tarihler, YYYY-AA-GG biçiminde.
- numbers: okunabilen 5+ haneli numaralar (öğrenci no vb.).
""".format(cats=", ".join(CATEGORIES), colors=", ".join(COLORS))

VISION_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "category": {"type": "STRING", "enum": CATEGORIES},
        "title": {"type": "STRING"},
        "color": {"type": "STRING", "enum": COLORS},
        "brand": {"type": "STRING"},
        "description": {"type": "STRING"},
        "visible_text": {"type": "STRING"},
        "names": {"type": "ARRAY", "items": {"type": "STRING"}},
        "dates": {"type": "ARRAY", "items": {"type": "STRING"}},
        "numbers": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["category", "title", "color", "description"],
}


def _gemini_post(model: str, method: str, body: dict) -> dict:
    resp = httpx.post(
        f"{GEMINI_URL}/{model}:{method}",
        headers={"x-goog-api-key": settings.gemini_api_key},
        json=body,
        timeout=40,
    )
    resp.raise_for_status()
    return resp.json()


def analyze_photo(jpeg: bytes) -> dict:
    """Her zaman category/title/color/description içeren bir sözlük döner; `source` alanı
    hangi yolun kullanıldığını söyler."""
    local_color = dominant_color(jpeg)
    if settings.gemini_api_key:
        try:
            data = _gemini_post(settings.gemini_vision_model, "generateContent", {
                "contents": [{"parts": [
                    {"text": VISION_PROMPT},
                    {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(jpeg).decode()}},
                ]}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "responseSchema": VISION_SCHEMA,
                    "temperature": 0.1,
                },
            })
            result = json.loads(data["candidates"][0]["content"]["parts"][0]["text"])
            result["source"] = "gemini"
            result.setdefault("color", local_color)
            return result
        except Exception as exc:  # ağ yok, kota doldu, beklenmeyen yanıt
            log.warning("Gemini görsel analizi başarısız, yerel yedeğe geçiliyor: %s", exc)
    return {
        "source": "local", "category": "diger", "title": "", "color": local_color,
        "brand": "", "description": "", "visible_text": "", "names": [], "dates": [], "numbers": [],
    }


def embed(text: str) -> tuple[list[float], str]:
    if settings.gemini_api_key:
        try:
            data = _gemini_post(settings.gemini_embed_model, "embedContent", {
                "content": {"parts": [{"text": text}]},
                "taskType": "SEMANTIC_SIMILARITY",
                "outputDimensionality": settings.embed_dim,
            })
            return _unit(data["embedding"]["values"]), "gemini"
        except Exception as exc:
            log.warning("Gemini embedding başarısız, yerel yedeğe geçiliyor: %s", exc)
    return hash_embed(text, settings.embed_dim), "hash"


def hash_embed(text: str, dim: int) -> list[float]:
    """Kelime + karakter trigramlarını sabit boyutlu vektöre hash'ler. Yazım farklarına
    ("cüzdan"/"cuzdanim") dayanıklı, anlam bilmez; Gemini yokken yedek."""
    vec = [0.0] * dim
    for word in re.findall(r"[a-z0-9]+", normalize(text)):
        feats = [f"w:{word}"] + [f"t:{g}" for g in _trigrams(f" {word} ")]
        for feat in feats:
            h = int.from_bytes(hashlib.blake2b(feat.encode(), digest_size=8).digest(), "big")
            vec[h % dim] += (1.0 if h & 1 else -1.0) * (2.0 if feat[0] == "w" else 1.0)
    return _unit(vec)


def _trigrams(s: str) -> list[str]:
    return [s[i:i + 3] for i in range(len(s) - 2)]


def _unit(vec: list[float]) -> list[float]:
    n = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / n for v in vec]


def dominant_color(jpeg: bytes) -> str:
    """Fotoğrafın orta bölgesindeki baskın rengi Türkçe renk adına çevirir."""
    img = Image.open(io.BytesIO(jpeg)).convert("RGB")
    w, h = img.size
    img = img.crop((w // 5, h // 5, w * 4 // 5, h * 4 // 5)).resize((48, 48))
    pal = img.quantize(colors=5)
    counts = sorted(pal.getcolors(), reverse=True)
    palette = pal.getpalette()
    _, idx = counts[0]
    r, g, b = palette[idx * 3: idx * 3 + 3]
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
