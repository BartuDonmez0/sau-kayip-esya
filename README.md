# SAÜ Kayıp Eşya

Sakarya Üniversitesi içi kayıp eşya uygulaması. React Native (Expo): iOS, Android ve web. Backend FastAPI + PostgreSQL (pgvector).

## Nasıl çalışır
- **Kaybettim / Buldum**: Herkese açık ilan listesi yok. İlan veren yalnız kendi ilanlarını ve sistemin önerdiği eşleşmeleri görür.
- **Fotoğraftan otomatik doldurma**: Bulan kişi fotoğraf çeker. Tesseract OCR (yerel) yazıları okur, renk Pillow ile bulunur, DeepSeek okunan yazıdan kategori/başlık/marka ve kişisel bilgileri yapılandırır. Kartlardaki isim, doğum tarihi, öğrenci no **gizli tutulur**, yalnız eşleştirmede kullanılır. Fotoğrafın EXIF/GPS verisi silinir.
- **Anlamsal benzerlik**: Açıklamalar çok dilli MiniLM modeliyle (yerel, fastembed) vektöre çevrilir, pgvector'da saklanır.
- **Eşleştirme** (`backend/app/matching.py`): pgvector ile en yakın adaylar + gizli tanımlayıcısı örtüşenler bulunur, sonra puanlanır:
  | Bileşen | Ağırlık |
  |---|---|
  | Anlamsal benzerlik (embedding) | 0.35 |
  | Kişisel bilgi (isim/tarih/no) | 0.30 |
  | Kategori | 0.15 |
  | Renk | 0.10 |
  | Konum | 0.05 |
  | Tarih (bulunma ≥ kaybolma) | 0.05 |

  İsim + doğum tarihi eşleşirse skor en az %90 olur. Kişisel kanıt yoksa en fazla %85: "siyah anahtar" benzerliği sahiplik kanıtı sayılmaz.
- **Hırsızlık önleme**: Kayıp sahibi eşleşmede bulunan eşyanın yalnız kategori, renk, yer ve tarihini görür. "Bu benim" derken kanıt mesajı yazar. Bulan kişi bu mesajı ve sahibin gizli bilgilerini elindeki eşyayla karşılaştırıp onaylar. Fotoğraf ve iletişim bilgisi ancak onaydan sonra açılır. Günlük ilan/sahiplenme sınırı ve giriş deneme sınırı var. Kayıt yalnız `@sakarya.edu.tr` / `@ogr.sakarya.edu.tr`.
- **DeepSeek anahtarı olmadan da çalışır**: OCR, renk, embedding yereldir; anahtar yoksa kategori anahtar kelimelerle tahmin edilir.

## Çalıştırma (Docker)
```sh
cp .env.example .env            # POSTGRES_PASSWORD, JWT_SECRET doldur; isteğe bağlı DEEPSEEK_API_KEY
docker compose up -d --build --wait
```
| Servis | Adres |
|---|---|
| Web uygulaması (React Native Web + nginx) | `http://<bilgisayar-ip>:18300` |
| API | `http://<bilgisayar-ip>:18380` (`/docs`) |
| PostgreSQL | yalnız `127.0.0.1:15433` |

Portlar `.env` içinde `WEB_PORT`, `API_PORT`, `DB_PORT` ile değiştirilebilir.

**Demo hesapları** boş veritabanında otomatik oluşur (`SEED_DEMO`), giriş ekranında tek tuşla girilir. Şifre `Demo12345`:
`ayse.kaya@ogr.sakarya.edu.tr` (kaybeden), `bulan@ogr.sakarya.edu.tr` (bulan), `mehmet@ogr.sakarya.edu.tr`.

Testler: `docker compose exec api python -m pytest -q tests`

## Telefonda (Expo Go)
```sh
cd mobile && npm install && npx expo start
```
QR'ı Expo Go ile okut. Uygulama API adresini Expo sunucusunun IP'sinden bulur (port 18380); farklıysa `EXPO_PUBLIC_API_URL=http://... npx expo start`.

## Jüri demosu (aynı Wi-Fi)
Bilgisayar sunucu olur: DB, API, eşleştirme burada çalışır. Telefon yalnız API'ye ya da web uygulamasına bağlanır; DB dışarı açık değildir.
1. Bilgisayar ve telefon aynı Wi-Fi'da. Telefondan `http://<bilgisayar-ip>:18380/health` açılıyorsa ağ hazır.
2. Kampüs/etkinlik Wi-Fi'ı cihazları birbirinden yalıtıyorsa: telefonun hotspot'unu aç, bilgisayarı ona bağla. İnternet yoksa DeepSeek dışında her şey çalışır.
3. Akış: "Bulan (Elif)" ile giriş → Buldum → fotoğraf. Diğer cihazda "Kaybeden (Ayşe)" → İlanlarım → %99 eşleşme → "Bu benim" → bulan onaylar → iletişim açılır.
