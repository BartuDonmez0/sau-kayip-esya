import io
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import ai
from ..config import settings
from ..db import SessionLocal, get_db
from ..matching import run_matching
from ..models import Item, Match, Upload, User
from ..schemas import ItemIn, ItemOut, Suggestion, UploadOut
from ..security import current_member, current_user
from ..text import extract_identifiers, identifiers_from_analysis

router = APIRouter(tags=["items"])

class ItemDetailsIn(BaseModel):
    secret_details: str = Field(default="", max_length=1000)


CATEGORY_LABELS = {
    "cuzdan": "Cüzdan", "anahtar": "Anahtar", "telefon": "Telefon", "kimlik_kart": "Kimlik / kart",
    "kitap_defter": "Kitap / defter", "canta": "Çanta", "elektronik": "Elektronik",
    "gozluk": "Gözlük", "kiyafet": "Kıyafet", "taki_saat": "Takı / saat", "diger": "Diğer",
}


@router.post("/uploads", response_model=UploadOut)
def upload_photo(file: UploadFile = File(...), user: User = Depends(current_member), db: Session = Depends(get_db)):
    raw = file.file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if len(raw) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"Fotoğraf en fazla {settings.max_upload_mb} MB olabilir")
    try:
        img = Image.open(io.BytesIO(raw))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(400, "Geçerli bir fotoğraf değil")
    # Yeniden kodlama EXIF'i (GPS dahil) siler ve boyutu sınırlar.
    img.thumbnail((1600, 1600))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=85)
    jpeg = buf.getvalue()

    upload_id = uuid.uuid4()
    path = Path(settings.upload_dir) / f"{upload_id}.jpg"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(jpeg)

    analysis = ai.analyze_photo(jpeg, image_path=str(path))
    db.add(Upload(id=upload_id, owner_id=user.id, path=str(path), analysis=analysis))
    db.commit()
    return UploadOut(
        upload_id=upload_id,
        suggestion=Suggestion(
            category=analysis.get("category") or "diger",
            title=analysis.get("title") or "",
            color=analysis.get("color"),
            brand=analysis.get("brand") or None,
            description=analysis.get("description") or "",
        ),
        private_info_found=len(identifiers_from_analysis(analysis)),
        source=analysis["source"],
        quality_warnings=analysis.get("quality_warnings", []),
    )


def _match_in_background(item_id: int) -> None:
    with SessionLocal() as db:
        run_matching(db, item_id)


@router.post("/items", response_model=ItemOut)
def create_item(body: ItemIn, tasks: BackgroundTasks, user: User = Depends(current_member), db: Session = Depends(get_db)):
    day_ago = datetime.now(timezone.utc) - timedelta(days=1)
    recent = db.scalar(select(func.count()).where(Item.owner_id == user.id, Item.created_at >= day_ago))
    if recent >= settings.max_items_per_day:
        raise HTTPException(429, "Günlük ilan sınırına ulaştın")

    analysis: dict = {}
    photo_path = None
    if body.upload_id:
        up = db.get(Upload, body.upload_id)
        if up is None or up.owner_id != user.id or up.used:
            raise HTTPException(400, "Fotoğraf bulunamadı, tekrar yükle")
        up.used = True
        analysis, photo_path = up.analysis, up.path

    ai_description = analysis.get("description") or None
    embed_text = ". ".join(filter(None, [
        CATEGORY_LABELS[body.category], body.title, body.description, ai_description,
        f"Renk: {body.color}" if body.color else None, f"Marka: {body.brand}" if body.brand else None,
    ]))
    vector, source = ai.embed(embed_text)

    item = Item(
        owner_id=user.id, kind=body.kind, category=body.category, title=body.title.strip(),
        description=body.description.strip(), color=body.color, brand=body.brand,
        location_name=body.location_name, lat=body.lat, lng=body.lng, event_date=body.event_date,
        photo_path=photo_path, ai_description=ai_description, secret_details=body.secret_details.strip(),
        identifiers=sorted(extract_identifiers(body.secret_details) | identifiers_from_analysis(analysis)),
        embedding=vector, embed_source=source,
        active_until=datetime.now(timezone.utc) + timedelta(days=settings.listing_days),
    )
    db.add(item)
    db.commit()
    tasks.add_task(_match_in_background, item.id)
    return item_out(item)


