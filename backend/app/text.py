"""Türkçe metin normalizasyonu ve gizli tanımlayıcı (isim, tarih, numara) çıkarımı."""
import re

_TR = str.maketrans("çğıöşüâîûÇĞİÖŞÜI", "cgiosuaiucgiosui")

# Kart/kimlik üzerindeki kalıp kelimeler ve renkler kişiyi ayırt etmez; eşleşmeye katılmaz.
STOPWORDS = {
    "ve", "ile", "bir", "bu", "icin", "icinde", "var", "yok", "olan", "gibi", "cok", "the", "and",
    "adi", "soyadi", "ad", "soyad", "name", "surname", "given", "names", "dogum", "tarihi", "tarih",
    "date", "birth", "kimlik", "karti", "kart", "ogrenci", "student", "no", "numarasi", "numara",
    "turkiye", "cumhuriyeti", "republic", "turkey", "identity", "card", "sakarya", "universitesi",
    "university", "fakultesi", "fakulte", "bolumu", "bolum", "gecerlilik", "valid", "until", "seri",
    "uyruk", "nationality", "cinsiyet", "sex", "anne", "baba", "imza", "signature", "banka", "bank",
    "cuzdan", "cuzdanim", "cuzdani", "anahtar", "telefon", "kitap", "canta",
    "siyah", "beyaz", "gri", "kahverengi", "bej", "kirmizi", "turuncu", "sari", "yesil", "mavi",
    "lacivert", "mor", "pembe", "gumus", "altin", "deri", "renkli", "kucuk", "buyuk",
}

_DMY = re.compile(r"\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b")
_YMD = re.compile(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b")
_NUM = re.compile(r"\b\d{5,}\b")
_WORD = re.compile(r"[a-z]{3,}")


def normalize(text: str) -> str:
    return text.translate(_TR).lower()


def _date_token(y: str, m: str, d: str) -> str | None:
    yi, mi, di = int(y), int(m), int(d)
    if 1900 <= yi <= 2100 and 1 <= mi <= 12 and 1 <= di <= 31:
        return f"d:{yi:04d}{mi:02d}{di:02d}"
    return None


def extract_identifiers(*texts: str) -> set[str]:
    """Serbest metinden eşleştirilebilir tanımlayıcılar: w:isim, d:YYYYAAGG, n:numara."""
    out: set[str] = set()
    for raw in texts:
        if not raw:
            continue
        t = normalize(raw)
        for m in _DMY.finditer(t):
            if tok := _date_token(m.group(3), m.group(2), m.group(1)):
                out.add(tok)
        for m in _YMD.finditer(t):
            if tok := _date_token(m.group(1), m.group(2), m.group(3)):
                out.add(tok)
        stripped = _YMD.sub(" ", _DMY.sub(" ", t))
        out.update(f"n:{n}" for n in _NUM.findall(stripped))
        out.update(f"w:{w}" for w in _WORD.findall(stripped) if w not in STOPWORDS)
    return out


def identifiers_from_analysis(analysis: dict) -> set[str]:
    return extract_identifiers(
        analysis.get("visible_text", ""),
        " ".join(analysis.get("names", []) or []),
        " ".join(analysis.get("dates", []) or []),
        " ".join(analysis.get("numbers", []) or []),
    )
