# SAÜ Kayıp Eşya — ajan çalışma notu (Codex / Claude / diğerleri)

Bu dosya projenin tek giriş noktası. Önce bunu baştan sona oku; ayrıntı gerekince `docs/` altındaki belgelere geç.
Mobil (Expo) koduna dokunmadan önce `mobile/AGENTS.md`'yi de oku.

## Proje
Sakarya Üniversitesi içi kayıp eşya uygulaması (hackathon, Ekim 2026). Repo: https://github.com/BartuDonmez0/sau-kayip-esya (private, dal `main`). Ekip: Bartu (BartuDonmez0), Yusuf (yusufguclu, yazma yetkili).

- Kullanıcı **Kaybettim** ya da **Buldum** ilanı verir (fotoğraf, kategori, renk, yer, tarih, **gizli bilgi**).
- Sistem arka planda kayıp ↔ bulunan ilanları puanlar. Skor ≥ %70 ise **kendisi eşleştirir** ve iki tarafa **anonim WhatsApp tarzı sohbet** açar.
- Kullanıcı **hiçbir yerde skor görmez**. Skorlar yalnız yönetici panelinde.
- Taraflar sohbette ayrıntıları karşılaştırır. **İkisi de "eşleşme doğru" diye onaylayınca** ad, e-posta, telefon ve fotoğraf açılır; sonra "teslim edildi" işaretlenir.
- Herkese açık ilan listesi yok (hırsızlık önleme).

Kullanıcıya Türkçe yaz. Arayüz metinleri Türkçe. Kod tanımlayıcıları İngilizce, yorumlar Türkçe ve az. Commit mesajı kısa, Türkçe, tek satır.

## Mimari
| Servis | Ne | Port |
|---|---|---|
| `db` | `pgvector/pgvector:pg16` (PostgreSQL + vektör) | `127.0.0.1:15433` (yalnız bu bilgisayar) |
| `api` | `backend/` FastAPI + SQLAlchemy 2, tek süreç (uvicorn) | `${BIND_IP:-0.0.0.0}:18380` (`/docs` Swagger) |
| `web` | `mobile/` Expo → React Native Web derlemesi + nginx; `/api/` → api proxy, `/api/ws` WebSocket | `${BIND_IP:-0.0.0.0}:18300` |

Telefon aynı Wi-Fi'da `http://<bilgisayar-ip>:18300` ile açar (geniş ekranda uygulama telefon çerçevesinde görünür). Yerel IP: `./scripts/adresler.sh` (yerel ağ + Tailscale).

### Backend (`backend/app/`)
| Dosya | Ne |
|---|---|
| `main.py` | Uygulama, lifespan: `hub.bind`, `init_db`, `SEED_DEMO` ise seed |
| `config.py` | Ayarlar (env): `AUTO_MATCH_SCORE=0.70`, `MATCH_MIN_SCORE=0.50`, `ADMIN_PASSWORD`, `DEEPSEEK_*`, `WEBHOOK_*`, `EMBED_DIM=384` |
| `db.py` | `init_db`: vector eklentisi, `create_all`, HNSW indeksi, **elle göçler** (`ALTER TABLE ... IF NOT EXISTS`), `ensure_admin` |
| `models.py` | `User(is_admin)`, `Upload`, `Item(secret_details, identifiers, embedding)`, `Match(score, breakdown, status, owner_ok, finder_ok)`, `Message(read_at)` |
| `security.py` | JWT, bcrypt, `current_user`, `current_member` (yönetici 403), `current_admin`, giriş deneme sınırı |
| `routers/auth.py` | `/auth/register|login|token|me`. Girişte `@` yoksa `@ogr.sakarya.edu.tr` eklenir (test01 → test01@ogr...) |
| `routers/items.py` | `/uploads` (EXIF silinir, OCR+renk+DeepSeek), `/items`, `/items/mine`, `/items/{id}/photo` |
| `routers/matches.py` | `/items/{id}/matches`, `/matches/{id}`, `approve` (çift onay), `reject`, `returned`, `messages`, `/chats`, WebSocket `/ws` |
| `routers/admin.py` | `/admin/stats|users|users/{id}/items|items|matches|matches/{id}|matches/{id}/messages` |
| `matching.py` | Aday bulma + skor + otomatik eşleşme (`run_matching`) |
| `text.py` | Türkçe normalizasyon, `extract_identifiers` (isim/tarih/numara), `secret_tokens` |
| `ai.py` | Tesseract OCR (tur+eng), baskın renk, DeepSeek (OCR metnini yapılandırır, görsel görmez), fastembed MiniLM |
| `realtime.py` | Kullanıcı başına WebSocket hub; thread'den güvenli `hub.publish` |
| `webhooks.py` | HMAC imzalı giden webhook (`X-Kayip-Signature`) |
| `seed.py` | Demo + test kullanıcıları ve ilanları |
| `tests/` | `test_matching.py`, `test_webhooks.py` (11 test) |

