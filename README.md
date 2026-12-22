<div align="center">

<img src="docs/gorseller/logo.svg" width="104" alt="SAÜ Kayıp Eşya logosu" />

# SAÜ Kayıp Eşya

**Sakarya Üniversitesi için yapay zekâ destekli, hırsızlığa dayanıklı kayıp eşya uygulaması.**
Fotoğrafı çek, sistem okusun, sahibini kendisi bulsun. Skor yok, herkese açık ilan yok, kimlik onaydan önce açılmaz.

[![Expo](https://img.shields.io/badge/Expo-58-000020?logo=expo&logoColor=white)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React_Native-0.88-61DAFB?logo=react&logoColor=black)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16_+_pgvector-4169E1?logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](compose.yaml)
[![Platform](https://img.shields.io/badge/platform-iOS%20%7C%20Android%20%7C%20Web-lightgrey)](#-telefonda-expo-go)

[Nasıl çalışır](#-nasıl-çalışır) · [Eşleştirme](#-eşleştirme-motoru) · [Mimari](#-mimari) · [Kurulum](#-hızlı-başlangıç-docker) · [Demo](#-demo-hesapları) · [Belgeler](#-belgeler)

</div>

<table>
  <tr>
    <td align="center"><img src="docs/gorseller/giris.png" width="200" alt="Giriş ekranı" /><br/><sub><b>Giriş</b></sub></td>
    <td align="center"><img src="docs/gorseller/anasayfa.png" width="200" alt="Ana sayfa" /><br/><sub><b>Ana sayfa</b></sub></td>
    <td align="center"><img src="docs/gorseller/sohbetler.png" width="200" alt="Anonim sohbet listesi" /><br/><sub><b>Anonim sohbetler</b></sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/gorseller/sohbet.png" width="200" alt="Sohbet ve teslim kodu" /><br/><sub><b>Sohbet ve teslim kodu</b></sub></td>
    <td align="center"><img src="docs/gorseller/yonetim-paneli.png" width="200" alt="Yönetim paneli" /><br/><sub><b>Yönetim paneli</b></sub></td>
    <td align="center"><img src="docs/gorseller/eslesme-ayrintisi.png" width="200" alt="Eşleşme skoru ve bileşenleri" /><br/><sub><b>Eşleşme skoru (yalnız yönetici)</b></sub></td>
  </tr>
</table>

<sub>Ekranlar demo verisiyle web önizlemesinden alındı. Kişiler ve e-postalar örnektir.</sub>

---

## ✨ Öne çıkanlar

| | |
|---|---|
| 📸 **Fotoğraftan otomatik doldurma** | Tesseract OCR (yerel) yazıları okur, renk Pillow ile bulunur. DeepSeek okunan yazıdan kategori, başlık, marka ve kişisel bilgileri çıkarır. EXIF/GPS silinir. |
| 🧠 **Anlamsal eşleştirme** | Açıklamalar çok dilli MiniLM (fastembed, yerel) ile 384 boyutlu vektöre çevrilir ve pgvector'da HNSW indeksiyle aranır. |
| 🤝 **Kendiliğinden eşleşme** | Skor %70 ve üstündeyse sistem iki ilanı eşleştirir ve iki tarafa anonim sohbet açar. Kullanıcı hiçbir yerde skor görmez. |
| 🛡️ **Hırsızlığa karşı tasarım** | Herkese açık ilan listesi yok. Kartlardaki isim, doğum tarihi, öğrenci no gizli kalır ve yalnız eşleştirmede kullanılır. Ad, fotoğraf ve iletişim iki taraf onaylayınca açılır. |
| 💬 **WhatsApp tarzı canlı sohbet** | WebSocket, okundu bilgisi, hazır cevaplar. Taraflar onaya kadar birbirini yalnız rolüyle görür: "Bulan kişi" / "Eşya sahibi". |
| 🔑 **Teslim kodu** | Onaydan sonra sahibe 4 haneli bir kod verilir. Sahip buluşmada kodu söyler, bulan kişi girer. Deneme sayısı sınırlıdır. |
| 🚩 **Şikayet ve engelleme** | Kötüye kullanan hesaplar şikayet edilir, engellenir, yönetici tarafından askıya alınır. |
| 🔔 **Bildirimler** | Expo push ve web bildirimi. İlanların süresi dolar, eşleştirme her gece yeniden çalışır. |
| 🪝 **İmzalı webhook'lar** | Olaylar HMAC-SHA256 imzasıyla dış sistemlere iletilir. |
| 🔌 **İnternetsiz çalışır** | OCR, renk ve embedding yereldir. DeepSeek anahtarı yoksa kategori anahtar kelimelerle tahmin edilir. |

## 🔄 Nasıl çalışır

```mermaid
sequenceDiagram
    autonumber
    actor B as Bulan kişi
    participant S as Sistem
    actor K as Eşya sahibi
    K->>S: "Kaybettim" ilanı (+ gizli ayrıntı)
    B->>S: "Buldum" + fotoğraf
    S->>S: OCR + renk + DeepSeek → form önerisi
    S->>S: Embedding + pgvector adayları → skor
    alt skor ≥ %70
        S-->>B: Anonim sohbet açıldı
        S-->>K: Anonim sohbet açıldı
        B->>K: Soru sor, eşyayla karşılaştır
        K->>B: Gizli ayrıntıyla kanıtla
        B->>S: Onayla
        K->>S: Onayla
        S-->>B: Ad + iletişim açılır
        S-->>K: Ad + iletişim + fotoğraf açılır
        K->>B: Buluşmada 4 haneli teslim kodunu söyler
        B->>S: Kodu girer → teslim edildi
    else skor < %70
        S->>S: Aday olarak sakla, gece yeniden dene
    end
```

- **Kaybettim / Buldum:** İlan veren yalnız kendi ilanlarını ve sistemin kurduğu eşleşmeleri görür.
- **Kayıp sahibi**, eşleşmede bulunan eşyanın yalnız kategori, renk, yer ve tarihini görür.
- **Bulan kişi** sohbette sahibin gizli bilgisini görür, soru sorar ve elindeki eşyayla karşılaştırır.
- **Sınırlar:** Günlük ilan ve sahiplenme sınırı, giriş deneme sınırı var. Kayıt yalnız `@sakarya.edu.tr` / `@ogr.sakarya.edu.tr` adresleriyle yapılır.

## 🎯 Eşleştirme motoru

[`backend/app/matching.py`](backend/app/matching.py), pgvector ile en yakın adayları ve gizli tanımlayıcısı örtüşen ilanları bulur, sonra puanlar:

| Bileşen | Ağırlık |
|---|---:|
| Anlamsal benzerlik (embedding) | 0.25 |
| Kişisel bilgi (isim / tarih / no) | 0.25 |
| Gizli ayrıntı (yalnız sahibin ve bulanın bildiği işaretler) | 0.20 |
| Kategori | 0.12 |
| Renk | 0.08 |
| Konum | 0.05 |
| Tarih (bulunma ≥ kaybolma) | 0.05 |

- İsim ve doğum tarihi eşleşirse skor **en az %90** olur.
- Gizli ayrıntılar güçlü örtüşürse skor **en fazla %95** olur.
- Hiçbir kanıt yoksa skor **en fazla %85** olur, çünkü "siyah anahtar" benzerliği sahiplik kanıtı sayılmaz.

Ayrıntı: [docs/eslestirme.md](docs/eslestirme.md).

## 🏗️ Mimari

```mermaid
flowchart LR
    subgraph İstemci
        M["📱 Expo uygulaması<br/>iOS · Android"]
        W["🌐 Tarayıcı"]
    end
    subgraph Sunucu["Docker Compose"]
        N["web<br/>nginx + React Native Web<br/>:18300"]
        A["api<br/>FastAPI<br/>:18380"]
        D[("db<br/>PostgreSQL 16 + pgvector<br/>127.0.0.1:15433")]
    end
    subgraph "api süreci içinde"
        O["Tesseract OCR<br/>tur + eng"]
        E["fastembed MiniLM<br/>384 boyut"]
        H["Webhook gönderici"]
    end
    X["DeepSeek<br/>(isteğe bağlı)"]
    M -- "REST + WebSocket" --> A
    W --> N -- "/api proxy" --> A
    A --> D
    A --- O
    A --- E
    A --- H
    A -. HTTPS .-> X
```

| Katman | Teknoloji |
|---|---|
| Mobil + web | Expo 58, React Native 0.88, Expo Router, TypeScript, React Native Web |
| API | FastAPI, SQLAlchemy 2, Pydantic Settings, PyJWT, bcrypt, WebSocket |
| Veri | PostgreSQL 16, pgvector (HNSW), JSONB tanımlayıcılar |
| Yapay zekâ | Tesseract OCR, fastembed (çok dilli MiniLM), Pillow, DeepSeek (isteğe bağlı) |
| Altyapı | Docker Compose, nginx, Tailscale (uzaktan demo) |

Veri modeli ve istek akışları: [docs/mimari.md](docs/mimari.md).

## 🚀 Hızlı başlangıç (Docker)

Tek komut. `.env` dosyasını rastgele parolalarla üretir, servisleri başlatır ve telefon adreslerini yazar:

```sh
./scripts/kurulum.sh                                             # macOS / Linux
powershell -ExecutionPolicy Bypass -File scripts\kurulum.ps1     # Windows
```

| Servis | Adres |
|---|---|
| Web uygulaması (React Native Web + nginx) | `http://<bilgisayar-ip>:18300` |
| API ve Swagger | `http://<bilgisayar-ip>:18380/docs` |
| PostgreSQL | yalnız `127.0.0.1:15433` |

Portlar `.env` içinde `WEB_PORT`, `API_PORT`, `DB_PORT` ile değişir. Ayrıntı ve sorun giderme: [docs/kurulum.md](docs/kurulum.md).

<details>
<summary><b>Başka bilgisayardan erişim</b></summary>

Uygulama ve API tüm ağ arayüzlerinde dinler (`BIND_IP=0.0.0.0`). DB yalnız bu bilgisayarda kalır. Erişim adresleri:

```sh
./scripts/adresler.sh
```

- **Aynı Wi-Fi:** `http://<yerel-ip>:18300`
- **Farklı ağ:** Tailscale'e aynı tailnet'te bağlı cihazlar `http://<tailscale-ip>:18300` ile girer.
- Yerel IP DHCP ile değişebilir. Demo boyunca sabit kalması için modemde bu bilgisayara IP rezervasyonu yap.
</details>

### 📱 Telefonda (Expo Go)

```sh
cd mobile && npm install && npx expo start
```

QR kodunu Expo Go ile okut. Uygulama API adresini Expo sunucusunun IP'sinden bulur (port 18380). Adres farklıysa `EXPO_PUBLIC_API_URL=http://... npx expo start` kullan.

### 🧪 Testler

```sh
docker compose exec api python -m pytest -q tests
```

Eşleştirme, fotoğraf analizi, görsel adaylar, güvenlik, kullanıcı yolculuğu ve webhook testleri [`backend/tests`](backend/tests) altında.

## 👥 Demo hesapları

Boş veritabanında otomatik oluşurlar (`SEED_DEMO`). Yalnız yerel demo içindir.

| Hesap | Rol | Şifre |
|---|---|---|
| `ayse.kaya@ogr.sakarya.edu.tr` | Kaybeden | `Demo12345` |
| `bulan@ogr.sakarya.edu.tr` | Bulan | `Demo12345` |
| `mehmet@ogr.sakarya.edu.tr` | Öğrenci | `Demo12345` |
| `test01`, `test02`, `test03` | Test (girişte e-posta yerine kimlik) | kimlikle aynı |
| `admin` | Yönetici | `admin` (`ADMIN_PASSWORD` ile değiştir) |

<details>
<summary><b>Örnek olaylar</b> (skor yalnız yönetici panelinde görünür)</summary>

| Olay | Kaybeden | Bulan | Skor | Sonuç |
|---|---|---|---|---|
| Lacivert sırt çantası (isim + numara) | test01 | test02 | %99 | sohbet açık |
| Beyaz kulaklık (kanıt yok) | test01 | test02 | %85 | sohbet açık |
| Öğrenci kartı (isim + doğum tarihi) | test02 | test03 | %99 | sohbet açık |
| Gri termos (gizli ayrıntı: kedi çıkartması) | test03 | test01 | %99 | sohbet açık |
| Siyah USB bellek (sohbette doğrulama: turuncu bant, kapağı yok) | test02 | test01 | %92 | sohbet açık |
| Mor şemsiye, gri sweatshirt (kayıp), gümüş saat (bulunan) | test01 / test03 | test03 | — | eşleşme yok |
</details>

**Yönetici paneli:** Girişte doğrudan açılır. Şunları gösterir:
- **Panel:** sayılar ve son sohbetler.
- **Eşleşmeler:** skor halkası, bileşenler, adaylar ve sohbet dökümü.
- **Kullanıcılar:** ilanları ve gizli bilgileri.

Yönetici ilan veremez, yalnız izler.

<details>
<summary><b>🎤 Jüri demosu (aynı Wi-Fi)</b></summary>

Bilgisayar sunucu olur: DB, API ve eşleştirme orada çalışır. Telefon yalnız API'ye ya da web uygulamasına bağlanır, DB dışarı açık değildir.

1. Bilgisayar ve telefon aynı Wi-Fi'a bağlanır. Telefondan `http://<bilgisayar-ip>:18380/health` açılıyorsa ağ hazırdır.
2. Kampüs ya da etkinlik Wi-Fi'ı cihazları birbirinden yalıtıyorsa telefonun hotspot'unu aç ve bilgisayarı ona bağla. İnternet yoksa DeepSeek dışında her şey çalışır.
3. Akış:
   1. `bulan@...` ile giriş yap → **Buldum** → fotoğraf çek.
   2. Diğer cihazda `ayse.kaya@...` ile giriş yap → **İlanlarım** → %99 eşleşme → **Bu benim**.
   3. Bulan kişi onaylar → iletişim açılır.
</details>

## 🪝 Webhook'lar

Olaylar `WEBHOOK_URLS` adreslerine POST edilir:

`match.created` · `match.confirmed` · `chat.rejected` · `match.approved` · `match.returned` · `message.created`

Gövde imzalıdır: `X-Kayip-Signature: sha256=HMAC(WEBHOOK_SECRET, gövde)`. Gövdede gizli bilgi, iletişim ve mesaj metni yoktur. Ücretsiz bir test alıcısı için [webhook.site](https://webhook.site) adresinden URL alıp `.env` içine `WEBHOOK_URLS=...` yaz, sonra `docker compose up -d` çalıştır.

## 🔐 Güvenlik notları

- **Gizli değerler:** `.env` repoya girmez. `kurulum.sh` / `kurulum.ps1`, `POSTGRES_PASSWORD`, `JWT_SECRET` ve `WEBHOOK_SECRET` için rastgele değer üretir. Koddaki varsayılanlar (`dev-secret`, `admin`) yalnız yerel geliştirme içindir.
- **Kimlik doğrulama:** JWT (HS256, 7 gün). Mobilde SecureStore, web'de localStorage kullanılır.
- **Fotoğraflar:** Yeniden kodlanır, böylece EXIF/GPS silinir.
- **Paylaşılan veri:** İletişim bilgisi ve fotoğraf yalnız çift onaydan sonra paylaşılır.

## 📚 Belgeler

| Belge | İçerik |
|---|---|
| [docs/kurulum.md](docs/kurulum.md) | Kurulum ve sorun giderme |
| [docs/mimari.md](docs/mimari.md) | Servisler, veri modeli, istek akışları |
| [docs/eslestirme.md](docs/eslestirme.md) | Skorlama ayrıntıları |
| [docs/api.md](docs/api.md) | API uç noktaları |
| [docs/kullanici-yolculugu.md](docs/kullanici-yolculugu.md) | Uçtan uca kullanıcı yolculuğu |
| [docs/tasarim-sistemi.md](docs/tasarim-sistemi.md) | Renkler, tipografi, bileşenler |
| [docs/yol-haritasi.md](docs/yol-haritasi.md) | Açık işler ve bilinen kusurlar |
| [AGENTS.md](AGENTS.md) | Yapay zekâ ajanlarıyla (Codex, Claude) geliştirme notları |

---

<div align="center">
Sakarya Üniversitesi öğrencileri için geliştirildi · <a href="https://github.com/BartuDonmez0">@BartuDonmez0</a>
</div>
