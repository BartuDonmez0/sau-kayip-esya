"""Kayıp ↔ bulunan eşleştirme.

1. Aday: pgvector ile anlamsal olarak en yakın 50 ilan + gizli tanımlayıcısı (isim/tarih/no)
   birebir örtüşen ilanlar.
2. Skor: bileşenlerin ağırlıklı ortalaması; bilgisi olmayan bileşen (ör. konum girilmemiş)
   hesaba katılmaz, ağırlığı diğerlerine dağılır.
3. Fotoğraftaki kimlik bilgileri kayıp sahibinin gizli bilgileriyle güçlü eşleşirse
   skor en az 0.90 olur: cüzdandaki isim + doğum tarihi tek başına çok güçlü kanıttır.
   Böyle bir kişisel kanıt yoksa skor en fazla 0.85: "siyah anahtar" gibi genel
   benzerlik, sahiplik kanıtı sayılmaz.
4. Gizli bilgi (kullanıcının yalnız sisteme yazdığı ayırt edici ayrıntı: "anahtarlıkta M harfi",
   "kılıfın içinde konser bileti") karşı ilanın gizli bilgisi + açıklamasıyla kelime kelime
   karşılaştırılır. Güçlü örtüşme de sahiplik kanıtıdır: %85 sınırını kaldırır (en fazla %95);
   isim/tarih/numara kadar kesin olmadığı için %90 tabanı vermez.
"""
import math
from datetime import date, datetime, timedelta, timezone
from difflib import SequenceMatcher

from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import array
from sqlalchemy.orm import Session

from .config import settings
from .models import Item, Match
from .text import secret_tokens
from .notifications import push
from .realtime import hub
from .webhooks import emit, match_payload
from .visual import visual_similarity

WEIGHTS = {
    "semantic": 0.25, "identifiers": 0.25, "secret": 0.20, "category": 0.12,
    "color": 0.08, "location": 0.05, "date": 0.05,
}
STRONG_ID = 0.85
STRONG_SECRET = 0.6
NO_PROOF_CAP = 0.85
SECRET_PROOF_CAP = 0.95
VISUAL_POOL_LIMIT = 100
VISUAL_CANDIDATE_LIMIT = 5

# Ham kosinüs benzerliğini 0-1 aralığına yayan (alt, üst) sınırlar; kaynağa göre değişir.
SEMANTIC_RANGE = {"minilm": (0.35, 0.85)}

COLOR_FAMILIES = [
    {"mavi", "lacivert"}, {"kahverengi", "bej", "turuncu"}, {"gri", "gumus"},
    {"sari", "altin"}, {"kirmizi", "pembe"}, {"mor", "pembe"}, {"siyah", "lacivert"},
]
RELATED_CATEGORIES = [{"cuzdan", "kimlik_kart"}, {"telefon", "elektronik"}, {"canta", "kitap_defter"}]


def _clamp(x: float) -> float:
    return max(0.0, min(1.0, x))


def semantic_score(cosine: float, source: str) -> float:
    lo, hi = SEMANTIC_RANGE.get(source, (0.0, 1.0))
    return _clamp((cosine - lo) / (hi - lo))


def identifier_score(lost_ids: set[str], found_ids: set[str]) -> float | None:
    if not lost_ids or not found_ids:
        return None
    found_words = [t[2:] for t in found_ids if t.startswith("w:")]
    score = 0.0
    for tok in lost_ids:
        if tok.startswith("w:"):
            word = tok[2:]
            if any(SequenceMatcher(None, word, fw).ratio() >= 0.85 for fw in found_words):
                score += 0.35  # ad + soyad ≈ 0.70
        elif tok in found_ids:
            score += 0.5  # doğum tarihi / öğrenci no
    return _clamp(score)


def _same_word(a: str, b: str) -> bool:
    """Türkçe ekleri tolere eder: "kilifin" ~ "kilif", "cikartmasi" ~ "cikartma"."""
    if a == b:
        return True
    if min(len(a), len(b)) >= 4 and (a.startswith(b) or b.startswith(a)):
        return True
    return SequenceMatcher(None, a, b).ratio() >= 0.85


def _covered(tokens: set[str], pool: set[str]) -> float:
    if not tokens:
        return 0.0
    hit = sum(1 for tok in tokens if any(_same_word(tok, p) for p in pool))
    # 3 ayırt edici ayrıntı tam puan; uzun gizli metinde oran düşmesin.
    return _clamp(hit / min(len(tokens), 3))


