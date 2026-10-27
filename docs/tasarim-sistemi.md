# Tasarım sistemi

Kaynak: Claude Design'daki "Kayıp Eşya Tasarım" dosyası, **3a** seçeneği (2b düz kartlar + çalışan butonlar). Sade yön: ince çizgi, düz yüzey, gölge yok. Telefon için tasarlandı; web'de geniş ekranda telefon çerçevesinde açılır.

Kod: `mobile/src/lib/theme.tsx` (renkler, açık/koyu tema), `mobile/src/lib/constants.ts` (fontlar, ölçüler, listeler), `mobile/src/components/ui.tsx` (bileşenler), `mobile/src/components/icons.tsx` (SVG ikonlar).

## Yapı
- Alt sekmeler: **Anasayfa / İlanlarım / Sohbet**. Aktif sekmenin üstünde sarı çizgi; Sohbet'te okunmamış sayısı (sarı rozet).
- Sağ üstte ayarlar düğmesi → **Ayarlar** (profil, Bildirimler, Dil, Koyu tema, Gizlilik, Yardım, Çıkış). Geri okuyla dönülür.
- Anasayfada yan yana iki kutu: **Kaybettim** (kayıp rengi) ve **Buldum** (bulunan rengi). Tıklayınca form açılır (`/kaybettim`, `/buldum`), geri okuyla dönülür.
- Skoru **%70 ve üzeri** olan çifti sistem otomatik eşleştirir ve sohbeti açar (`auto_match_score`); altındakiler yalnız yöneticinin gördüğü aday olarak kalır. Kullanıcı skor görmez.
- Yönetici (`admin`) girişte doğrudan panele düşer: Panel / Eşleşmeler / Kullanıcılar. İlan verme ekranları yönetici için kapalı.

## Renk
Renkler sabit değil, temadan gelir: `const { t } = useTheme()`.

| Ad | Açık | Koyu | Kullanım |
|---|---|---|---|
| `bg` | `#F5F1E8` | `#0C1424` | Zemin |
| `card` | `#FFFDF8` | `#131D33` | Kart, giriş alanı |
| `ink` | `#15130F` | `#EEF0F4` | Metin |
| `soft` | `#57514A` | `#9AA6BD` | İkincil metin, etiket |
| `rule` | `#D3CAB6` | `#26324D` | 1 px çerçeve, ayraç |
| `lost` / `lostInk` | `#D8431A` / `#B8380F` | `#E8643A` / `#F08A66` | Kayıp tarafı (dolgu / yazı) |
| `found` / `foundInk` | `#167049` | `#2FA56F` / `#4CC38A` | Bulunan tarafı, onay, %90+ skor |
| `amber` | `#9A6A12` | `#E0A93B` | %70–89 skor |
| `accent` | `#12306B` lacivert | `#F4B400` sarı | Aktif sekme, seçili filtre, bağlantı, avatar |
| `yellow` | `#F4B400` | `#F4B400` | Yalnız sekme çizgisi ve okunmamış rozeti |
| `seal` | `#0E1A2F` | `#1B2A4A` | Gizli bilgi kutusu |
| `danger` | `#A61B1B` | `#FF8A8A` | Kapatma, ret, çıkış |

Kural: kayıp ilanı = `lost`, bulunan = `found`. Formda tüm seçili çipler ve butonlar formun rengini alır.

## Yazı
- Tek aile: **Hanken Grotesk** 400 / 500 / 600 / 700 (`fonts.body`, `medium`, `semi`, `bold`).
- Başlık: 600, `letterSpacing -0.3`. Ekran başlığı 26, bölüm başlığı 20, kart başlığı 18.
- **Fraunces** 700 yalnız Anasayfadaki Kaybettim / Buldum kutularında (`fonts.ticket`).
- Küçük etiket (`Eyebrow`): 600, 11 px, 1.4 aralık, büyük harf.
- Büyük harfi `caps()` ile yap, `textTransform: 'uppercase'` kullanma: CSS ve `toUpperCase` Türkçe i/ı'yı yanlış çevirir (TERCIHLER yerine TERCİHLER).
- Özel fontta `fontWeight` kullanma; ağırlığı aile adıyla seç.

