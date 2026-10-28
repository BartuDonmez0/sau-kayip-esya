# API

Taban adres: `http://<ip>:18380` (web içinden `/api`). Etkileşimli doküman: `/docs` — "Authorize" ile e-posta + şifre.
Kimlik gerektiren uçlar: `Authorization: Bearer <token>`. Hata gövdesi: `{"detail": "Türkçe mesaj"}`.

## Kimlik
| Uç | Gövde | Not |
|---|---|---|
| `POST /auth/register` | `{email, password(≥8), full_name, phone?}` | Yalnız izinli e-posta alanları. Döner: `{token, user}` |
| `POST /auth/login` | `{email, password}` | 5 hatalı denemede 15 dk kilit (429) |
| `POST /auth/token` | form: `username`, `password` | Swagger "Authorize" için (OAuth2 password) |
| `GET /auth/me` | — | Askıdaki hesap 403 alır |
| `POST /auth/push-token` | `{token}` | Expo push token'ı kaydet; `null` siler (çıkışta) |

## İlan
| Uç | Not |
|---|---|
| `POST /uploads` | multipart `file`. Döner: `{upload_id, suggestion{category,title,color,brand,description}, private_info_found, source}`. `source`: `deepseek` ya da `local` |
| `POST /items` | `{kind, category, title, description, color?, brand?, location_name?, lat?, lng?, event_date, upload_id?, secret_details}`. Eşleştirme arka planda başlar |
| `GET /items/mine` | Kendi ilanların + `match_count` (kurulmuş eşleşme sayısı; skor yok) |
| `POST /items/{id}/extend` | "Hâlâ arıyorum": süre 30 gün yenilenir, ilan yeniden eşleştirilir. `ItemOut.needs_answer` hatırlatma bekliyor demek |
| `DELETE /items/{id}` | İlanı kapatır (`closed`), silmez |
| `GET /items/{id}/photo` | Sahibi ya da onaylı eşleşmedeki karşı taraf |
| `GET /items/{id}/matches` | İlanın kurulmuş eşleşmeleri (chatting/approved/returned) |

`category`: `cuzdan, anahtar, telefon, kimlik_kart, kitap_defter, canta, elektronik, gozluk, kiyafet, taki_saat, diger`
`color`: `siyah, beyaz, gri, kahverengi, bej, kirmizi, turuncu, sari, yesil, mavi, lacivert, mor, pembe, gumus, altin, cok_renkli`

## Eşleşme
| Uç | Kim | Durum geçişi |
|---|---|---|
| `GET /matches/{id}` | iki taraf | Yanıt role göre süzülür (`role`: owner/finder) |
| `POST /matches/{id}/reject` | iki taraf | chatting → rejected ("Benim değil") |
| `POST /matches/{id}/approve` | iki taraf | Kendi onayını verir (`my_ok`). İkisi de onaylayınca chatting → approved, ad/iletişim açılır, aynı eşyanın diğer açık eşleşmeleri rejected. Tek onayda `match.confirmed` olayı |
| `POST /matches/{id}/returned` `{code}` | bulan | approved → returned. `code`: sahibe gösterilen 4 haneli teslim kodu (`MatchOut.handover_code`, yalnız sahipte). Yanlış kod 400, 5 hatadan sonra 429 |
| `POST /matches/{id}/report` `{reason, note?, block}` | iki taraf | `reason`: spam, harassment, fake_claim, other. `block` ise chatting/approved → rejected. Aynı sohbet için bir kez |
| `GET /matches/{id}/messages` | iki taraf | `[{id, mine, sender, body, created_at, read}]`; gelenleri okundu işaretler |
| `POST /matches/{id}/messages` `{body}` | iki taraf | Yalnız chatting/approved; dakikada 20 |
| `GET /chats` | — | Sohbet listesi: `{match_id, status, title, name, last_message, last_at, unread, pending_my_answer, other_online}` |

## Canlı kanal
`ws://<ip>:18380/ws?token=<jwt>` (web: `/api/ws`). Sunucu JSON iter:
```json
{"type": "match", "event": "match.created", "match_id": 1, "status": "chatting", "title": "...", "by_me": false}
{"type": "message", "match_id": 1, "message": {"id": 4, "mine": false, "sender": "Bulan kişi", "body": "...", "created_at": "...", "read": false}}
{"type": "read", "match_id": 1, "ids": [4]}
```
İstemci ara sıra `ping` metni yollar; içerik önemsiz.

`MatchOut` alanları: `status, role, my_item_id, other{...}, contact, message_count, can_message, my_ok, other_ok, other_online`. **Skor, yüzde ve gerekçe kullanıcı API'sinde yok.**

Eşleşmeyi sistem kurar: skor ≥ `AUTO_MATCH_SCORE` (0.70) ise eşleşme doğrudan `chatting` olarak açılır; istek/kabul adımı yok.
`other.description`, `other.has_photo`, `contact` sahibe yalnız onaydan sonra dolu gelir.

## Yönetici (`is_admin`, aksi 403)
Giriş: `admin` / `ADMIN_PASSWORD` (varsayılan `admin`). Yönetici `/items` ve `/matches` uçlarını kullanamaz (403).
| Uç | Döner |
|---|---|
| `GET /admin/stats` | `{users, lost_open, found_open, items_total, matches{durum: sayı}, messages, auto_match_percent}` |
| `GET /admin/users` | Kullanıcılar + kayıp/bulunan ilan sayısı |
| `GET /admin/users/{id}/items` | Kullanıcının ilanları (gizli bilgi dahil) |
| `GET /admin/items` | Tüm ilanlar |
| `GET /admin/matches` | Tüm eşleşmeler, adaylar dahil: `{score, percent, auto, parts{bileşen: 0-1}, reasons, lost, found, message_count, last_message_at}` |
| `GET /admin/reports` | Şikayetler (açıklar üstte) |
| `POST /admin/reports/{id}/resolve` | Şikayeti çözüldü işaretle |
| `POST /admin/users/{id}/suspend` `{suspended}` | Hesabı askıya al / kaldır |
| `GET /admin/matches/{id}/messages` | Sohbetin tamamı, gönderen adı ve rolüyle |

## Webhook olayları
`WEBHOOK_URLS` (virgülle) adreslerine `POST`, başlıklar: `X-Kayip-Event`, `X-Kayip-Signature: sha256=<HMAC(WEBHOOK_SECRET, gövde)>`.
```json
{"event": "match.created", "at": "2026-10-27T16:25:35Z",
 "data": {"match_id": 1, "status": "chatting", "score_percent": 99,
          "lost_item": {"id": 5, "title": "...", "category": "cuzdan"},
          "found_item": {"id": 1, "title": "...", "category": "cuzdan"}}}
```
Olaylar: `match.created` (otomatik eşleşme, sohbet açıldı), `match.confirmed` (bir taraf onayladı; gövdede `owner_ok`, `finder_ok`), `chat.rejected`, `match.approved`, `match.returned`, `message.created` (`data.message_id`, `data.from`: owner|finder; metin yok).

Alıcıda doğrulama (Python):
```python
expected = "sha256=" + hmac.new(SECRET.encode(), request_body, hashlib.sha256).hexdigest()
hmac.compare_digest(expected, request.headers["X-Kayip-Signature"])
```
