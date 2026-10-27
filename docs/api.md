# API

Taban adres: `http://<ip>:18380` (web içinden `/api`). Etkileşimli doküman: `/docs` — "Authorize" ile e-posta + şifre.
Kimlik gerektiren uçlar: `Authorization: Bearer <token>`. Hata gövdesi: `{"detail": "Türkçe mesaj"}`.

## Kimlik
| Uç | Gövde | Not |
|---|---|---|
| `POST /auth/register` | `{email, password(≥8), full_name, phone?}` | Yalnız izinli e-posta alanları. Döner: `{token, user}` |
| `POST /auth/login` | `{email, password}` | 5 hatalı denemede 15 dk kilit (429) |
| `POST /auth/token` | form: `username`, `password` | Swagger "Authorize" için (OAuth2 password) |
| `GET /auth/me` | — | |

## İlan
| Uç | Not |
|---|---|
| `POST /uploads` | multipart `file`. Döner: `{upload_id, suggestion{category,title,color,brand,description}, private_info_found, source}`. `source`: `deepseek` ya da `local` |
| `POST /items` | `{kind, category, title, description, color?, brand?, location_name?, lat?, lng?, event_date, upload_id?, secret_details}`. Eşleştirme arka planda başlar |
| `GET /items/mine` | Kendi ilanların + `match_count`, `best_score` |
| `DELETE /items/{id}` | İlanı kapatır (`closed`), silmez |
| `GET /items/{id}/photo` | Sahibi ya da onaylı eşleşmedeki karşı taraf |
| `GET /items/{id}/matches` | Kayıp ilanında öneriler; bulunan ilanında yalnız talepler |

`category`: `cuzdan, anahtar, telefon, kimlik_kart, kitap_defter, canta, elektronik, gozluk, kiyafet, taki_saat, diger`
`color`: `siyah, beyaz, gri, kahverengi, bej, kirmizi, turuncu, sari, yesil, mavi, lacivert, mor, pembe, gumus, altin, cok_renkli`

## Eşleşme
| Uç | Kim | Durum geçişi |
|---|---|---|
| `GET /matches/{id}` | iki taraf | Yanıt role göre süzülür (`role`: owner/finder) |
| `POST /matches/{id}/request` `{message(≥5)}` | iki taraf | suggested → requested (sohbet isteği; günde 5) |
| `POST /matches/{id}/accept` | isteği almayan taraf | requested → chatting |
| `POST /matches/{id}/reject` | iki taraf | suggested/requested/chatting → rejected |
| `POST /matches/{id}/approve` | bulan | chatting → approved; aynı eşyanın diğer açık eşleşmeleri rejected |
| `POST /matches/{id}/returned` | iki taraf | approved → returned; iki ilan da returned |
| `GET /matches/{id}/messages` | iki taraf | `[{id, mine, sender, body, created_at, read}]`; gelenleri okundu işaretler |
| `POST /matches/{id}/messages` `{body}` | iki taraf | Yalnız chatting/approved; dakikada 20 |
| `GET /chats` | — | Sohbet listesi: `{match_id, status, title, name, last_message, last_at, unread, pending_my_answer, other_online}` |

## Canlı kanal
`ws://<ip>:18380/ws?token=<jwt>` (web: `/api/ws`). Sunucu JSON iter:
```json
{"type": "match", "event": "chat.requested", "match_id": 1, "status": "requested", "title": "...", "by_me": false}
{"type": "message", "match_id": 1, "message": {"id": 4, "mine": false, "sender": "Bulan kişi", "body": "...", "created_at": "...", "read": false}}
{"type": "read", "match_id": 1, "ids": [4]}
```
İstemci ara sıra `ping` metni yollar; içerik önemsiz.

`MatchOut` alanları: `status, score, percent, reasons[], role, my_item_id, other{...}, claim_message (isteğin ilk mesajı), requested_by, contact, message_count, can_message, other_online`.
`other.description`, `other.has_photo`, `contact` sahibe yalnız onaydan sonra dolu gelir.

## Webhook olayları
`WEBHOOK_URLS` (virgülle) adreslerine `POST`, başlıklar: `X-Kayip-Event`, `X-Kayip-Signature: sha256=<HMAC(WEBHOOK_SECRET, gövde)>`.
```json
{"event": "chat.requested", "at": "2026-10-27T16:25:35Z",
 "data": {"match_id": 1, "status": "requested", "score_percent": 99,
          "lost_item": {"id": 5, "title": "...", "category": "cuzdan"},
          "found_item": {"id": 1, "title": "...", "category": "cuzdan"}}}
```
Olaylar: `match.created`, `chat.requested`, `chat.accepted`, `chat.rejected`, `match.approved`, `match.returned`, `message.created` (`data.message_id`, `data.from`: owner|finder; metin yok).

Alıcıda doğrulama (Python):
```python
expected = "sha256=" + hmac.new(SECRET.encode(), request_body, hashlib.sha256).hexdigest()
hmac.compare_digest(expected, request.headers["X-Kayip-Signature"])
```