def secret_score(lost: Item, found: Item) -> float | None:
    """Gizli bilgilerin karşı tarafın metninde (gizli bilgi + açıklama) geçme oranı.

    İki taraf da gizli bilgi yazdıysa ikisinin ortalaması; tek taraf yazdıysa yalnız o yön.
    Hiçbiri yazmadıysa bileşen hesaba katılmaz.
    """
    def text(i: Item, secret: bool) -> str:
        parts = [getattr(i, "description", None), getattr(i, "ai_description", None)]
        if secret:
            parts.append(getattr(i, "secret_details", None))
        return " ".join(filter(None, parts))

    ls, fs = secret_tokens(getattr(lost, "secret_details", "") or ""), secret_tokens(getattr(found, "secret_details", "") or "")
    if not ls and not fs:
        return None
    scores = []
    if ls:
        scores.append(_covered(ls, secret_tokens(text(found, True))))
    if fs:
        scores.append(_covered(fs, secret_tokens(text(lost, True))))
    return round(sum(scores) / len(scores), 3)


def category_score(a: str, b: str) -> float:
    if a == b:
        return 1.0
    return 0.5 if any({a, b} <= group for group in RELATED_CATEGORIES) else 0.0


def color_score(a: str | None, b: str | None) -> float | None:
    if not a or not b:
        return None
    if a == b:
        return 1.0
    return 0.5 if any({a, b} <= fam for fam in COLOR_FAMILIES) else 0.0


def location_score(lost: Item, found: Item) -> float | None:
    if None not in (lost.lat, lost.lng, found.lat, found.lng):
        meters = _haversine(lost.lat, lost.lng, found.lat, found.lng)
        return _clamp(1 - (meters - 150) / 1850)  # 150 m içi tam, 2 km'de sıfır
    if lost.location_name and found.location_name:
        return 1.0 if lost.location_name == found.location_name else 0.2  # aynı kampüs
    return None


def date_score(lost_date: date, found_date: date) -> float:
    delta = (found_date - lost_date).days
    if delta < -1:  # kaybedilmeden önce bulunmuş olamaz (1 gün tolerans)
        return 0.0
    if delta <= 3:
        return 1.0
    return _clamp(1 - (delta - 3) / 27)


def combine(parts: dict[str, float | None]) -> float:
    used = {k: v for k, v in parts.items() if k in WEIGHTS and v is not None}
    total = sum(WEIGHTS[k] * v for k, v in used.items()) / sum(WEIGHTS[k] for k in used)
    if (parts.get("identifiers") or 0) >= STRONG_ID:
        total = max(total, 0.90 + 0.09 * total)
    elif (parts.get("secret") or 0) >= STRONG_SECRET:
        total = min(total, SECRET_PROOF_CAP)
    else:
        total = min(total, NO_PROOF_CAP)
    return round(min(total, 0.99), 4)


def reasons(parts: dict[str, float | None]) -> list[str]:
    out = []
    ids = parts.get("identifiers")
    if ids is not None and ids >= STRONG_ID:
        out.append("Gizli bilgiler birebir eşleşti (isim, tarih, numara ya da ayrıntı)")
    elif ids:
        out.append("Kişisel bilgilerde kısmi eşleşme")
    secret = parts.get("secret")
    if secret is not None and secret >= STRONG_SECRET:
        out.append("Gizli ayrıntılar karşı tarafın anlattığıyla örtüşüyor")
    elif secret:
        out.append("Gizli ayrıntılarda kısmi örtüşme")
    if parts.get("category") == 1:
        out.append("Aynı kategori")
    if parts.get("color") == 1:
        out.append("Aynı renk")
    elif parts.get("color") == 0.5:
        out.append("Benzer renk")
    if (parts.get("semantic") or 0) >= 0.6:
        out.append("Açıklamalar benzer")
    if (parts.get("location") or 0) >= 0.8:
        out.append("Aynı/yakın konum")
    if parts.get("date") == 1:
        out.append("Tarihler uyumlu")
    return out


def score_pair(lost: Item, found: Item, cosine: float,
               visual_result: dict | None = None) -> tuple[float, dict]:
    parts = {
        "semantic": semantic_score(cosine, lost.embed_source),
        "identifiers": identifier_score(set(lost.identifiers or []), set(found.identifiers or [])),
        "secret": secret_score(lost, found),
        "category": category_score(lost.category, found.category),
        "color": color_score(lost.color, found.color),
        "location": location_score(lost, found),
        "date": date_score(lost.event_date, found.event_date),
    }
    visual = visual_result
    if visual is None and settings.visual_shadow_enabled:
        visual = visual_similarity(getattr(lost, "photo_path", None),
                                   getattr(found, "photo_path", None))
    parts["visual"] = visual["score"] if visual else None
    score = combine(parts)
    breakdown = {"parts": {k: (round(v, 3) if v is not None else None) for k, v in parts.items()},
                 "reasons": reasons(parts)}
    if visual:
        breakdown["visual_meta"] = {k: v for k, v in visual.items() if k != "score"}
    return score, breakdown


