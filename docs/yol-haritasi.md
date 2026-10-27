# Yol haritası ve açık işler

## Durum (28 Ekim 2026)
Çalışan: kayıt/giriş (yalnız SAÜ e-postası), Kaybettim/Buldum formları, fotoğraftan OCR + renk + (anahtarla) DeepSeek, gizli tanımlayıcılar, pgvector eşleştirme ve skor, %70 üstünde otomatik eşleşme → anonim canlı sohbet (WebSocket, okundu bilgisi, WhatsApp tarzı ekran) → teslim onayı → teslim, gizli ayrıntı skoru, yönetici paneli, 3A tasarımı (açık/koyu tema), imzalı webhook'lar, Swagger Authorize, Docker'da web (telefon çerçevesi), demo verisi, 11 backend testi.

Denenmedi: gerçek telefonda Expo Go, DeepSeek anahtarıyla gerçek analiz, gerçek kart fotoğraflarıyla OCR doğruluğu.

## Öncelikli
1. **Gerçek telefonda deneme** (Expo Go): kamera, konum izni, fotoğraf yükleme, güvenli alanlar.
2. **DeepSeek anahtarı** ile birkaç gerçek fotoğrafta öneri kalitesi; gerekirse `ai.SYSTEM_PROMPT` ayarı.
3. **Push bildirimi**: uygulama kapalıyken yeni mesaj/istek için Expo Notifications. Açıkken canlı kanal + üst bildirim bandı var.
4. **Migration**: Alembic. Şu an `create_all`; sütun eklemek elle `ALTER TABLE` ister.

## Sonra
- Eski ilanları periyodik yeniden eşleştirme (yeni bulunan eşya eski kayıpla zaten eşleşiyor; tersi de. Ama ağırlık değişince eskiler yeniden puanlanmıyor).
- Fotoğrafta kişisel bilgiyi bulanıklaştırma (onaydan sonra bile kart numarası görünmesin).
- E-posta doğrulama (şu an alan adı kontrolü var, sahiplik doğrulaması yok).
- Kampüs haritasından yer seçimi; `LOCATIONS` listesi gerçek bina adlarıyla güncellenmeli.
- Yönetici/güvenlik birimi paneli: teslim edilmeyen eşyalar, kötüye kullanım raporları.
- Giriş hız sınırı bellek içi; çok süreçli/çok sunuculu kurulumda Redis'e taşınmalı.
- Webhook teslimatı için yeniden deneme ve teslim kaydı.
- EAS ile iOS/Android derlemesi (`npx eas-cli@latest build`).

## Bilinen kusurlar
- `fastembed` MiniLM için "mean pooling" uyarısı veriyor; davranış bilinçli, sürüm sabit (`0.6.0`).
- Web'de doğrudan alt sayfa adresiyle açınca (ör. `/match/1`) geri butonu çıkmaz; uygulama içinden gelince var.
