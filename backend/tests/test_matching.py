from datetime import date
from types import SimpleNamespace

from app.ai import embed, rgb_to_name
from app.matching import combine, date_score, identifier_score, score_pair
from app.text import extract_identifiers


def item(**kw):
    base = dict(category="cuzdan", color="siyah", lat=None, lng=None, location_name="Kütüphane",
                event_date=date(2026, 10, 20), identifiers=[], embed_source="minilm")
    base.update(kw)
    return SimpleNamespace(**base)


def cos(a, b):
    return sum(x * y for x, y in zip(a, b))


def test_extract_identifiers_turkish_and_dates():
    ids = extract_identifiers("Adı: AYŞE  Soyadı: KAYA  Doğum Tarihi: 12.03.2004  Öğrenci No: 2201234567")
    assert {"w:ayse", "w:kaya", "d:20040312", "n:2201234567"} <= ids
    assert "w:dogum" not in ids and "w:soyadi" not in ids


def test_iso_and_dotted_dates_match():
    assert extract_identifiers("2004-03-12") == extract_identifiers("12/03/2004")


def test_name_plus_birthdate_is_strong():
    lost = extract_identifiers("Ayşe Kaya, 12.03.2004")
    found = extract_identifiers("T.C. KIMLIK KARTI AYSE KAYA 12.03.2004")
    assert identifier_score(lost, found) == 1.0
    assert combine({"semantic": 0.2, "identifiers": 1.0, "category": 1, "color": None,
                    "location": None, "date": 1}) >= 0.90


def test_wrong_person_does_not_boost():
    lost = extract_identifiers("Mehmet Demir 01.01.2003")
    found = extract_identifiers("AYSE KAYA 12.03.2004")
    assert identifier_score(lost, found) == 0.0


def test_found_before_lost_is_penalised():
    assert date_score(date(2026, 10, 20), date(2026, 10, 10)) == 0.0
    assert date_score(date(2026, 10, 20), date(2026, 10, 21)) == 1.0


def test_similar_descriptions_beat_unrelated():
    wallet, _ = embed("Cüzdan. Siyah deri cüzdan, köşesi yıpranmış")
    wallet2, _ = embed("Cüzdan. Siyah cüzdanımı kaybettim, eski ve yıpranmış deri")
    keys, _ = embed("Anahtar. Üç anahtar, kırmızı anahtarlık")
    lost = item()
    s_same, _ = score_pair(lost, item(), cos(wallet, wallet2))
    s_diff, _ = score_pair(lost, item(category="anahtar", color="kirmizi"), cos(wallet, keys))
    assert s_same > 0.7 > s_diff


def test_embedding_semantics():
    wallet, _ = embed("Siyah deri cüzdan")
    purse, _ = embed("Kaybettiğim kara cüzdan")
    book, _ = embed("Mavi kapaklı lineer cebir kitabı")
    print("cos wallet/purse", cos(wallet, purse), "wallet/book", cos(wallet, book))
    assert cos(wallet, purse) > cos(wallet, book) + 0.2


def test_rgb_to_name():
    assert rgb_to_name(10, 10, 10) == "siyah"
    assert rgb_to_name(20, 60, 200) == "mavi"
    assert rgb_to_name(200, 30, 30) == "kirmizi"


def test_generic_similarity_without_proof_is_capped():
    assert combine({"semantic": 1, "identifiers": None, "category": 1, "color": 1,
                    "location": 1, "date": 1}) == 0.85
