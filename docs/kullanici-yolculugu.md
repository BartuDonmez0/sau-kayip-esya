# Güven veren kayıp eşya yolculuğu

## Uygulanan davranış

- Fotoğraf isteğe bağlıdır. Kayıp eşyanın fotoğrafı olmayan kullanıcı ilan verebilir.
- Fotoğraf, EXIF/GPS silinerek JPEG olarak kaydedilir. Tesseract tur+eng yazıyı okur; yerel renk analizi ve CLIP eşya kategorisini önerir. Marka yalnız OCR metninde varsa önerilir.
- Öneriler düzenlenebilir; kullanıcının değiştirdiği alanlar analiz tamamlanınca ezilmez. Belirsiz görsel sınıflandırma OCR/kural sonucuna döner.
- Karanlık, fazla aydınlık veya ayrıntısı az fotoğraf için öneri gösterilir; yükleme engellenmez.
- Kategoriye göre hazırlanmış hatırlatma soruları yalnız kullanıcının kendi kategori ve ayrıntılarını kullanır. Karşı tarafın gizli bilgisinden yanıt veya ipucu üretilmez.
- Açık ilanın sahibi gizli ayrıntıyı sonradan düzenleyebilir. İlan yeniden eşleştirmeye alınır; reddedilen sohbetler otomatik yeniden açılmaz.
- Takip ekranı kayıt, olası eşleşme, karşılıklı onay ve teslim durumunu gerçek API verisiyle anlatır. Eşleşme sahiplik garantisi olarak sunulmaz.
- Gizli ayrıntıyı bulan kişi eşleşme sırasında doğrulama amacıyla görebilir. İletişim bilgisi ve karşı tarafın fotoğrafı yalnız çift onaydan sonra açılır.
- Çift onaydan sonra yer ve saat önerilir; karşı taraf onaylar veya yeni saat önerir. Saat dilimi zorunludur. Onaylanmış veya süresi geçmiş plan için yeni öneri oluşturulabilir.
- Kampüs buluşma noktası bir öneridir; doğrulanmış teslim merkezi iddiası yoktur.
- Teslimden sonra teşekkür mesajı taslağı isteğe bağlıdır; kullanıcı göndermeden mesaj gönderilmez.

## Yerel AI

Mevcut fastembed 0.6 ile `Qdrant/clip-ViT-B-32-vision` ve `Qdrant/clip-ViT-B-32-text` kullanılır. Docker imajı modelleri derleme sırasında indirir. Fotoğraf bu özellik için dış API'ye gönderilmez. Önceden var olan DeepSeek metin desteği, yapılandırılmışsa OCR metni üzerinde çalışmaya devam eder.

Görsel benzerlik yalnız yönetici ayrıntısında ayrı bir deneysel ölçüm olarak gösterilir. Metin adaylarına ek olarak sınırlı sayıda görsel aday bulmaya yardım eder. Toplam skora, kanıt sınırlarına veya otomatik eşleşme eşiğine katılmaz. Öğrenilmiş model çalışmazsa renk/kenar karşılaştırmasına dönülür; yönetici hangi yöntemin çalıştığını görür. Gerçek kampüs fotoğraflarıyla yanlış eşleşme ve kaçırılan eşleşme oranları ölçülmeden ağırlık verilmemelidir.

## API

- `POST /uploads`: mevcut yanıta `quality_warnings: string[]` eklenir.
- `PATCH /items/{id}/details`: `{secret_details}`; yalnız açık ilanın sahibi.
- `POST /matches/{id}/delivery-plan`: `{meeting_place, proposed_at}`; yalnız çift onaylı eşleşmedeki taraflar.
- `POST /matches/{id}/delivery-plan/confirm`: `{}` ile onay; `{proposed_at}` ile yeni saat.
- `POST /journey-events`: `{session_id, kind, event, elapsed_seconds?}`; üye kimliği gerekir. Form metni, fotoğraf veya konum gönderilmez.
- `GET /admin/journey-metrics`: son 30 gündeki form başlangıçları, gönderimler, en az 30 dakikadır tamamlanmayanlar, ortanca süre, reddedilen ve teslimle sonuçlanan eşleşmeler.

Teslim bildirimlerinde yalnız olay ve eşleşme kimlikleri bulunur; yer/saat webhook'a konulmaz. Form ölçümü en iyi çabayla gönderilir, kullanıcı işlemini engellemez. Tamamlanmayan formlar kesin terk olarak, reddedilenler kesin yanlış eşleşme olarak yorumlanmamalıdır. Demo verileri eşleşme sayılarını etkiler.

## Doğrulama ve sonraki ölçüm

Otomatik kontroller: backend pytest, TypeScript, Expo lint ve Docker web/API derlemesi. API testleri geçici fotoğraf ve geri alınan veritabanı işlemleriyle çalışır. Gerçek telefon, kamera, konum ve görsel kullanım testleri proje sahibi tarafından yapılır.

Gerçek kullanıcı görüşmeleri ve gerçek fotoğraf kalibrasyonu yapılmış değildir. Birkaç öğrencinin son kayıp deneyiminden formdaki en yorucu adım belirlenmeli; önce/sonra süre ve teslim oranı karşılaştırılmalıdır. Uygulama kapalıyken push bildirimi mevcut değildir; ekran metinleri bunu vaat etmez.

## Bağımlılık kontrolü
`npm audit`, mevcut Expo / @expo/cli / zod zincirinde üç yüksek seviyeli bulgu bildiriyor. Önerilen otomatik çözüm Expo 58 projesini 54 sürümüne indirdiğinden uygulanmadı. Desteklenen Expo sürümündeki uyumlu düzeltme ayrıca değerlendirilmelidir.

## Görsel tercih
Sıcak açık zemin, WhatsApp tarzı yeşil sohbet başlığı ve yeşil/beyaz mesaj balonları korunur. Eşleşme açıklaması mesaj alanını kaplamayan kısa bilgi olarak gösterilir. Kullanıcı, soğuk mavi/gri dashboard görünümünü tercih etmiyor. Görsel ve fiziksel testleri kullanıcı yapar; ajan otomatik sistem kontrolleriyle doğrular.

## Güven ve bakım (28 Ekim 2026)
- **Teslim kodu**: Çift onaydan sonra sahibe 4 haneli kod gösterilir. Bulan kişi buluşmada bu kodu girince teslim tamamlanır; sahip tek başına "teslim aldım" diyemez. 5 hatalı denemede kilitlenir.
- **Şikayet / engelle**: Sohbet başlığındaki ⋮ ile karşı taraf yönetime bildirilir; istenirse sohbet de kapanır. Karşı taraf kimin şikayet ettiğini görmez. Yönetici şikayeti inceler, sohbeti okur, gerekirse hesabı askıya alır.
- **Bildirimler**: Web'de sekme arka plandayken tarayıcı bildirimi. Derlenmiş uygulamada Expo push (Expo Go'da uzaktan push yok). Bildirim metninde mesaj içeriği yer almaz.
- **İlan süresi**: 30 gün sonra "Hâlâ arıyor musun?" sorulur; uzatılırsa yeniden eşleştirilir, 7 gün cevap gelmezse ilan kapanır. Günde bir kez açık kayıp ilanları yeniden eşleştirilir.
