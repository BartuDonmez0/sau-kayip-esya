# SAÜ Kayıp Eşya

Sakarya Üniversitesi içi kayıp eşya uygulaması. iOS + Android (Expo / React Native), FastAPI + PostgreSQL (pgvector).

## Nasıl çalışır
- **Kaybettim / Buldum**: Herkese açık ilan listesi yok. İlan veren yalnız kendi ilanlarını ve sistemin önerdiği eşleşmeleri görür.
- **Fotoğraftan otomatik doldurma**: Bulan kişi fotoğraf çeker; Gemini kategori, renk, marka ve açıklamayı doldurur. Kartlarda yazan isim, doğum tarihi, öğrenci no gibi bilgiler okunur ama **gizli tutulur**, yalnız eşleştirmede kullanılır. Fotoğrafın EXIF/GPS verisi silinir.
- **Eşleştirme** (`backend/app/matching.py`): pgvector ile anlamsal olarak en yakın adaylar + gizli tanımlayıcısı örtüşenler bulunur, sonra puanlanır:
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
- **AI anahtarsız da çalışır**: `GEMINI_API_KEY` boşsa renk Pillow ile bulunur, embedding yerel trigram hash ile yapılır.

## Çalıştırma
```sh
cp .env.example .env            # POSTGRES_PASSWORD, JWT_SECRET doldur; isteğe bağlı GEMINI_API_KEY
docker compose up -d --build --wait
docker compose exec api python -m app.seed     # demo kullanıcı + ilanlar (şifre: Demo12345)
docker compose exec api python -m pytest -q tests

cd mobile && npm install && npx expo start      # telefonda Expo Go ile QR'ı okut
```
API: `http://<bilgisayar-ip>:8080`, dokümantasyon `/docs`. Uygulama API adresini Expo sunucusunun IP'sinden kendisi bulur; farklıysa `EXPO_PUBLIC_API_URL=http://... npx expo start`.

## Jüri demosu (aynı Wi-Fi)
Bilgisayar sunucu olur: DB, API, AI eşleştirme burada çalışır. Telefon yalnız API'ye (8080) bağlanır; DB dışarı açık değildir (`127.0.0.1:5433`).
1. Bilgisayar ve telefon aynı Wi-Fi'da. macOS güvenlik duvarı Docker/Node'a gelen bağlantıya izin vermeli.
2. Telefondan `http://<bilgisayar-ip>:8080/health` açılıyorsa ağ hazır.
3. Kampüs/etkinlik Wi-Fi'ı cihazları birbirinden yalıtıyorsa (açılmıyorsa): telefonun hotspot'unu aç, bilgisayarı ona bağla. İnternet yoksa da Gemini yerine yerel yedek çalışır.
4. Demo akışı: `bulan@...` ile giriş → Buldum → fotoğraf. Diğer telefonda/oturumda `ayse.kaya@...` → İlanlarım → %99 eşleşme → "Bu benim" → bulan onaylar → iletişim açılır.
