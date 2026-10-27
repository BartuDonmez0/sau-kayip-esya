# Eşleştirme

Kod: `backend/app/matching.py`, `backend/app/text.py`, `backend/app/ai.py`. Testler: `backend/tests/test_matching.py`.

## 1. Fotoğraftan bilgi
- **Renk**: fotoğrafın orta %60'ı, 5 renge indirgenir, baskın renk HSV kurallarıyla Türkçe ada çevrilir (`rgb_to_name`).
- **OCR**: Tesseract `tur+eng`, gri tonlama + kontrast, küçük görüntü 1200 px'e büyütülür.
- **DeepSeek** (anahtar varsa): OCR metni + renkten kategori, başlık, marka, açıklama; ayrıca isimler, tarihler (YYYY-AA-GG), 5+ haneli numaralar. Başlık ve açıklamaya kişisel bilgi yazmaması istenir. Model: `DEEPSEEK_MODEL` (varsayılan `deepseek-flash`).
- Anahtar yoksa kategori OCR metnindeki anahtar kelimelerle tahmin edilir (`KEYWORD_CATEGORIES`).

## 2. Gizli tanımlayıcılar (`text.extract_identifiers`)
Türkçe karakterler katlanır (ç→c, ı→i ...), küçük harf. Çıkarılan belirteçler:
- `d:20040312` — `12.03.2004`, `12/03/2004`, `2004-03-12` aynı belirteç olur
- `n:2201234567` — 5+ haneli sayı
- `w:ayse` — 3+ harfli kelime; kart kalıp kelimeleri (adı, soyadı, doğum, kimlik, öğrenci, üniversite...) ve renkler hariç (`STOPWORDS`)

Kayıp ilanında kaynak: sahibin `secret_details` metni. Bulunan ilanında: OCR metni + DeepSeek'in isim/tarih/numaraları + bulan kişinin gizli notu.

## 3. Aday bulma
Karşı türde, açık, başka kullanıcıya ait, son 90 gündeki ilanlardan:
1. pgvector kosinüs mesafesiyle en yakın 50 (HNSW indeksi)
2. \+ `identifiers` dizisiyle en az bir ortak belirteci olanlar (JSONB `?|`)

## 4. Skor
| Bileşen | Ağırlık | Hesap |
|---|---|---|
| Anlamsal | 0.25 | MiniLM kosinüsü, 0.35→0 ile 0.85→1 arası doğrusal |
| Kişisel bilgi | 0.25 | Her isim/kelime eşleşmesi +0.35 (benzerlik ≥0.85, yazım hatasına dayanıklı), her tarih/numara +0.5; en çok 1 |
| Gizli ayrıntı | 0.20 | Bir tarafın gizli bilgisindeki kelimelerin karşı tarafın gizli bilgisi + açıklamasında geçme oranı (Türkçe ek toleranslı: "kılıfın" ~ "kılıf"); 3 ayrıntı tam puan. İki taraf da yazdıysa ortalama. Kimse yazmadıysa hesaba katılmaz (`secret_score`) |
| Kategori | 0.12 | Aynı 1; ilişkili (cüzdan↔kart, telefon↔elektronik, çanta↔kitap) 0.5 |
| Renk | 0.08 | Aynı 1; aynı aile (mavi/lacivert, gri/gümüş...) 0.5 |
| Konum | 0.05 | Koordinat varsa 150 m'de 1, 2 km'de 0; yalnız yer adı varsa aynı 1, farklı 0.2 |
| Tarih | 0.05 | Bulunma, kaybolmadan 1 günden fazla önceyse 0; 0-3 gün sonra 1; 30 günde 0'a iner |

- Bilgisi olmayan bileşen (ör. konum girilmemiş) hesaba katılmaz, ağırlığı diğerlerine dağılır.
- Kişisel bilgi ≥0.85 ise skor **en az 0.90**.
- Değilse ve gizli ayrıntı ≥0.6 ise skor **en fazla 0.95** (ayırt edici ayrıntı kanıttır ama isim/tarih kadar kesin değil).
- İkisi de yoksa **en fazla 0.85**. Üst sınır 0.99.
- Kayıt eşiği: `MATCH_MIN_SCORE=0.50`. Otomatik eşleşme: `AUTO_MATCH_SCORE=0.70`.

## 5. Otomatik eşleşme
- Skor ≥ `AUTO_MATCH_SCORE` → eşleşme `chatting` olarak kurulur: iki tarafa anonim sohbet açılır, canlı bildirim + `match.created` webhook'u gider. Kimse "istek" göndermez.
- 0.50–0.70 arası → `suggested` (aday). Kullanıcı görmez; yönetici panelinde "Aday" filtresinde.
- **Kullanıcı skor görmez.** Skor, bileşenler ve gerekçeler (`breakdown`) yalnız `/admin/matches`.
- Eşik değişirse açılışta (`db.init_db`) eşiği geçen adaylar sohbete döner.

## Ayar
Ağırlıklar ve sınırlar `matching.py` başında sabit. Değiştirirsen `tests/test_matching.py`'yi güncelle ve test verisiyle (`seed.py` `TEST_ITEMS`, yönetici panelinden) çanta/kart/termosun ≥%90, kulaklığın ≤%85, şemsiye/sweatshirt/saatin eşleşmesiz kaldığını kontrol et.

## Bilinen sınırlar
- Tesseract el yazısı ve eğik/parlak kartlarda zayıf.
- Hash/embedding kosinüs aralıkları birkaç örnekle ayarlandı; gerçek veriyle kalibrasyon gerekir.
- Eşleştirme yalnız yeni ilan eklenince çalışır; eski ilanlar yeniden puanlanmaz.

## Görsel destek ve ilan kalitesi (28 Ekim 2026)

Yerel CLIP modeli fotoğraftan kategori önerir; Tesseract tur+eng yazıyı, mevcut renk analizi baskın rengi çıkarır. Güven zayıfsa kategori uydurulmaz, OCR/kural sonucu korunur. Öneriler kullanıcı tarafından düzenlenir. Kişisel tanımlayıcılar genel taslağa taşınmaz.

Görsel kanal, metin benzerliğinde ilk 50'ye giremeyen adayları da araştırır: son 90 günün aynı kategorideki en yeni en fazla 100 açık fotoğraflı ilanından en fazla 5 ek aday. Kendi ilanı ve aynı tür ilanlar dışlanır. Yalnız öğrenilmiş model çıktısı bu aday yolunda kullanılır; renk/kenar yedeği otomatik aday üretmez.

Adaylar mevcut kanıt, tarih, konum ve metin bileşenleriyle puanlanır. Görsel benzerlik toplam skora katılmaz; yalnız yönetici ayrıntısında ayrı deneysel ölçüm olarak görünür. Böylece görsel benzerlik sahiplik kanıtı yerine geçmez. Gerçek kampüs fotoğraflarıyla kalibrasyon gereklidir.
