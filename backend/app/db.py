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
        conn.execute(text("UPDATE matches SET status = 'requested', requested_by = 'owner' WHERE status = 'claimed'"))
