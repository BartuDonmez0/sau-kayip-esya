"""Jüri demosu için örnek kullanıcılar ve ilanlar.

SEED_DEMO=true ise API açılışta boş veritabanına otomatik ekler. Elle:
    docker compose exec api python -m app.seed

Tekrar çalıştırmak güvenli: veri zaten varsa bir şey eklemez.
"""
from datetime import date, timedelta

import httpx
from sqlalchemy import select

from .db import SessionLocal
from .models import User

API = "http://localhost:8000"
PASSWORD = "Demo12345"
USERS = {
    "bulan": ("bulan@ogr.sakarya.edu.tr", "Elif Bulan", "0555 000 00 01"),
    "kaybeden": ("ayse.kaya@ogr.sakarya.edu.tr", "Ayşe Kaya", "0555 000 00 02"),
    "diger": ("mehmet@ogr.sakarya.edu.tr", "Mehmet Demir", None),
}
today = date.today()


def d(days_ago: int) -> str:
    return (today - timedelta(days=days_ago)).isoformat()


FOUND = [
    dict(category="cuzdan", title="Siyah deri cüzdan", color="siyah", location_name="Kütüphane",
         description="Siyah deri, katlanır cüzdan. Köşesi yıpranmış, içinde birkaç kart var.",
         secret_details="Öğrenci kartında AYŞE KAYA, doğum tarihi 12.03.2004 yazıyor", event_date=d(1)),
    dict(category="anahtar", title="Kırmızı anahtarlıklı anahtar", color="kirmizi", location_name="Yemekhane",
         description="Üç anahtar, kırmızı plastik anahtarlık, biri araba anahtarı.", event_date=d(2)),
    dict(category="telefon", title="Mavi kılıflı telefon", color="mavi", brand="Samsung",
         location_name="Mühendislik Fakültesi", description="Mavi silikon kılıflı, ekranı çatlak.", event_date=d(0)),
    dict(category="gozluk", title="Siyah çerçeveli gözlük", color="siyah", location_name="Kongre Merkezi",
         description="Kahverengi kılıfı içinde numaralı gözlük.", event_date=d(3)),
]

LOST = {
    "kaybeden": [
        dict(category="cuzdan", title="Siyah cüzdanımı kaybettim", color="siyah", location_name="Kütüphane",
             description="Siyah deri cüzdan, eski ve yıpranmış. İçinde öğrenci kartım ve banka kartım var.",
             secret_details="Ayşe Kaya 12.03.2004", event_date=d(1)),
    ],
    "diger": [
        dict(category="anahtar", title="Anahtarlarım", color="kirmizi", location_name="Yemekhane",
             description="Kırmızı anahtarlık, 3 anahtar.", secret_details="Anahtarlıkta 'M' harfi var",
             event_date=d(2)),
        dict(category="kitap_defter", title="Lineer cebir kitabı", color="mavi", location_name="Fen-Edebiyat",
             description="Mavi kapaklı ders kitabı, içinde notlarım var.", event_date=d(4)),
    ],
}


def login(c, key: str) -> str:
    email, name, phone = USERS[key]
    r = c.post("/auth/register", json={"email": email, "password": PASSWORD, "full_name": name, "phone": phone})
    if r.status_code == 409:
        r = c.post("/auth/login", json={"email": email, "password": PASSWORD})
    r.raise_for_status()
    return r.json()["token"]


def seed(c) -> bool:
    """`c`: httpx.Client ya da FastAPI TestClient. Veri eklendiyse True."""
    tokens = {k: login(c, k) for k in USERS}
    if c.get("/items/mine", headers={"Authorization": f"Bearer {tokens['bulan']}"}).json():
        return False
    for body in FOUND:
        c.post("/items", json={"kind": "found", **body},
               headers={"Authorization": f"Bearer {tokens['bulan']}"}).raise_for_status()
    for key, items in LOST.items():
        for body in items:
            c.post("/items", json={"kind": "lost", **body},
                   headers={"Authorization": f"Bearer {tokens[key]}"}).raise_for_status()
    return True


def seed_if_empty(app) -> None:
    """Açılışta çağrılır. Sunucu henüz dinlemediği için istekler TestClient ile süreç içinden gider."""
    from fastapi.testclient import TestClient

    with SessionLocal() as db:
        if db.scalar(select(User).where(User.email == USERS["bulan"][0])):
            return
    seed(TestClient(app))


def main() -> None:
    with httpx.Client(base_url=API, timeout=60) as c:
        added = seed(c)
    print("Demo verisi eklendi." if added else "Demo verisi zaten var, atlandı.", "Şifre:", PASSWORD)
    for email, name, _ in USERS.values():
        print(f"  {email}  ({name})")


if __name__ == "__main__":
    main()