def item_out(item: Item, matches: list[Match] | None = None) -> ItemOut:
    matches = [m for m in (matches or []) if m.status in ("chatting", "approved", "returned")]
    return ItemOut(
        id=item.id, kind=item.kind, status=item.status, category=item.category, title=item.title,
        description=item.description, color=item.color, brand=item.brand,
        location_name=item.location_name, event_date=item.event_date,
        has_photo=item.photo_path is not None, secret_details=item.secret_details,
        match_count=len(matches), active_until=item.active_until,
        needs_answer=item.status == "open" and item.reminded_at is not None,
    )


@router.patch("/items/{item_id}/details", response_model=ItemOut)
def update_item_details(item_id: int, body: ItemDetailsIn, tasks: BackgroundTasks,
                        user: User = Depends(current_member), db: Session = Depends(get_db)):
    item = db.get(Item, item_id)
    if item is None or item.owner_id != user.id:
        raise HTTPException(404, "İlan bulunamadı")
    if item.status != "open":
        raise HTTPException(409, "Yalnız açık ilanların gizli bilgisi güncellenebilir")
    uploads = db.scalars(select(Upload).where(Upload.path == item.photo_path)).all() if item.photo_path else []
    photo_ids = set()
    for upload in uploads:
        photo_ids.update(identifiers_from_analysis(upload.analysis or {}))
    retained_ids = set(item.identifiers or []) - extract_identifiers(item.secret_details or "")
    item.secret_details = body.secret_details.strip()
    item.identifiers = sorted(retained_ids | photo_ids | extract_identifiers(item.secret_details))
    db.commit()
    tasks.add_task(_match_in_background, item.id)
    return item_out(item)


@router.post("/items/{item_id}/extend", response_model=ItemOut)
def extend_item(item_id: int, tasks: BackgroundTasks, user: User = Depends(current_member), db: Session = Depends(get_db)):
    """"Hâlâ arıyorum": ilan süresi yeniden başlar ve ilan bir kez daha eşleştirmeye girer."""
    item = db.get(Item, item_id)
    if item is None or item.owner_id != user.id:
        raise HTTPException(404, "İlan bulunamadı")
    if item.status != "open":
        raise HTTPException(409, "Yalnız açık ilan uzatılabilir")
    item.active_until = datetime.now(timezone.utc) + timedelta(days=settings.listing_days)
    item.reminded_at = None
    db.commit()
    tasks.add_task(_match_in_background, item.id)
    return item_out(item)


@router.get("/items/mine", response_model=list[ItemOut])
def my_items(user: User = Depends(current_member), db: Session = Depends(get_db)):
    items = db.scalars(select(Item).where(Item.owner_id == user.id).order_by(Item.created_at.desc())).all()
    ids = [i.id for i in items]
    matches = db.scalars(select(Match).where(
        or_(Match.lost_item_id.in_(ids), Match.found_item_id.in_(ids)))).all() if ids else []
    return [item_out(i, [m for m in matches if i.id in (m.lost_item_id, m.found_item_id)]) for i in items]


@router.delete("/items/{item_id}", status_code=204)
def close_item(item_id: int, user: User = Depends(current_member), db: Session = Depends(get_db)):
    item = db.get(Item, item_id)
    if item is None or item.owner_id != user.id:
        raise HTTPException(404, "İlan bulunamadı")
    item.status = "closed"
    db.commit()


@router.get("/items/{item_id}/photo")
def item_photo(item_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Fotoğrafı ilan sahibi, onaylanmış eşleşmedeki karşı taraf ve yönetici görür."""
    item = db.get(Item, item_id)
    if item is None or item.photo_path is None:
        raise HTTPException(404, "Fotoğraf yok")
    if item.owner_id != user.id and not user.is_admin:
        approved = db.scalar(select(Match).where(
            or_(Match.lost_item_id == item.id, Match.found_item_id == item.id),
            Match.status.in_(["approved", "returned"])))
        other = approved and (approved.lost_item if approved.found_item_id == item.id else approved.found_item)
        if not other or other.owner_id != user.id:
            raise HTTPException(403, "Bu fotoğrafı görme yetkin yok")
    return FileResponse(item.photo_path, media_type="image/jpeg")
