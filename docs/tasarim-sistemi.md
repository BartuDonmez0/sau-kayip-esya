# Tasarım sistemi

Fikir: kampüsteki **kayıp eşya bürosu**. Kâğıt zemin, mürekkep metin, bagaj etiketi şeklinde kartlar, eşleşmede eğik damga, gizli bilgide siyah sansür bandı. Telefon için tasarlandı; web'de geniş ekranda telefon çerçevesinde açılır.

Kod: `mobile/src/lib/constants.ts` (değerler), `mobile/src/components/ui.tsx` (bileşenler), `mobile/src/components/icons.tsx` (SVG ikonlar).

## Renk
| Ad | Değer | Kullanım |
|---|---|---|
| `paper` | `#F5F1E8` | Zemin |
| `paperDeep` | `#EAE3D3` | Bildirim, boş fotoğraf alanı |
| `card` | `#FFFDF8` | Etiket gövdesi |
| `ink` | `#15130F` | Metin, kenarlıklar, gizli bölümler |
| `inkSoft` | `#57514A` | İkincil metin (kâğıtta ~7:1 kontrast) |
| `rule` | `#D3CAB6` | İnce ayraç |
| `lost` | `#D8431A` | Kayıp tarafı |
| `found` | `#167049` | Bulunan tarafı, onay, yüksek skor |
| `navy` | `#12306B` | Bağlantı, bilgi |
| `danger` | `#A61B1B` | Kapatma, ret |

Kural: kayıp ilanı = `lost`, bulunan = `found`. Eşleşme ekranında karşı tarafın rengi kullanılır.

## Yazı
- Başlık: **Fraunces** 700 / 600, vurgu için 600 italik (`fonts.display`, `displaySemi`, `italic`)
- Metin: **Space Grotesk** 400 / 500 / 700 (`fonts.body`, `medium`, `bold`)
- Küçük etiket (`Eyebrow`): Space Grotesk 700, 11 px, büyük harf, 1.6 aralık
- Özel fontta `fontWeight` kullanma; ağırlığı aile adıyla seç.

## Ölçü
- Boşluk: `space` = 4 / 8 / 12 / 16 / 20 / 28. Ekran yan boşluğu 20, bölümler arası 20.
- Dokunma alanı en az `TOUCH = 48`.
- Köşeler kare (etiket estetiği); yuvarlak yalnız damga, delik ve renk noktası.
- `Screen top`: başlık çubuğu olmayan ekranlar güvenli alan kadar aşağıdan başlar.

## Bileşenler
| Bileşen | Ne zaman |
|---|---|
| `Screen` | Her ekranın kabı (kaydırma, güvenli alan, yenileme) |
| `Eyebrow` | Bölüm/alan etiketi, ilan numarası, durum |
| `Button` | `solid` (sert gölgeli) ya da `ghost` (çerçeveli) |
| `Field` | Alt çizgili metin girişi |
| `Chips` | Tek seçim (kategori, renk, yer, tarih, filtre) |
| `Step` | Formda numaralı bölüm (01 Fotoğraf ...) |
| `Tag` | İlan/eşleşme kartı: renkli şerit + delik |
| `ScoreStamp` | Eşleşme yüzdesi, eğik damga (`lg` / `sm`) |
| `Sealed` | Koyu gizli bölüm (gizli bilgi, kanıt mesajı) |
| `Redacted` | Sansür bandı: bilginin var olduğunu gösterir, içeriğini değil |
| `Facts` | Noktalı satırlı künye (TÜR / RENK / YER / TARİH) |
| `Notice` | Sol çizgili kısa bildirim |
| `ScanLine` | Fotoğraf analiz edilirken tarama animasyonu |
| `Timeline` | Eşleşme aşamaları: Eşleşme → İstek → Sohbet → Onay → Teslim |
| `AuthImage` | Yetkili fotoğraf (web'de token'la indirip blob olarak gösterir) |

### Sohbet ekranı (`app/chat/[id].tsx`)
WhatsApp düzeni, büro paletiyle: yeşil (`found`) üst çubuk, `#ECE5D8` zemin, kendi balonun `#D6EFDC`, karşı taraf `card`; kuyruklu köşe, saat, ✓ gönderildi / mavi ✓✓ okundu. İstek, kabul/ret ve teslim onayı konuşmanın içinde kart olarak çıkar. Altta yuvarlak yazma kutusu + yuvarlak gönder; web'de Enter gönderir. Karşı taraftan gelen mesaj ve olaylar başka ekrandayken üstte bildirim bandı olarak çıkar (`lib/live.tsx`).

## Metin
- Kısa. Açıklama paragrafı yerine net başlık ve alan adı.
- Sade adlar: "Kayıp", "Bulunan", "Gizli bilgi", "Eşleşme". Teknik terim yok.
- Yüzde yalnız eşleşme skorunda.