## Ölçü
- Boşluk: `space` = 4 / 8 / 12 / 16 / 20 / 28. Ekran yan boşluğu 20, kartlar arası 12, form bölümleri arası 22.
- Dokunma alanı en az `TOUCH = 48`.
- Köşe: kart, buton, giriş alanı 12; çip 20; Kaybettim/Buldum kutusu 22; ayarlar düğmesi yuvarlak.
- Gölge yok; ayrım 1 px `rule` çerçeveyle.

## Bileşenler
| Bileşen | Ne zaman |
|---|---|
| `Screen` | Her ekranın kabı. `header` sabit kalır, içerik kayar |
| `Header` | Ekran başlığı: üst etiket, başlık, `back` (geri oku), `gear` (ayarlar) |
| `SectionHead` | "Son eşleşmeler · Tümü" gibi bölüm başlığı |
| `Eyebrow` | Alan etiketi, ilan numarası, durum |
| `Button` | `solid` ya da `ghost` (renkli çerçeve); `big` gönder butonları için |
| `Field` | Çerçeveli metin girişi |
| `Chips` | Tek seçim (kategori, renk, yer, tarih, filtre) |
| `Step` | Formda numaralı bölüm (01 Fotoğraf ...) |
| `Card` | İlan, eşleşme, sohbet satırı |
| `ScoreRing` | Eşleşme yüzdesi, ince halka (52 px liste, 84 px detay) |
| `Sealed` | Koyu gizli bölüm (gizli bilgi, kanıt mesajı); metin için `sealText`, giriş için `sealInput` |
| `Redacted` | Sansür bandı: bilginin var olduğunu gösterir, içeriğini değil |
| `Facts` | Künye (TÜR / RENK / YER / TARİH) |
| `Notice` | Sol çizgili kısa bildirim |
| `Rows` / `Row` / `Toggle` | Ayarlar listesi |
| `ScanLine` | Fotoğraf analiz edilirken tarama animasyonu |
| `ItemCard` | Listelerde bir ilan (skor yok) |
| `TabBar` | Alt sekmeler (kullanıcı ve yönetici aynı bileşen) |
| `AdminMatchCard` / `AdminItemCard` | Yönetici listeleri; `ScoreRing` yalnız burada |
| `AuthImage` | Yetkili fotoğraf (web'de token'la indirip blob olarak gösterir) |

### Sohbet ekranı (`app/chat/[id].tsx`)
WhatsApp düzeni, temaya bağlı (koyu temada da çalışır): `card` üst çubuk (geri, baş harf avatarı + çevrimiçi noktası, "i" ile eşleşme bilgisi), `bg` zemin, kendi balonun `foundSoft`, karşı taraf `card`; ardışık mesajlarda kuyruk tek, gün ayracı (Bugün/Dün), saat, ✓ gönderildi / mavi ✓✓ okundu. Başta "Sistem sizi eşleştirdi" kartı; bulan kişi sahibin gizli bilgisini koyu kutuda görür. Henüz mesaj yoksa role göre hazır cevap çipleri. Teslim onayı ve "Benim değil" konuşmanın içinde kart. Altta yuvarlak yazma kutusu + yuvarlak gönder; web'de Enter gönderir. Başka ekrandayken gelen mesaj/olay üstte bildirim bandı (`lib/live.tsx`).

**Skor kullanıcıya hiçbir yerde gösterilmez** (liste, kart, sohbet). Eşleştirmeyi sistem arkada yapar; skor ve bileşenleri yalnız yönetici panelinde.

## Metin
- Kısa. Açıklama paragrafı yerine net başlık ve alan adı.
- Sade adlar: "Kayıp", "Bulunan", "Gizli bilgi", "Eşleşme". Teknik terim yok.
- Yüzde yalnız eşleşme skorunda.
