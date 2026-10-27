import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import init_db
from .routers import auth, items, matches

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="SAÜ Kayıp Eşya", lifespan=lifespan)
# Kimlik doğrulama Bearer token ile (çerez yok); Expo web önizlemesi için tüm kaynaklara açık.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.include_router(auth.router)
app.include_router(items.router)
app.include_router(matches.router)


@app.get("/health")
def health():
    return {"ok": True, "ai": "gemini" if settings.gemini_api_key else "local"}
