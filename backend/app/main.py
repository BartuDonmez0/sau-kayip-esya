import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .journey import router as journey_router
from .config import settings
from .db import init_db
from .realtime import hub
from .routers import admin, auth, items, matches

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    hub.bind(asyncio.get_running_loop())
    init_db()
    if settings.seed_demo:
        from .seed import seed_if_empty
        seed_if_empty(_app)
    from . import maintenance
    task = asyncio.create_task(maintenance.loop())
    yield
    task.cancel()


app = FastAPI(title="SAÜ Kayıp Eşya", lifespan=lifespan)
# Kimlik doğrulama Bearer token ile (çerez yok); Expo web önizlemesi için tüm kaynaklara açık.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.include_router(auth.router)
app.include_router(items.router)
app.include_router(matches.router)
app.include_router(admin.router)
app.include_router(journey_router)


@app.get("/health")
def health():
    return {"ok": True, "ai": "deepseek" if settings.deepseek_api_key else "local"}
