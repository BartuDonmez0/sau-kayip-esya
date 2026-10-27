# SAÜ Kayıp Eşya

Sakarya Üniversitesi içi kayıp eşya uygulaması. React Native (Expo): iOS, Android ve web. Backend FastAPI + PostgreSQL (pgvector).

## Nasıl çalışır
- **Kaybettim / Buldum**: Herkese açık ilan listesi yok. İlan veren yalnız kendi ilanlarını ve sistemin kurduğu eşleşmeleri görür.
- **Arkada otomatik eşleşme**: Skor %70 ve üstüyse sistem iki ilanı kendisi eşleştirir ve iki tarafa anonim sohbet açar. **Kullanıcı hiçbir yerde skor görmez**; skorlar yalnız yönetici panelinde.
- **Fotoğraftan otomatik doldurma**: Bulan kişi fotoğraf çeker. Tesseract OCR (yerel) yazıları okur, renk Pillow ile bulunur, DeepSeek okunan yazıdan kategori/başlık/marka ve kişisel bilgileri yapılandırır. Kartlardaki isim, doğum tarihi, öğrenci no **gizli tutulur**, yalnız eşleştirmede kullanılır. Fotoğrafın EXIF/GPS verisi silinir.
- **Anlamsal benzerlik**: Açıklamalar çok dilli MiniLM modeliyle (yerel, fastembed) vektöre çevrilir, pgvector'da saklanır.
- **Eşleştirme** (`backend/app/matching.py`): pgvector ile en yakın adaylar + gizli tanımlayıcısı örtüşenler bulunur, sonra puanlanır:
  | Bileşen | Ağırlık |
  |---|---|
  | Anlamsal benzerlik (embedding) | 0.25 |
  | Kişisel bilgi (isim/tarih/no) | 0.25 |
  | Gizli ayrıntı (yalnız sahibin/bulanın bildiği işaretler) | 0.20 |
  | Kategori | 0.12 |
  | Renk | 0.08 |
  | Konum | 0.05 |
  | Tarih (bulunma ≥ kaybolma) | 0.05 |

  İsim + doğum tarihi eşleşirse skor en az %90 olur. Gizli ayrıntılar güçlü örtüşürse en fazla %95. Hiçbir kanıt yoksa en fazla %85: "siyah anahtar" benzerliği sahiplik kanıtı sayılmaz. Ayrıntı: [docs/eslestirme.md](docs/eslestirme.md).
- **Hırsızlık önleme**: Kayıp sahibi eşleşmede bulunan eşyanın yalnız kategori, renk, yer ve tarihini görür. Bulan kişi sohbette sahibin gizli bilgisini görür, soru sorar ve elindeki eşyayla karşılaştırır. İki taraf da "eşleşme doğru" diye onaylamadan ad ve iletişim açılmaz. Fotoğraf ve iletişim bilgisi ancak onaydan sonra açılır. Günlük ilan/sahiplenme sınırı ve giriş deneme sınırı var. Kayıt yalnız `@sakarya.edu.tr` / `@ogr.sakarya.edu.tr`.
- **DeepSeek anahtarı olmadan da çalışır**: OCR, renk, embedding yereldir; anahtar yoksa kategori anahtar kelimelerle tahmin edilir.

## Mesajlaşma ve webhook
- Eşleşme kurulunca iki tarafa WhatsApp tarzı canlı sohbet açılır (WebSocket, okundu bilgisi, hazır cevaplar). Onaya kadar birbirlerini yalnız rolüyle ("Bulan kişi" / "Eşya sahibi") görürler; ad ve iletişim teslim onayından sonra açılır.
- Olaylar `WEBHOOK_URLS` adreslerine POST edilir: `match.created`, `match.confirmed`, `chat.rejected`, `match.approved`, `match.returned`, `message.created`.
- Gövde imzalıdır: `X-Kayip-Signature: sha256=HMAC(WEBHOOK_SECRET, gövde)`. Gövdede gizli bilgi, iletişim ve mesaj metni yoktur.
- Demo için ücretsiz alıcı: https://webhook.site adresinden bir URL alıp `.env` içine `WEBHOOK_URLS=...` yaz, `docker compose up -d`.

## Çalıştırma (Docker)
Tek komut (`.env`'yi rastgele parolalarla üretir, başlatır, telefon adreslerini yazar):
```sh
./scripts/kurulum.sh                                             # macOS / Linux
powershell -ExecutionPolicy Bypass -File scripts\kurulum.ps1     # Windows
```
Ayrıntı ve sorun giderme: [docs/kurulum.md](docs/kurulum.md). Yapay zekâ ajanlarıyla (Codex, Claude) geliştirme notları: [AGENTS.md](AGENTS.md).
| Servis | Adres |
|---|---|
| Web uygulaması (React Native Web + nginx) | `http://<bilgisayar-ip>:18300` |
| API | `http://<bilgisayar-ip>:18380` (`/docs`) |
| PostgreSQL | yalnız `127.0.0.1:15433` |

Portlar `.env` içinde `WEB_PORT`, `API_PORT`, `DB_PORT` ile değiştirilebilir.

### Başka bilgisayardan erişim
Uygulama ve API tüm ağ arayüzlerinde dinler (`BIND_IP=0.0.0.0`); DB yalnız bu bilgisayarda kalır. Erişim adresleri:
```sh
./scripts/adresler.sh
```
- Aynı Wi-Fi: `http://<yerel-ip>:18300`
- Farklı ağ: Tailscale'e aynı tailnet'te bağlı cihazlar `http://<tailscale-ip>:18300` ile girer.
- Yerel IP DHCP ile değişebilir; demo boyunca sabit kalsın diye modemde bu bilgisayara IP rezervasyonu yap.

**Demo hesapları** boş veritabanında otomatik oluşur (`SEED_DEMO`). Şifre `Demo12345`:
`ayse.kaya@ogr.sakarya.edu.tr` (kaybeden), `bulan@ogr.sakarya.edu.tr` (bulan), `mehmet@ogr.sakarya.edu.tr`.

**Test hesapları** `test01`, `test02`, `test03`: girişte e-posta yerine kimlik yazılır, şifre kimlikle aynı. Örnek olaylar (skor yalnız yönetici panelinde görünür):
| Olay | Kaybeden | Bulan | Skor | Sonuç |
|---|---|---|---|---|
| Lacivert sırt çantası (isim + numara) | test01 | test02 | %99 | sohbet açık |
| Beyaz kulaklık (kanıt yok) | test01 | test02 | %85 | sohbet açık |
| Öğrenci kartı (isim + doğum tarihi) | test02 | test03 | %99 | sohbet açık |
| Gri termos (gizli ayrıntı: kedi çıkartması) | test03 | test01 | %99 | sohbet açık |
| Siyah USB bellek (sohbette doğrulama senaryosu: turuncu bant, kapağı yok) | test02 | test01 | %92 | sohbet açık |
| Mor şemsiye, gri sweatshirt (kayıp), gümüş saat (bulunan) | test01 / test03 | test03 | — | eşleşme yok |

**Yönetici** `admin` / `admin` (`ADMIN_PASSWORD` ile değiştir): girişte doğrudan yönetim paneli açılır. Panel (sayılar, son sohbetler), Eşleşmeler (skor halkası, bileşenler, adaylar dahil, sohbet dökümü), Kullanıcılar (ilanları ve gizli bilgileri). Yönetici ilan veremez.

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
3. Akış: `bulan@...` ile giriş → Buldum → fotoğraf. Diğer cihazda `ayse.kaya@...` → İlanlarım → %99 eşleşme → "Bu benim" → bulan onaylar → iletişim açılır.
