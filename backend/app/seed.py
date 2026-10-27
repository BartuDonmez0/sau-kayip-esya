"""Jüri demosu için örnek kullanıcılar ve ilanlar.

SEED_DEMO=true ise API açılışta boş veritabanına otomatik ekler. Elle:
    docker compose exec api python -m app.seed

Tekrar çalıştırmak güvenli: veri zaten varsa bir şey eklemez.

Test hesapları test01, test02, test03: kimlik = şifre (girişte yalnız "test01" yazılır).
Şifre kayıt kuralından (≥8) kısa olduğu için doğrudan veritabanına eklenir.
"""
from datetime import date, timedelta

import httpx
from sqlalchemy import select

from .db import SessionLocal
from .models import User
from .security import hash_password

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


TEST_USERS = ["test01", "test02", "test03"]
TEST_DOMAIN = "ogr.sakarya.edu.tr"

# (sahip, tür, ilan). Skorlar yalnız yönetici panelinde görünür; %70 ve üstü otomatik eşleşir.
# Beklenen: A ≥%90 (isim + numara), B kanıtsız ≤%85, C ≥%90 (isim + doğum tarihi),
# D gizli ayrıntı örtüşmesiyle %85 üstü; şemsiye, sweatshirt ve saat hiçbir şeyle eşleşmez.
TEST_ITEMS = [
    # A: test01 kaybetti, test02 buldu, gizli bilgi tutuyor
    ("test01", "lost", dict(category="canta", title="Lacivert sırt çantam", color="lacivert",
        location_name="Mühendislik Fakültesi", event_date=d(1),
        description="Lacivert sırt çantası, ön cebinde fermuar bozuk. İçinde defter ve hesap makinesi var.",
        secret_details="Defterin kapağında Test Bir, öğrenci no 2210012345")),
    ("test02", "found", dict(category="canta", title="Lacivert sırt çantası", color="lacivert",
        location_name="Mühendislik Fakültesi", event_date=d(1),
        description="Lacivert sırt çantası, amfide sıranın altında kalmış. İçinde defter var.",
        secret_details="Defterde TEST BİR 2210012345 yazıyor")),
    # B: kanıt yok, benzer eşya
    ("test01", "lost", dict(category="elektronik", title="Beyaz kablosuz kulaklık", color="beyaz",
        location_name="Kütüphane", event_date=d(2),
        description="Beyaz kablosuz kulaklık, şarj kutusunun kapağı çizik.")),
    ("test02", "found", dict(category="elektronik", title="Beyaz kulaklık kutusu", color="beyaz",
        location_name="Kütüphane", event_date=d(1),
        description="Beyaz kablosuz kulaklık şarj kutusu, masada unutulmuş.")),
    # C: test02 kaybetti, test03 buldu, isim ve doğum tarihi tutuyor
    ("test02", "lost", dict(category="kimlik_kart", title="Öğrenci kartımı kaybettim", color="beyaz",
        location_name="Yemekhane", event_date=d(0),
        description="Öğrenci kimlik kartı, şeffaf kartlıkta.",
        secret_details="Test İki, doğum tarihi 05.06.2003")),
    ("test03", "found", dict(category="kimlik_kart", title="Öğrenci kartı bulundu", color="beyaz",
        location_name="Yemekhane", event_date=d(0),
        description="Şeffaf kartlık içinde öğrenci kartı, tepsi bölümünde bulundu.",
        secret_details="Kartta TEST İKİ, 05.06.2003 yazıyor")),
    # D: kişisel bilgi yok ama gizli ayrıntı (çıkartma) iki tarafta da var -> %85 sınırını aşar
    ("test03", "lost", dict(category="diger", title="Gri termos", color="gri",
        location_name="Kütüphane", event_date=d(1),
        description="Gri çelik termos, 500 ml, kapağı siyah.",
        secret_details="Termosun altında kedi çıkartması ve çizik var")),
    ("test01", "found", dict(category="diger", title="Gri termos bulundu", color="gri",
        location_name="Kütüphane", event_date=d(1),
        description="Gri metal termos, siyah kapaklı, masada kalmış.",
        secret_details="Altına kedi çıkartması yapıştırılmış")),
    # E: sohbette karşılaştırma senaryosu. test02 kaybetti, test01 buldu; ayrıntılar sohbette doğrulanır.
    ("test02", "lost", dict(category="elektronik", title="Siyah USB bellek", color="siyah",
        location_name="Mühendislik Fakültesi", event_date=d(0),
        description="Siyah 64 GB USB bellek, bilgisayar laboratuvarında takılı kalmış olabilir.",
        secret_details="Üzerine turuncu bant sardım, kapağı kayıp. İçinde bitirme_projesi klasörü var")),
    ("test01", "found", dict(category="elektronik", title="USB bellek bulundu", color="siyah",
        location_name="Mühendislik Fakültesi", event_date=d(0),
        description="Bilgisayar laboratuvarında 3. sıradaki bilgisayarda takılı siyah USB bellek.",
        secret_details="Turuncu bant sarılı, kapağı yok, 64 GB yazıyor")),
    # Eşleşmeyenler
    ("test01", "lost", dict(category="diger", title="Mor şemsiye", color="mor",
        location_name="Fen-Edebiyat Fakültesi", event_date=d(3),
        description="Katlanır mor şemsiye, sapı tahta.")),
    ("test03", "lost", dict(category="kiyafet", title="Gri kapüşonlu sweatshirt", color="gri",
        location_name="Spor Salonu", event_date=d(2),
        description="Gri kapüşonlu sweatshirt, M beden, kolunda leke var.")),
    ("test03", "found", dict(category="taki_saat", title="Gümüş kol saati", color="gumus",
        location_name="Rektörlük", event_date=d(4),
        description="Gümüş metal kordonlu kol saati, kadranı siyah.")),
]


