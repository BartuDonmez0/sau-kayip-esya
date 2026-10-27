from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings

engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from . import models  # noqa: F401  tabloları Base'e kaydeder

    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE INDEX IF NOT EXISTS ix_items_embedding "
            "ON items USING hnsw (embedding vector_cosine_ops)"
        ))
        # create_all var olan tabloya sütun eklemez; geriye uyumlu küçük göçler burada.
        conn.execute(text("ALTER TABLE matches ADD COLUMN IF NOT EXISTS requested_by varchar(6)"))
        conn.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS read_at timestamptz"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false"))
        conn.execute(text("ALTER TABLE matches ADD COLUMN IF NOT EXISTS owner_ok boolean NOT NULL DEFAULT false"))
        conn.execute(text("ALTER TABLE matches ADD COLUMN IF NOT EXISTS finder_ok boolean NOT NULL DEFAULT false"))
        conn.execute(text("ALTER TABLE matches ADD COLUMN IF NOT EXISTS delivery_meeting_place varchar(120)"))
        conn.execute(text("ALTER TABLE matches ADD COLUMN IF NOT EXISTS delivery_proposed_at timestamptz"))
        conn.execute(text("ALTER TABLE matches ADD COLUMN IF NOT EXISTS delivery_proposed_by integer REFERENCES users(id)"))
        conn.execute(text("ALTER TABLE matches ADD COLUMN IF NOT EXISTS delivery_status varchar(24)"))
        # Tek taraflı onay döneminden kalan approved eşleşmeler iki taraflı sayılır.
        conn.execute(text("UPDATE matches SET owner_ok = true, finder_ok = true WHERE status IN ('approved', 'returned')"))
        # Elle istek/kabul akışından otomatik eşleşmeye geçiş: eşiği geçen açık adaylar sohbete döner.
        conn.execute(text(
            "UPDATE matches SET status = 'chatting' WHERE status IN ('suggested', 'requested', 'claimed') "
            "AND score >= :s"), {"s": settings.auto_match_score})
    ensure_admin()


def ensure_admin() -> None:
    from sqlalchemy import select

    from .models import User
    from .security import hash_password

    with SessionLocal() as db:
        email = "admin@ogr.sakarya.edu.tr"
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            db.add(User(email=email, password_hash=hash_password(settings.admin_password),
                        full_name="Yönetici", is_admin=True))
        elif not user.is_admin:
            user.is_admin = True
        db.commit()
