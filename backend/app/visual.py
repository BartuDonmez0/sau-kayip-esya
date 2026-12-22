"""Uncalibrated local visual descriptor for admin-only match diagnostics."""
from functools import lru_cache
import colorsys
import math
from pathlib import Path

from PIL import Image, ImageOps

from .config import settings

METHOD = "local_hsv_grid_edge_histogram_v1"


def _unit(values: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in values)) or 1.0
    return [v / norm for v in values]


@lru_cache(maxsize=512)
def _descriptor(path: str, mtime_ns: int) -> tuple[float, ...] | None:
    try:
        with Image.open(path) as image:
            image = ImageOps.exif_transpose(image).convert("RGB").resize((48, 48))
    except (OSError, ValueError):
        return None
    values = [0.0] * 48
    pixels = list(image.getdata())
    for y in range(48):
        for x in range(48):
            r, g, b = pixels[y * 48 + x]
            h, saturation, value = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            cell = (y // 24) * 2 + (x // 24)
            hue_bin = min(5, int(h * 6))
            sat_bin = 0 if saturation < 0.2 else 1
            values[cell * 12 + hue_bin * 2 + sat_bin] += 1
            values[cell * 12 + 10 + (1 if value >= 0.5 else 0)] += 0.25
    gray = ImageOps.grayscale(image)
    px = gray.load()
    edges = [0.0] * 8
    for y in range(1, 47, 2):
        for x in range(1, 47, 2):
            gx = int(px[x + 1, y]) - int(px[x - 1, y])
            gy = int(px[x, y + 1]) - int(px[x, y - 1])
            magnitude = math.hypot(gx, gy)
            if magnitude:
                angle = math.atan2(gy, gx) % math.pi
                edges[min(7, int(angle / math.pi * 8))] += magnitude
    return tuple(_unit(values + edges))


@lru_cache(maxsize=1)
def _image_model():
    from fastembed import ImageEmbedding

    return ImageEmbedding(model_name=settings.visual_image_model, cache_dir=settings.embed_cache_dir)


@lru_cache(maxsize=512)
def _learned_descriptor(path: str, mtime_ns: int, model_name: str) -> tuple[float, ...] | None:
    try:
        vector = next(iter(_image_model().embed([path])))
        values = vector.tolist() if hasattr(vector, "tolist") else list(vector)
        return tuple(_unit([float(value) for value in values]))
    except Exception:
        return None


def visual_similarity(path_a: str | None, path_b: str | None) -> dict:
    """Return descriptive similarity only; never feed this score into matching."""
    if not path_a or not path_b:
        return {"score": None, "method": METHOD, "calibrated": False, "status": "missing_photo"}
    try:
        a, b = Path(path_a), Path(path_b)
        if settings.visual_image_model:
            da = _learned_descriptor(str(a), a.stat().st_mtime_ns, settings.visual_image_model)
            db = _learned_descriptor(str(b), b.stat().st_mtime_ns, settings.visual_image_model)
            method = f"fastembed:{settings.visual_image_model}"
        else:
            da = db = None
            method = METHOD
        if da is None or db is None:
            da = _descriptor(str(a), a.stat().st_mtime_ns)
            db = _descriptor(str(b), b.stat().st_mtime_ns)
            method = METHOD
    except OSError:
        da = db = None
    if da is None or db is None:
        return {"score": None, "method": METHOD, "calibrated": False, "status": "unavailable"}
    similarity = max(-1.0, min(1.0, sum(x * y for x, y in zip(da, db))))
    return {"score": round(max(0.0, similarity), 4), "method": method,
            "calibrated": False, "status": "descriptor_similarity_only"}
