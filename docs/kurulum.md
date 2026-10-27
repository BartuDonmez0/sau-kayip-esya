# Kendi bilgisayarında kurulum

Aynı mimari, aynı portlar: web `18300`, API `18380`, DB `15433` (yalnız yerel). Gereken tek şey **Docker Desktop** (macOS/Windows) ya da Docker Engine + Compose (Linux) ve **git**.

## 1. Repoyu al
```sh
git clone https://github.com/BartuDonmez0/sau-kayip-esya.git
cd sau-kayip-esya
```

## 2. Tek komutla kur ve başlat
macOS / Linux:
```sh
./scripts/kurulum.sh
```
Windows (PowerShell):
```powershell
powershell -ExecutionPolicy Bypass -File scripts\kurulum.ps1
```
Betik:
1. `.env` yoksa `.env.example`'dan üretir; DB parolası, JWT ve webhook anahtarlarını **rastgele** doldurur.
2. `docker compose up -d --build --wait` (ilk sefer 3-6 dk: Tesseract ve embedding modeli imaja iner).
3. Boş veritabanına demo kullanıcı ve ilanlarını ekler.
4. Telefondan açılacak adresleri yazar ve her birini dener.

Tekrar çalıştırmak güvenlidir; var olan `.env`'ye ve veriye dokunmaz.

## 3. Telefondan aç
- Bilgisayar ve telefon **aynı Wi-Fi**'da olsun.
- Betiğin yazdığı `Uygulama : http://<ip>:18300` adresini telefonun tarayıcısında aç. Uygulama telefon ekranına göre tam ekran açılır.
- Demo hesapları (şifre `Demo12345`): `ayse.kaya@ogr.sakarya.edu.tr` (kaybeden), `bulan@ogr.sakarya.edu.tr` (bulan).
- Test hesapları: `test01`, `test02`, `test03` (kimlik = şifre; `seed.py` `TEST_ITEMS`: 3 kanıtlı, 1 kanıtsız eşleşme, 3 eşleşmeyen ilan). Girişte `@` yoksa `@ogr.sakarya.edu.tr` eklenir.
- Yönetici: `admin` / `admin` (`ADMIN_PASSWORD`). Ağa açık kurulumda değiştir.

Açılmıyorsa:
| Belirti | Çözüm |
|---|---|
| Bilgisayarda açılıyor, telefonda açılmıyor | Ağ cihazları birbirinden yalıtıyor olabilir (kampüs/otel Wi-Fi). Telefonun hotspot'unu aç, bilgisayarı ona bağla, `./scripts/adresler.sh` ile yeni IP'yi al. |
| Windows'ta telefondan açılmıyor | Windows Güvenlik Duvarı: Docker Desktop için "Özel ağlar"a izin ver; Wi-Fi profili "Özel" olsun. |
| macOS'ta telefondan açılmıyor | Sistem Ayarları → Ağ → Güvenlik Duvarı açıksa Docker'a gelen bağlantılara izin ver. |
| `port is already allocated` | `.env` içine başka port yaz: `WEB_PORT=18400`, `API_PORT=18480`, `DB_PORT=15533`. |
| IP değişti | `./scripts/adresler.sh` yeniden çalıştır. Kalıcı çözüm: modemde IP rezervasyonu. |

## 4. Expo Go ile yerel uygulama olarak (isteğe bağlı)
Tarayıcı yerine gerçek uygulama gibi denemek için:
```sh
cd mobile
npm install
EXPO_PUBLIC_API_URL=http://<bilgisayar-ip>:18380 npx expo start
```
Telefona **Expo Go**'yu kur, terminaldeki QR'ı okut. Kamera ve konum izinleri burada gerçek çalışır.

## 5. Geliştirme döngüsü
```sh
docker compose up -d --build api      # backend değişince
docker compose up -d --build web      # mobil/web arayüzü değişince
docker compose logs --tail 100 api
docker compose exec api python -m pytest -q tests
cd mobile && npx tsc --noEmit
```
Arayüzde hızlı çalışmak için Docker'daki web yerine `cd mobile && npx expo start --web` (anında yenilenir; API yine Docker'dakidir).

## İsteğe bağlı ayarlar (`.env`)
| Değişken | Ne |
|---|---|
| `DEEPSEEK_API_KEY` | Fotoğraftaki yazıyı yapılandırma (kategori, başlık, isim/tarih). Boşsa yerel OCR + kurallar. |
| `ADMIN_PASSWORD` | Yönetici şifresi (varsayılan `admin`) |
| `AUTO_MATCH_SCORE` | Otomatik eşleşme eşiği (varsayılan `0.70`) |
| `WEBHOOK_URLS` | Olay bildirimi adresleri (ör. https://webhook.site'dan bir URL) |
| `ALLOWED_EMAIL_DOMAINS` | Kayıt olabilecek e-posta alanları; boşsa herkes |
| `BIND_IP` | `0.0.0.0` = tüm ağ arayüzleri; tek bir IP'ye kısıtlamak için onu yaz |
| `WEB_PORT`, `API_PORT`, `DB_PORT` | Portlar |

`.env`'yi değiştirdikten sonra: `docker compose up -d`.

**Dikkat:** `docker compose down -v` veritabanını ve yüklenen fotoğrafları siler.
