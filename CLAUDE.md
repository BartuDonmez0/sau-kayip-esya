# SAÜ Kayıp Eşya — Claude çalışma notu

Sakarya Üniversitesi içi kayıp eşya uygulaması (hackathon, Ekim 2026). Kullanıcı "Kaybettim" ya da "Buldum" ilanı verir; sistem arka planda eşleştirip yüzde skor verir; eşya, sahibi olduğunu kanıtlayana teslim edilir.

Kullanıcıya Türkçe yaz. Arayüz metinleri Türkçe. Kod tanımlayıcıları İngilizce, yorumlar Türkçe ve az.

## Yapı
| Klasör | Ne |
|---|---|
| `backend/` | FastAPI + SQLAlchemy 2 + PostgreSQL/pgvector. Tek süreç, Docker'da. |
| `backend/app/routers/` | `auth.py` (kayıt/giriş/Swagger token), `items.py` (fotoğraf, ilan), `matches.py` (eşleşme, sohbet isteği/kabul/ret, mesaj, `/chats`, WebSocket `/ws`) |
| `backend/app/realtime.py` | Canlı kanal: kullanıcı başına WebSocket, thread'den güvenli `hub.publish` |
| `backend/app/matching.py` | Eşleştirme ve skor. Ağırlıklar, eşikler burada. |
| `backend/app/ai.py` | Tesseract OCR, baskın renk, DeepSeek (OCR metnini yapılandırır), fastembed embedding |
| `backend/app/text.py` | Türkçe normalizasyon, gizli tanımlayıcı çıkarımı (isim/tarih/numara) |
| `backend/app/webhooks.py` | İmzalı giden webhook olayları |
| `backend/app/seed.py` | Demo kullanıcı + ilanlar (`SEED_DEMO=true` ise boş DB'ye açılışta) |
| `mobile/` | Expo (SDK 58) + Expo Router + TypeScript. iOS, Android ve web (React Native Web). |
| `mobile/src/app/` | Ekranlar (dosya = route). `(tabs)/`: Anasayfa, İlanlarım, Sohbet. Ayrı sayfa: `kaybettim`, `buldum`, `ayarlar`, `chat/[id]` (WhatsApp tarzı sohbet), `match/[id]` (eşleşme bilgisi) |
| `mobile/src/app/admin/` + `admin-match/`, `admin-user/` | Yönetici paneli (yalnız `is_admin`): Panel, Eşleşmeler (skorlu), Kullanıcılar, sohbet dökümü |
| `mobile/src/lib/live.tsx` | Tek WebSocket, yeniden bağlanma, `useLive(fn)` aboneliği, üstte bildirim bandı |
| `mobile/src/components/ui.tsx` | Tasarım sistemi bileşenleri (Screen, Header, Card, ScoreRing, Sealed, Redacted, Step, Button...) |
| `mobile/src/lib/theme.tsx` | Renk paleti, açık/koyu tema (`useTheme`) |
| `mobile/src/lib/constants.ts` | Fontlar, boşluk ölçüleri, kategori/renk/konum listeleri |
| `mobile/src/lib/responsive.ts` | Kırılımlar (sm <360, md <600, lg), yazı ölçeği, içerik genişliği |
| `scripts/` | `kurulum.sh` / `kurulum.ps1` (tek komut kurulum), `adresler.sh` (erişim adresleri) |
| `mobile/Dockerfile` + `nginx.conf` | Web derlemesi; `/api/` → backend proxy |
| `docs/` | Mimari, API, eşleştirme, tasarım sistemi, yol haritası |

Ayrıntı: [docs/kurulum.md](docs/kurulum.md), [docs/mimari.md](docs/mimari.md), [docs/api.md](docs/api.md), [docs/eslestirme.md](docs/eslestirme.md), [docs/tasarim-sistemi.md](docs/tasarim-sistemi.md), [docs/yol-haritasi.md](docs/yol-haritasi.md).

## Komutlar
İlk kurulum (yeni bilgisayar): `./scripts/kurulum.sh` (Windows: `scripts\kurulum.ps1`). Ayrıntı: [docs/kurulum.md](docs/kurulum.md).
```sh
docker compose up -d --build --wait        # db + api + web
docker compose logs --tail 100 api
docker compose exec api python -m pytest -q tests
./scripts/adresler.sh                      # yerel ağ / Tailscale erişim adresleri

cd mobile && npm install
npx tsc --noEmit                           # tip kontrolü (her değişiklikten sonra)
npx expo start                             # Expo Go ile telefonda; web için w
npx expo install <paket>                   # paket ekleme: npm install değil, SDK uyumu için bu
```
Adresler: web `:18300`, API `:18380` (`/docs`, Swagger'da "Authorize" = e-posta + şifre), DB yalnız `127.0.0.1:15433`.
Demo hesapları (şifre `Demo12345`): `ayse.kaya@ogr.sakarya.edu.tr` (kaybeden), `bulan@ogr.sakarya.edu.tr` (bulan), `mehmet@ogr.sakarya.edu.tr`.
Test hesapları: `test01`, `test02`, `test03` (kimlik = şifre; `seed.py` `TEST_ITEMS`: 3 kanıtlı, 1 kanıtsız eşleşme, 3 eşleşmeyen ilan). Girişte `@` yoksa `@ogr.sakarya.edu.tr` eklenir.
Yönetici: `admin` / `admin` (`ADMIN_PASSWORD` ile değişir; açılışta yoksa oluşturulur, `users.is_admin`).

Backend kodu imaja kopyalanır: değişiklikten sonra `docker compose up -d --build api`. Web için `--build web`.

## Değişmez kurallar (hırsızlık önleme ve gizlilik)
- **Herkese açık ilan listesi yok.** Kimse "bulunanlar"a göz atamaz; kullanıcı yalnız kendi ilanlarını ve sistemin önerdiği eşleşmeleri görür. `/items` altına genel listeleme ucu ekleme.
- `secret_details` ve `identifiers` hiçbir yanıtta karşı tarafa ham dönmez. İstisna: bulan kişi, sahiplenme talebi gelmişse sahibin `secret_details`'ini görür (doğrulamak için).
- Fotoğraf yalnız ilan sahibine ve `approved`/`returned` eşleşmedeki karşı tarafa açılır (`GET /items/{id}/photo`). Yüklemede EXIF/GPS silinir (yeniden JPEG).
- Akış: skor ≥ `AUTO_MATCH_SCORE` (0.70) ise eşleşme doğrudan `chatting` olarak kurulur (anonim sohbet açılır, iki tarafa bildirim); altı `suggested` kalır ve yalnız yönetici görür. `chatting → approved` (iki taraflı onay: `owner_ok` ve `finder_ok` ikisi de true olunca) `→ returned`; `chatting → rejected` ("Benim değil"). Mesaj yalnız `chatting`/`approved`'da.
- **Kullanıcıya skor, yüzde, gerekçe gösterme** (API'de de yok: `MatchOut`, `ChatSummary`, `ItemOut`). Skor ve bileşenleri yalnız `/admin/*`.
- Yönetici ilan vermez, eşleşmeye taraf olmaz (`current_member` 403); yönetici uçları `current_admin`.
- İletişim bilgisi (ad, e-posta, telefon) ve fotoğraf yalnız `approved` sonrası. Mesajlarda onaya kadar gönderen adı yerine rol yazılır.
- Her durum değişikliği `notify()` ile hem canlı kanala hem webhook'a gider; yeni uç eklerken ikisini de unutma.
- Kişisel kanıt (isim/doğum tarihi/numara) olmadan skor en fazla %85; güçlü kanıtla en az %90. Gizli ayrıntı (`secret` bileşeni) güçlü örtüşürse sınır %95'e çıkar ama %90 tabanı vermez. Bu sınırları gevşetme: genel benzerlik sahiplik kanıtı değildir.
- Webhook gövdesine gizli bilgi, iletişim veya mesaj metni koyma.
- Ekranda Alert yerine `lib/notify.ts` kullan (web'de Alert görünmez).
- Renkler `useTheme()`'den gelir (koyu tema var); sabit renk yazma. Büyük harf için `caps()` (Türkçe i/ı).
- Her ekran `Screen` içinde; başlıklar `Heading` (ekrana göre ölçeklenir). Sabit piksel genişlik verme; boşluklar `space`, dokunma alanı en az `TOUCH`. Küçük telefonda (`useLayout().compact`) sıkıştır, geniş ekranda içerik zaten 520 px'te ortalanır.

## Dikkat
- **Embedding boyutu** `EMBED_DIM=384` (MiniLM). Model ya da boyut değişirse `items.embedding` sütunu uyuşmaz: tabloları yeniden kurmak gerekir; gerçek veri varsa önce sor.
- `create_all` var, migration aracı yok. Var olan tabloya sütun eklemek otomatik olmaz: `db.init_db` içindeki `ALTER TABLE ... IF NOT EXISTS` satırlarına ekle (ya da Alembic'e geç).
- Canlı kanal tek süreç içi bellekte; uvicorn'u birden çok worker'la çalıştırma (ya da Redis pub/sub ekle).
- `.env` repoda değil; içinde gizli değerler var, commit etme. `docker compose down -v` veritabanını siler; sormadan çalıştırma.
- DeepSeek görsel görmez; yalnız OCR metnini yapılandırır. Anahtar yoksa her şey yerel çalışır (`/health` → `"ai": "local"`).
- Expo API'leri sürümle değişir: `mobile/AGENTS.md`'deki gibi SDK 58 dokümanına bak, ezberden yazma.
- Yeni route eklenince `typedRoutes` tipleri `expo start` ile yenilenir; o zamana kadar `as Href` gerekebilir.

## Doğrulama
Bir değişikliği bitmiş saymadan önce: `npx tsc --noEmit`, `pytest`, `docker compose up -d --build`, sonra tarayıcıda `http://localhost:18300` (geniş ekranda telefon çerçevesinde açılır) üzerinden ilgili akışı dene.

## Git
- Dal: `main`. Commit mesajı kısa, Türkçe, tek satır.
- `.env`, `node_modules`, `.expo`, `backend/data/` commit edilmez (`.gitignore`).
