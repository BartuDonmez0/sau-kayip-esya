from datetime import date
from types import SimpleNamespace

from app.matching import rank_visual_candidates, score_pair


def candidate(item_id, score, method="fastembed:Qdrant/clip-ViT-B-32-vision"):
    item = SimpleNamespace(id=item_id)
    result = {"score": score, "method": method, "calibrated": False}
    return item, 0.25, result


def test_visual_candidates_recover_outside_text_top_50_and_are_bounded():
    text_top_50 = set(range(50))
    pool = [candidate(i, 0.9 - i / 1000) for i in range(50, 110)]
    pool.extend([candidate(12, 0.99), candidate(111, 0.2, "local_hsv_grid_edge_histogram_v1")])
    selected = rank_visual_candidates(pool, text_top_50, limit=5)
    assert [item.id for item, _, _ in selected] == [50, 51, 52, 53, 54]
    assert all(cosine == 0.25 for _, cosine, _ in selected)
    assert all(item.id not in text_top_50 for item, _, _ in selected)
    assert len(rank_visual_candidates(pool, text_top_50, limit=50)) == 5


def test_visual_candidate_rank_skips_unavailable_and_handcrafted_fallback():
    pool = [candidate(1, None), candidate(2, 0.99, "local_hsv_grid_edge_histogram_v1"),
            candidate(3, 0.71)]
    selected = rank_visual_candidates(pool, set())
    assert [item.id for item, _, _ in selected] == [3]


def test_visual_retrieval_result_is_reused_by_scorer(monkeypatch):
    import app.matching as matching

    monkeypatch.setattr(matching, "visual_similarity", lambda *_: (_ for _ in ()).throw(AssertionError("recomputed")))
    base = dict(category="cuzdan", color="siyah", lat=None, lng=None, location_name=None,
                event_date=date(2026, 10, 20), identifiers=[], embed_source="minilm",
                description="", ai_description=None, secret_details="", photo_path="photo.jpg")
    lost = SimpleNamespace(**base)
    found = SimpleNamespace(**base)
    score, breakdown = score_pair(lost, found, 0.75,
                                  {"score": 0.63, "method": "fastembed:test", "calibrated": False,
                                   "status": "descriptor_similarity_only"})
    baseline, _ = score_pair(lost, found, 0.75, {"score": None, "method": "none"})
    assert score == baseline
    assert breakdown["parts"]["visual"] == 0.63