### Mobil (`mobile/src/`)
| Yer | Ne |
|---|---|
| `app/_layout.tsx` | Fontlar, telefon çerçevesi (web), `ThemeProvider > AuthProvider > LiveProvider`, `Stack.Protected` korumaları: üye ekranları `!is_admin`, yönetici ekranları `is_admin` |
| `app/(tabs)/` | Kullanıcı sekmeleri: `index` (Anasayfa: Kaybettim/Buldum kutuları + son eşleşmeler), `ilanlarim`, `sohbet` (sohbet listesi) |
| `app/kaybettim.tsx`, `buldum.tsx` | `components/ItemForm.tsx` (01 Fotoğraf → 02 Ne → 03 Nerede → 04 Gizli bilgi) |
| `app/chat/[id].tsx` | WhatsApp tarzı sohbet: karşılama kartı + adımlar, bulana sahibin gizli bilgisi, hazır cevaplar, gün ayracı, ✓/✓✓, alta sabit **çift onay** çubuğu |
| `app/match/[id].tsx` | Eşleşme bilgisi (skor yok), çift onay kartı, iletişim |
| `app/item/[id].tsx` | İlan detayı + eşleşmeleri |
| `app/ayarlar.tsx` | Profil, bildirim rozeti, koyu tema, gizlilik/yardım, çıkış |
| `app/admin/` | Yönetici sekmeleri: `index` (Panel), `eslesmeler` (filtreli, skorlu), `kullanicilar` |
| `app/admin-match/[id].tsx`, `admin-user/[id].tsx` | Skor bileşen çubukları, iki ilan + gizli bilgiler, sohbet dökümü; kullanıcının ilanları |
| `components/ui.tsx` | Tasarım sistemi: `Screen`, `Header`, `Heading`, `Eyebrow`, `SectionHead`, `Button`, `Field`, `Chips`, `Step`, `Card`, `ScoreRing` (yalnız admin), `Sealed`, `Redacted`, `Notice`, `Facts`, `Rows/Row/Toggle`, `caps()` |
| `components/TabBar.tsx` | Ortak alt sekme çubuğu (rozetli) |
| `components/ItemCard.tsx`, `AdminMatchCard.tsx`, `AdminItemCard.tsx` | Liste kartları |
| `lib/api.ts` | API istemcisi ve tipler (`api.*`, `api.admin.*`) |
| `lib/live.tsx` | Tek WebSocket, yeniden bağlanma, `useLive(fn)`, üst bildirim bandı |
| `lib/chats.ts` | `useChats()` sohbet listesi + okunmamış sayısı |
| `lib/useLoad.ts` | Odakta yükle + aralıklı tazele (yönetici ekranları) |
| `lib/theme.tsx` | Açık/koyu palet, `useTheme()`, `scoreColor` |
| `lib/constants.ts` | Fontlar (Hanken Grotesk, Fraunces yalnız Anasayfa kutuları), `space`, `TOUCH`, kategori/renk/yer listeleri, `STATUS_LABELS` |
| `lib/notify.ts` | `notify` / `confirmAction` (web'de Alert çalışmaz) |

Belgeler: `docs/kurulum.md` (kurulum, telefon erişimi, sorun giderme), `docs/mimari.md`, `docs/api.md` (tüm uçlar, WebSocket ve webhook olayları), `docs/eslestirme.md` (algoritma), `docs/tasarim-sistemi.md` (renk, yazı, bileşenler), `docs/yol-haritasi.md`.

## Eşleştirme algoritması (`backend/app/matching.py`)
1. **Aday**: karşı türde, açık, başka kullanıcıya ait, son 90 gün. pgvector kosinüsle en yakın 50 + gizli tanımlayıcısı (isim/tarih/numara) örtüşenler.
2. **Skor** (bileşen 0–1, ağırlıklı ortalama; bilgisi olmayan bileşen hesaba girmez):

| Bileşen | Ağırlık | Hesap |
|---|---|---|
| `semantic` | 0.25 | MiniLM kosinüsü, 0.35→0 … 0.85→1 |
| `identifiers` | 0.25 | İsim/kelime eşleşmesi +0.35 (benzerlik ≥0.85), tarih/numara +0.5 |
| `secret` | 0.20 | Gizli bilgideki kelimelerin karşı tarafın gizli bilgisi + açıklamasında geçme oranı (Türkçe ek toleranslı), 3 ayrıntı tam puan |
| `category` | 0.12 | Aynı 1, ilişkili 0.5 |
| `color` | 0.08 | Aynı 1, aynı aile 0.5 |
| `location` | 0.05 | Aynı yer / 150 m içinde 1 |
| `date` | 0.05 | Bulunma kaybolmadan önceyse 0 |

3. **Kanıt sınırları**: `identifiers` ≥ 0.85 → en az %90. Değilse `secret` ≥ 0.6 → en fazla %95. Hiç kanıt yoksa en fazla %85. Üst sınır %99.
4. **Sonuç**: ≥ 0.70 → `chatting` (otomatik eşleşme, sohbet açılır, `match.created`). 0.50–0.70 → `suggested` (aday, yalnız yönetici görür). < 0.50 kaydedilmez.

Eşleştirme yalnız yeni ilan eklenince çalışır. Ağırlık değişirse eski eşleşmeler kendiliğinden yeniden puanlanmaz (tek seferlik betikle `score_pair` çalıştırılır).

## Eşleşme durumu
`chatting` → (iki taraf da `POST /matches/{id}/approve`: `owner_ok` + `finder_ok`) → `approved` → (bulan kişi sahibin **teslim kodunu** girer: `POST /matches/{id}/returned {code}`) → `returned`.
Çift onayda 4 haneli `handover_code` üretilir, yalnız sahibe gösterilir; 5 hatalı denemede kilitlenir. Sahip "teslim aldım" işaretleyemez.
`chatting` → `reject` ("Benim değil") → `rejected`. Tek onayda durum `chatting` kalır, `match.confirmed` olayı gider.
`requested_by` / `claim_message` alanları eski istek/kabul akışından kalma, kullanılmıyor.

## Değişmez kurallar (hırsızlık önleme ve gizlilik)
- **Herkese açık ilan listesi yok.** `/items` altına genel listeleme ucu ekleme.
- **Kullanıcıya skor, yüzde, gerekçe gösterme**; kullanıcı API'sinde de yok (`MatchOut`, `ChatSummary`, `ItemOut`). Skor, bileşenler, gerekçeler yalnız `/admin/*`.
- `secret_details` ve `identifiers` karşı tarafa ham dönmez. Tek istisna: eşleşme kurulmuşsa (`chatting` ve sonrası) bulan kişi, doğrulamak için sahibin `secret_details`'ini görür.
- Ad, e-posta, telefon ve fotoğraf yalnız `approved`/`returned` sonrası. O zamana kadar mesajlarda gönderen adı yerine rol ("Eşya sahibi" / "Bulan kişi").
- Fotoğraf yüklemede EXIF/GPS silinir (yeniden JPEG). Fotoğrafı ilan sahibi, onaylı eşleşmedeki karşı taraf ve yönetici görür.
- Kanıt sınırlarını (%85 / %90 / %95) gevşetme: genel benzerlik sahiplik kanıtı değildir.
- Her durum değişikliği `notify()` ile hem canlı kanala (`hub.publish`) hem webhook'a gider; yeni uçta ikisini de unutma.
- Webhook gövdesine gizli bilgi, iletişim veya mesaj metni koyma.
- Yönetici ilan vermez, eşleşmeye taraf olmaz (`current_member` → 403). Yönetici uçları `current_admin`.
- Kayıt yalnız `ALLOWED_EMAIL_DOMAINS` (sakarya.edu.tr, ogr.sakarya.edu.tr).

## Arayüz kuralları
- Renkler `useTheme()`'den (`const { t } = useTheme()`), sabit renk yazma; koyu tema var. Büyük harf için `caps()` (Türkçe i/ı).
- Her ekran `Screen` içinde, başlık `Header`. Boşluk `space`, dokunma alanı en az `TOUCH` (48). Sabit piksel genişlik verme; içerik 520 px'te ortalanır, `useLayout().compact` küçük telefon.
- Uyarı için `lib/notify.ts` (`notify`, `confirmAction`); `Alert` web'de görünmez.
- Web'de yetkili görsel için `AuthImage` (RN Web `Image` başlık gönderemez).
- Yeni route eklenince typed routes için `npx expo start`'ı kısa süre çalıştır (tipler yenilenir) ya da geçici `as Href`.
- Paket eklerken `npx expo install <paket>` (SDK 58 uyumu).

## Komutlar
```sh
./scripts/kurulum.sh                       # ilk kurulum: .env'yi rastgele parolalarla üretir, başlatır, adresleri yazar
docker compose up -d --build --wait        # db + api + web
docker compose up -d --build api           # backend değişikliğinden sonra (kod imaja kopyalanır)
docker compose up -d --build web           # mobil/web değişikliğinden sonra
docker compose logs --tail 100 api
docker compose exec api python -m pytest -q tests
./scripts/adresler.sh                      # yerel ağ / Tailscale adresleri

cd mobile && npm install
npx tsc --noEmit                           # tip kontrolü (her değişiklikten sonra)
npx expo start                             # Expo Go ile telefonda; web için w
```

## Hesaplar (yalnız yerel/demo)
| Hesap | Giriş | Şifre | Not |
|---|---|---|---|
| Yönetici | `admin` | `admin` | `ADMIN_PASSWORD` ile değişir; açılışta yoksa oluşturulur. Girişte doğrudan yönetim paneli |
| Test | `test01`, `test02`, `test03` | kimlikle aynı | Kayıt kuralından kısa şifre, seed doğrudan DB'ye ekler |
| Demo | `ayse.kaya@ogr.sakarya.edu.tr`, `bulan@ogr.sakarya.edu.tr`, `mehmet@ogr.sakarya.edu.tr` | `Demo12345` | Ekranda gösterilmez |

Test olayları (`seed.py` `TEST_ITEMS`, boş DB'de `SEED_DEMO=true` ile otomatik):
| Olay | Kaybeden | Bulan | Skor |
|---|---|---|---|
| Lacivert sırt çantası (isim + numara) | test01 | test02 | %99 |
| Beyaz kulaklık (kanıt yok) | test01 | test02 | %85 |
| Öğrenci kartı (isim + doğum tarihi) | test02 | test03 | %99 |
| Gri termos (gizli ayrıntı: kedi çıkartması) | test03 | test01 | %99 |
| Siyah USB bellek (sohbette doğrulama senaryosu) | test02 | test01 | %92 |
| Mor şemsiye, gri sweatshirt, gümüş saat | — | — | eşleşme yok |

## Doğrulama
Bir işi bitmiş saymadan önce: `npx tsc --noEmit`, `pytest`, `docker compose up -d --build api web`, sonra tarayıcıda `http://localhost:18300` üzerinden akışı dene. İki kullanıcılı akış için iki ayrı tarayıcı/gizli pencere kullan (oturum localStorage'da, aynı tarayıcıda tek hesap). Denediğin veriyi (mesajlar, onaylar) bitince geri al.

## Dikkat
- `.env` repoda yok ve gizli değer içerir: okuma, commit etme, yeniden üretme (DB parolası kırılır). Örnek: `.env.example`.
- `docker compose down -v` veritabanını siler; sormadan çalıştırma.
- **Göç aracı yok**: yeni sütun → `db.init_db` içine `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` (ya da Alembic'e geç).
- **Embedding boyutu 384** (MiniLM). Model/boyut değişirse `items.embedding` uyuşmaz; tablo yeniden kurulmalı, gerçek veri varsa önce sor.
- Canlı kanal tek süreç içi bellekte: uvicorn'u birden çok worker'la çalıştırma (ya da Redis pub/sub ekle). Giriş deneme sınırı da bellek içi.
- DeepSeek anahtarı yoksa her şey yerel çalışır (`/health` → `"ai": "local"`). DeepSeek görsel görmez, yalnız OCR metnini yapılandırır.
- `admin`/`admin` ağa açık kurulumda zayıf: gerçek kullanımda `ADMIN_PASSWORD` değiştir.

## Git
- Dal `main`; ekip çalışması için `feat/<konu>` dalı açıp sonra main'e birleştir. Force push yok.
- Commit mesajı kısa, Türkçe, tek satır. Commit'e yapay zekâ imzası (Co-Authored-By vb.) ekleme.
- Bu bilgisayarda repo yerel kimliği: `BartuDonmez0 <148694781+BartuDonmez0@users.noreply.github.com>`. Global gh hesabı farklı (`bartudonmez`); push şöyle:
  ```sh
  GH_TOKEN=$(gh auth token --user BartuDonmez0) git -c "credential.helper=" -c "credential.helper=!gh auth git-credential" push origin main
  ```
- `.env`, `node_modules`, `.expo`, `backend/data/` commit edilmez.

## Geçmiş: neden böyle (karar özeti)
1. Expo + FastAPI + PostgreSQL/pgvector; web için React Native Web aynı DB'ye bağlı (jüriye bilgisayardan + telefondan aynı ağda gösterim).
2. Gemini yerine **DeepSeek** (ücretsiz/ucuz); OCR, renk, embedding yerel (internetsiz de çalışsın). Portlar çakışmasın diye 18300/18380/15433.
3. Swagger'da e-posta + şifreyle Authorize.
4. İlk tasarım "buluntu bürosu" (etiket, damga); sonra Yusuf'un `feat/tasarim-3a` dalındaki **3A tasarımı** (Hanken Grotesk, düz kartlar, koyu tema) birleştirildi.
5. Sohbet önce "istek → kabul/ret" ile açılıyordu; kullanıcı isteğiyle kaldırıldı: **sistem %70 üstünü kendisi eşleştirir**, sohbet anonim açılır.
6. **Skorlar kullanıcıdan gizlendi** (yanıltıcı bulundu); yalnız yönetici panelinde.
7. **Gizli bilgi skora ayrı bileşen** olarak girdi (`secret`, %20) ve formda öne çıkarıldı.
8. **Yönetici hesabı**: yalnız izler (eşleşmeler, skor bileşenleri, kullanıcılar, sohbet dökümleri); ilan veremez.
9. Teslim onayı önce yalnız bulandaydı; **iki taraflı onay** yapıldı.
10. Sohbet ekranı sadeleştirildi: karşılama kartı + adımlar, hazır cevaplar, alta sabit onay çubuğu.

## Sıradaki işler
1. Gerçek telefonda Expo Go denemesi (kamera, konum izni, fotoğraf yükleme, güvenli alanlar).
2. DeepSeek anahtarıyla gerçek fotoğraflarda öneri kalitesi; görsel benzerliği gerçek kampüs fotoğraflarıyla kalibre etmek.
3. Uygulama kapalıyken push için EAS projesi + geliştirme derlemesi (`eas init`, `eas build --profile development`). Kod hazır, Expo Go uzaktan push desteklemiyor.
4. Alembic göçleri.
5. E-posta doğrulama, kampüs haritasından yer seçimi, fotoğrafta kişisel bilgiyi bulanıklaştırma.
6. Webhook yeniden deneme; giriş sınırını ve canlı kanalı Redis'e taşıma (çok süreç için).

Denenmemiş: gerçek telefonda Expo Go, gerçek DeepSeek anahtarı, `scripts/kurulum.ps1` (Windows), Linux'ta IP algılama.

## 28 Ekim 2026 · Kullanıcı yolculuğu geliştirmesi
Yeni akış ve API ayrıntıları `docs/kullanici-yolculugu.md` dosyasında. Fotoğraf için yerel CLIP kategori önerisi, kalite uyarıları, gizli ayrıntıyı düzenleme, çift onay sonrası teslim planı ve içerik toplamayan yönetici ölçümleri eklendi. Görsel benzerlik yalnız deneysel yönetici ölçümüdür; eşleştirme skoruna katılmaz. Kullanıcının güncel talebi: yalnız sistemsel/otomatik test yap; görsel ve fiziksel testleri kullanıcı yapacak.

## 28 Ekim 2026 · Güven ve bakım özellikleri
- **Teslim kodu** (`handover_code`): çift onayda üretilir, sohbetin altında yalnız sahibe görünür. Bulan kişi buluşmada kodu girer (`FinderCodeEntry`), teslim kesinleşir. 5 hatalı denemede 429. Sahte "teslim ettim" işaretini önler.
- **Şikayet / engelle**: sohbet başlığındaki ⋮ → `ReportSheet` (sebep, not, "sohbeti de kapat"). `POST /matches/{id}/report`; engellenirse eşleşme `rejected`, ilanlar `open`'a döner. Yönetici **Şikayetler** sekmesinde sohbeti okur, çözüldü işaretler, hesabı **askıya alır** (`users.suspended`: giriş ve tüm uçlar 403).
- **Bildirimler**: web'de sekme arka plandayken tarayıcı bildirimi (Ayarlar → Bildirimler açılınca izin istenir). Derlenmiş iOS/Android'de Expo push token'ı `POST /auth/push-token` ile kaydedilir; sunucu `notifications.push()` ile gönderir. Push metninde mesaj içeriği, gizli bilgi, iletişim yok. Expo Go (SDK 53+) uzaktan push desteklemez: EAS geliştirme derlemesi gerekir.
- **İlan süresi**: ilan 30 gün açık (`LISTING_DAYS`). Süre dolunca sahibine bir kez "Hâlâ arıyor musun?" (canlı + push, ilan ekranında kart); 7 gün cevapsız kalırsa kapanır. `POST /items/{id}/extend` süreyi yeniler ve ilanı yeniden eşleştirir.
- **Bakım döngüsü** (`app/maintenance.py`, API içinde saatlik): süre hatırlatma/kapatma + günde bir açık kayıp ilanları yeniden eşleştirme.
- **Testler**: `tests/test_safety.py` (teslim kodu kilidi, şikayet + askı, süre dolumu, push gizliliği). Toplam 43 test.
- **Bağımlılık**: `npm audit` kalan 3 yüksek bulgu Expo CLI içindeki `zod@3` (yalnız derleme aracı, kullanıcıya giden kodda yok); düzeltme Expo'yu düşürdüğü için bekletiliyor.
- **Kilit dosyası**: `mobile/package-lock.json` Linux için de tam olmalı (Docker `npm ci`). Mac'te `npm install` sonrası `@emnapi/*` girdileri düşebilir; paket ekledikten sonra şu komutla Linux'ta yeniden üret:
  `docker run --rm -v "$PWD/package.json:/app/package.json" -v "$PWD/package-lock.json:/app/package-lock.json" -w /app node:22-alpine npm install --package-lock-only`