def ensure_test_users(db) -> bool:
    """Eksik test hesaplarını ekler. Yeni eklendiyse True."""
    added = False
    for n, uid in enumerate(TEST_USERS, 1):
        email = f"{uid}@{TEST_DOMAIN}"
        if not db.scalar(select(User).where(User.email == email)):
            db.add(User(email=email, password_hash=hash_password(uid), full_name=f"Test {n:02d}"))
            added = True
    db.commit()
    return added


def seed_test(c) -> bool:
    """Test hesaplarını ve örnek olayları ekler; test01'in ilanı varsa atlar."""
    with SessionLocal() as db:
        ensure_test_users(db)
    tokens = {}
    for uid in TEST_USERS:
        r = c.post("/auth/login", json={"email": uid, "password": uid})
        r.raise_for_status()
        tokens[uid] = r.json()["token"]
    if c.get("/items/mine", headers={"Authorization": f"Bearer {tokens['test01']}"}).json():
        return False
    for uid, kind, body in TEST_ITEMS:
        c.post("/items", json={"kind": kind, **body},
               headers={"Authorization": f"Bearer {tokens[uid]}"}).raise_for_status()
    return True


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
        demo = not db.scalar(select(User).where(User.email == USERS["bulan"][0]))
        test = not db.scalar(select(User).where(User.email == f"test01@{TEST_DOMAIN}"))
    c = TestClient(app)
    if demo:
        seed(c)
    if test:
        seed_test(c)


def main() -> None:
    with httpx.Client(base_url=API, timeout=60) as c:
        added = seed(c)
        test_added = seed_test(c)
    print("Demo verisi eklendi." if added else "Demo verisi zaten var, atlandı.", "Şifre:", PASSWORD)
    for email, name, _ in USERS.values():
        print(f"  {email}  ({name})")
    print("Test verisi eklendi." if test_added else "Test verisi zaten var, atlandı.",
          "Giriş: kimlik = şifre ->", ", ".join(TEST_USERS))


if __name__ == "__main__":
    main()
