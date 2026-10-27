# Mimari

```
 Telefon (Expo Go / derlenmiş uygulama)        Tarayıcı
            │  http://<ip>:18380                   │  http://<ip>:18300
            ▼                                      ▼
      ┌───────────┐                        ┌──────────────┐
      │    api    │◄──── /api/ proxy ──────│  web (nginx) │  React Native Web derlemesi
      │  FastAPI  │                        └──────────────┘
      └─────┬─────┘
            │ SQLAlchemy             ┌───────────────────────────────┐
            ▼                        │ api süreci içinde:            │
      ┌───────────┐                  │  Tesseract OCR (tur+eng)      │
      │    db     │ PostgreSQL 16    │  fastembed MiniLM (384 boyut) │
      │ pgvector  │ 127.0.0.1:15433  │  DeepSeek (isteğe bağlı, HTTP)│
      └───────────┘                  │  webhook gönderici (thread)   │
                                     └───────────────────────────────┘
```

## Servisler (`compose.yaml`)
| Servis | İmaj | Port | Not |
|---|---|---|---|
| `db` | `pgvector/pgvector:pg16` | `127.0.0.1:15433` | Yalnız bu bilgisayar. Volume: `pgdata` |
| `api` | `backend/Dockerfile` | `${BIND_IP}:18380` | Embedding modeli imaja gömülü, internet gerekmez. Volume: `uploads` |
| `web` | `mobile/Dockerfile` | `${BIND_IP}:18300` | `expo export --platform web` + nginx; `EXPO_PUBLIC_API_URL=/api` |

## Veri modeli (`backend/app/models.py`)
- **User**: e-posta (yalnız `ALLOWED_EMAIL_DOMAINS`), bcrypt şifre, ad, telefon, `is_admin` (yönetici yalnız izler, ilan vermez).
- **Upload**: form gönderilmeden önce yüklenen fotoğraf + analiz sonucu (OCR metni dahil). İstemciye yalnız kişisel bilgi içermeyen öneri döner.
- **Item**: `kind` lost|found, `status` open|matched|returned|closed, kategori, başlık, açıklama, renk, marka, yer (ad ve/veya lat/lng), tarih, fotoğraf yolu, `secret_details` (kullanıcının yazdığı gizli bilgi), `identifiers` (JSONB: `w:isim`, `d:YYYYAAGG`, `n:numara`), `embedding vector(384)` + HNSW indeksi.
- **Match**: lost↔found çifti, skor, `breakdown` (bileşenler + gerekçeler; yalnız yönetici görür), `status`: skor ≥ 0.70 ise doğrudan `chatting`, değilse `suggested` (aday) → `approved` → `returned` ya da `rejected`. `requested_by`/`claim_message` eski istek akışından kalma, kullanılmıyor.
- **Message**: eşleşme içi yazışma, `read_at` (okundu bilgisi).

## İstek akışları
**Fotoğraf yükleme** (`POST /uploads`): boyut sınırı → Pillow ile aç, EXIF'e göre döndür, 1600 px'e küçült, JPEG olarak yeniden kodla (EXIF/GPS silinir) → `ai.analyze_photo` (renk + OCR + DeepSeek) → `Upload` kaydı → öneri döner.

**İlan oluşturma** (`POST /items`): günlük sınır → upload sahipliği → gizli metin + OCR'dan tanımlayıcılar → embedding → kayıt → `BackgroundTasks` ile `run_matching`.

**Eşleştirme**: [eslestirme.md](eslestirme.md).

**Sohbet ve teslim**: sistem eşiği geçen çifti kendisi eşleştirir ve anonim sohbeti açar (istek/kabul yok) → taraflar konuşur (WebSocket ile canlı, okundu bilgisi) → iki taraf da `approve` (çift onay: `owner_ok` + `finder_ok`; aynı eşyanın diğer açık eşleşmeleri kapanır, fotoğraf ve iletişim açılır) → `returned`. İki taraf da `reject` ile sohbeti kapatabilir ("Benim değil").

**Yönetici** (`routers/admin.py`): tüm kullanıcılar, ilanlar (gizli bilgi dahil), eşleşmeler (skor + bileşenler, adaylar dahil) ve sohbet dökümleri; salt okunur. Mobilde `app/admin/` sekmeleri.

**Canlı kanal** (`realtime.py`): her istemci `/ws?token=` ile bağlanır; uç noktalar durum değişince ve mesajda `hub.publish` ile iki tarafa olay iter. Senkron uçlar thread havuzunda çalıştığı için gönderim `run_coroutine_threadsafe` ile olay döngüsüne bırakılır. nginx `/api/ws`'yi Upgrade başlıklarıyla geçirir.

## Kimlik doğrulama
JWT (HS256, 7 gün), `Authorization: Bearer`. Mobil token'ı SecureStore'da, web'de localStorage'da tutar. Giriş: e-posta başına 15 dk'da 5 hatalı deneme (bellek içi; çok süreçte paylaşılmaz).

## Ağ
- Telefon (Expo Go) API adresini Expo sunucusunun IP'sinden türetir (`lib/api.ts`), port 18380. Farklıysa `EXPO_PUBLIC_API_URL`.
- Web derlemesi aynı kökenden `/api` kullanır; CORS sorunu yok.
- Başka cihazdan erişim: `./scripts/adresler.sh` (yerel ağ + Tailscale).
