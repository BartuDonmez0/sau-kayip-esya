import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from .ai import CATEGORIES, COLORS


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=30)


class LoginIn(BaseModel):
    email: str = Field(min_length=2, max_length=254)  # e-posta ya da test kimliği (test01)
    password: str


class TokenOut(BaseModel):
    token: str
    user: "UserOut"


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    phone: str | None
    is_admin: bool = False


class Suggestion(BaseModel):
    category: str
    title: str
    color: str | None
    brand: str | None
    description: str


class UploadOut(BaseModel):
    upload_id: uuid.UUID
    suggestion: Suggestion
    private_info_found: int  # fotoğrafta okunup gizlenen kişisel bilgi sayısı
    source: str
    quality_warnings: list[str] = Field(default_factory=list)


class ItemIn(BaseModel):
    kind: Literal["lost", "found"]
    category: Literal[tuple(CATEGORIES)]  # type: ignore[valid-type]
    title: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=2000)
    color: Literal[tuple(COLORS)] | None = None  # type: ignore[valid-type]
    brand: str | None = Field(default=None, max_length=60)
    location_name: str | None = Field(default=None, max_length=80)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    event_date: date
    upload_id: uuid.UUID | None = None
    secret_details: str = Field(default="", max_length=1000)


class ItemOut(BaseModel):
    id: int
    kind: str
    status: str
    category: str
    title: str
    description: str
    color: str | None
    brand: str | None
    location_name: str | None
    event_date: date
    has_photo: bool
    secret_details: str
    match_count: int = 0
    active_until: datetime | None = None
    needs_answer: bool = False  # süre doldu, "hâlâ arıyor musun?" cevabı bekleniyor


class Contact(BaseModel):
    full_name: str
    email: str
    phone: str | None


class CounterpartItem(BaseModel):
    """Karşı tarafın ilanı. Onaydan önce yalnız genel bilgiler görünür."""
    id: int
    category: str
    title: str
    color: str | None
    location_name: str | None
    event_date: date
    description: str | None = None
    has_photo: bool = False
    secret_details: str | None = None  # yalnız bulan kişi, eşleşme kurulunca görür


class DeliveryPlanOut(BaseModel):
    meeting_place: str
    proposed_at: datetime
    proposed_by: Literal["owner", "finder"]
    status: Literal["proposed", "confirmed", "reschedule_requested"]


class DeliveryPlanIn(BaseModel):
    meeting_place: str = Field(min_length=1, max_length=120)
    proposed_at: datetime


class DeliveryResponseIn(BaseModel):
    proposed_at: datetime | None = None


class MatchOut(BaseModel):
    id: int
    """Kullanıcıya giden eşleşme. Skor yok: eşleştirmeyi sistem arkada yapar."""
    status: str
    role: Literal["owner", "finder"]
    my_item_id: int
    other: CounterpartItem
    contact: Contact | None = None
    message_count: int = 0
    can_message: bool = False
    my_ok: bool = False     # ben eşleşmeyi onayladım
    other_ok: bool = False  # karşı taraf onayladı
    other_online: bool = False
    delivery_plan: DeliveryPlanOut | None = None
    handover_code: str | None = None  # yalnız sahibe, approved iken: buluşmada bulana söyler
    reported: bool = False            # bu eşleşmede karşı tarafı şikayet ettim


class ChatSummary(BaseModel):
    """Sohbetler listesinde bir satır."""
    match_id: int
    status: str
    role: Literal["owner", "finder"]
    title: str             # karşı tarafın ilan başlığı
    category: str
    name: str              # onaydan önce rol, sonra ad
    last_message: str | None
    last_at: datetime | None
    unread: int
    other_online: bool


class MessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=1000)


class MessageOut(BaseModel):
    id: int
    mine: bool
    sender: str  # onaydan önce rol, sonra ad
    body: str
    created_at: datetime
    read: bool = False


TokenOut.model_rebuild()


# --- Yönetici paneli (skor ve gizli bilgiler yalnız burada) ---

class AdminStats(BaseModel):
    users: int
    lost_open: int
    found_open: int
    items_total: int
    matches: dict[str, int]
    messages: int
    auto_match_percent: int
    reports_open: int = 0


class AdminUser(BaseModel):
    id: int
    email: str
    full_name: str
    phone: str | None
    created_at: datetime
    lost: int
    found: int
    suspended: bool = False
    reports: int = 0  # hakkındaki açık şikayet sayısı


class AdminItem(BaseModel):
    id: int
    kind: str
    status: str
    category: str
    title: str
    description: str
    color: str | None
    location_name: str | None
    event_date: date
    secret_details: str
    has_photo: bool
    owner_id: int
    owner_name: str
    owner_email: str
    created_at: datetime


class AdminMatch(BaseModel):
    id: int
    status: str
    score: float
    percent: int
    auto: bool  # eşiği geçti, sistem otomatik eşleştirdi
    owner_ok: bool
    finder_ok: bool
    parts: dict[str, float | None]
    reasons: list[str]
    lost: AdminItem
    found: AdminItem
    message_count: int
    created_at: datetime
    last_message_at: datetime | None
    visual_meta: dict | None = None


class AdminMessage(BaseModel):
    id: int
    sender_name: str
    sender_role: Literal["owner", "finder"]
    body: str
    created_at: datetime
    read: bool



class PushTokenIn(BaseModel):
    token: str | None = Field(default=None, max_length=200)


class HandoverIn(BaseModel):
    code: str = Field(pattern=r"^\d{4}$")


class ReportIn(BaseModel):
    reason: Literal["spam", "harassment", "fake_claim", "other"]
    note: str = Field(default="", max_length=500)
    block: bool = False  # şikayetle birlikte sohbeti kapat


class AdminReport(BaseModel):
    id: int
    match_id: int
    match_title: str
    reporter_id: int
    reporter_name: str
    reported_id: int
    reported_name: str
    reported_suspended: bool
    reason: str
    note: str
    blocked: bool
    status: str
    created_at: datetime


class SuspendIn(BaseModel):
    suspended: bool