def rank_visual_candidates(
    pool: list[tuple[Item, float, dict]], existing_ids: set[int], limit: int = 5,
) -> list[tuple[Item, float, dict]]:
    """Select additional candidates from learned visual similarity only."""
    limit = max(0, min(limit, VISUAL_CANDIDATE_LIMIT))
    eligible = [entry for entry in pool
                if entry[0].id not in existing_ids
                and isinstance(entry[2].get("score"), (int, float))
                and str(entry[2].get("method", "")).startswith("fastembed:")]
    return sorted(eligible, key=lambda entry: (-entry[2]["score"], entry[0].id))[:limit]


def run_matching(db: Session, item_id: int) -> int:
    """Yeni ilan için karşı türdeki açık ilanları skorlar. Eşiği geçen çift otomatik eşleşir
    (anonim sohbet açılır); altındakiler yalnız yöneticinin gördüğü aday olarak kalır."""
    item = db.get(Item, item_id)
    if item is None or item.status != "open":
        return 0
    other_kind = "found" if item.kind == "lost" else "lost"
    since = datetime.now(timezone.utc) - timedelta(days=90)
    base = (Item.kind == other_kind, Item.status == "open", Item.owner_id != item.owner_id,
            Item.embed_source == item.embed_source,
            # Uzatılan ("hâlâ arıyorum") ilanlar 90 günden eski olsa da aday kalır.
            or_(Item.created_at >= since, Item.active_until >= datetime.now(timezone.utc)))

    distance = Item.embedding.cosine_distance(item.embedding).label("distance")
    nearest = db.execute(select(Item, distance).where(*base).order_by(distance).limit(50)).all()
    candidates = {cand.id: (cand, 1 - dist) for cand, dist in nearest}

    if item.identifiers:
        overlap = db.execute(
            select(Item, distance).where(*base, Item.identifiers.has_any(array(item.identifiers)))
        ).all()
        candidates.update({cand.id: (cand, 1 - dist) for cand, dist in overlap})

    visual_candidates: dict[int, dict] = {}
    if settings.visual_shadow_enabled and item.photo_path:
        visual_pool = db.execute(
            select(Item, distance).where(*base, Item.category == item.category, Item.photo_path.is_not(None))
            .order_by(Item.created_at.desc(), Item.id.asc()).limit(VISUAL_POOL_LIMIT)
        ).all()
        ranked_pool = []
        for cand, dist in visual_pool:
            if cand.id in candidates:
                continue
            visual = visual_similarity(item.photo_path, cand.photo_path)
            ranked_pool.append((cand, 1 - dist, visual))
        selected = rank_visual_candidates(ranked_pool, set(candidates), limit=VISUAL_CANDIDATE_LIMIT)
        for cand, cosine, visual in selected:
            candidates[cand.id] = (cand, cosine)
            visual_candidates[cand.id] = visual

    created: list[Match] = []
    for cand, cosine in candidates.values():
        lost, found = (item, cand) if item.kind == "lost" else (cand, item)
        score, breakdown = score_pair(lost, found, cosine, visual_candidates.get(cand.id))
        if cand.id in visual_candidates:
            breakdown["visual_meta"]["candidate_added"] = True
        if score < settings.match_min_score:
            continue
        existing = db.scalar(select(Match).where(
            Match.lost_item_id == lost.id, Match.found_item_id == found.id))
        auto = score >= settings.auto_match_score
        if existing is None:
            m = Match(lost_item_id=lost.id, found_item_id=found.id, score=score, breakdown=breakdown,
                      status="chatting" if auto else "suggested")
            db.add(m)
            if auto:
                created.append(m)
        elif existing.status == "suggested":
            existing.score, existing.breakdown = score, breakdown
            if auto:
                existing.status = "chatting"
                created.append(existing)
    db.commit()
    for m in created:
        emit("match.created", match_payload(m))
        for mine, other in ((m.lost_item, m.found_item), (m.found_item, m.lost_item)):
            hub.publish(mine.owner_id, {"type": "match", "event": "match.created", "match_id": m.id,
                                        "status": m.status, "title": other.title, "by_me": False})
            push([mine.owner_id], "match.created", other.title, {"match_id": m.id})
    return len(created)


def _haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6_371_000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))
