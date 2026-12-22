import uuid
from datetime import date, datetime, timezone

from pgvector.sqlalchemy import Vector
from sqlalchemy import Date, DateTime, Float, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .config import settings
from .db import Base


def now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(100))
    full_name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str | None] = mapped_column(String(30))
    # Yönetici yalnız izler (eşleşmeler, kullanıcılar, sohbetler); ilan vermez.
    is_admin: Mapped[bool] = mapped_column(default=False)
    # Yönetici şikayet üzerine askıya alabilir; askıdaki hesap giriş yapamaz.
    suspended: Mapped[bool] = mapped_column(default=False)
    # Expo push token'ı (yalnız derlenmiş uygulamada); web bildirimi tarayıcıda yerel.
    push_token: Mapped[str | None] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Upload(Base):
    """Form gönderilmeden önce analiz edilen fotoğraf. Analiz sonucu sunucuda kalır,
    istemciye yalnız kişisel bilgi içermeyen öneriler döner."""
    __tablename__ = "uploads"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    path: Mapped[str] = mapped_column(String(300))
    analysis: Mapped[dict] = mapped_column(JSONB, default=dict)
    used: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Item(Base):
    __tablename__ = "items"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(5))  # lost | found
    status: Mapped[str] = mapped_column(String(10), default="open")  # open | matched | returned | closed
    category: Mapped[str] = mapped_column(String(30))
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, default="")
    color: Mapped[str | None] = mapped_column(String(20))
    brand: Mapped[str | None] = mapped_column(String(60))
    location_name: Mapped[str | None] = mapped_column(String(80))
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    event_date: Mapped[date] = mapped_column(Date)
    photo_path: Mapped[str | None] = mapped_column(String(300))
    ai_description: Mapped[str | None] = mapped_column(Text)

    # Gizli alanlar: hiçbir zaman karşı tarafa ham haliyle gösterilmez.
    secret_details: Mapped[str] = mapped_column(Text, default="")
    identifiers: Mapped[list] = mapped_column(JSONB, default=list)

    embedding = mapped_column(Vector(settings.embed_dim))
    embed_source: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    # İlan süresi: dolunca sahibine sorulur (reminded_at), cevap gelmezse kapanır.
    active_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reminded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    owner: Mapped[User] = relationship()


class Match(Base):
    __tablename__ = "matches"
    __table_args__ = (UniqueConstraint("lost_item_id", "found_item_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    lost_item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    found_item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    score: Mapped[float] = mapped_column(Float)
    breakdown: Mapped[dict] = mapped_column(JSONB, default=dict)
    # Skor eşiği geçerse doğrudan chatting (otomatik eşleşme), geçmezse suggested (yalnız yönetici görür).
    # chatting -> approved -> returned ; chatting -> rejected. requested eski akıştan kalma.
    status: Mapped[str] = mapped_column(String(10), default="suggested")
    requested_by: Mapped[str | None] = mapped_column(String(6))  # owner | finder
    # İki taraf da "bu eşleşme doğru" demeli; ikisi de onaylayınca approved olur.
    owner_ok: Mapped[bool] = mapped_column(default=False)
    finder_ok: Mapped[bool] = mapped_column(default=False)
    claim_message: Mapped[str | None] = mapped_column(Text)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivery_meeting_place: Mapped[str | None] = mapped_column(String(120))
    delivery_proposed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivery_proposed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    delivery_status: Mapped[str | None] = mapped_column(String(24))  # proposed | confirmed | reschedule_requested
    # Teslim kodu: çift onayda üretilir, yalnız sahibe gösterilir. Bulan kişi buluşmada bu kodu
    # girince teslim kesinleşir (sahte "teslim ettim" işaretini önler).
    handover_code: Mapped[str | None] = mapped_column(String(4))
    handover_attempts: Mapped[int] = mapped_column(default=0)
    returned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    lost_item: Mapped[Item] = relationship(foreign_keys=[lost_item_id])
    found_item: Mapped[Item] = relationship(foreign_keys=[found_item_id])


class Message(Base):
    """Eşleşme içi yazışma. Sahiplenme talebinden itibaren açılır; onaya kadar taraflar
    birbirini yalnız rolüyle ("Bulan kişi" / "Eşya sahibi") görür."""
    __tablename__ = "messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id"), index=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Report(Base):
    """Sohbetteki karşı tarafı şikayet. Yönetici inceler; gerekirse hesabı askıya alır."""
    __tablename__ = "reports"
    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("matches.id"), index=True)
    reporter_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    reported_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    reason: Mapped[str] = mapped_column(String(20))  # spam | harassment | fake_claim | other
    note: Mapped[str] = mapped_column(Text, default="")
    blocked: Mapped[bool] = mapped_column(default=False)
    status: Mapped[str] = mapped_column(String(10), default="open")  # open | resolved
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    match: Mapped[Match] = relationship()
    reporter: Mapped[User] = relationship(foreign_keys=[reporter_id])
    reported: Mapped[User] = relationship(foreign_keys=[reported_id])
