# Dinamik QR: sunucu kurulumu

Panel (`index.html`) sunucu olmadan **demo modunda** çalışır; veriler ziyaretçinin tarayıcısında kalır.
Gerçek taramaları saymak ve CV'deki QR'ı bu sistemle yönetmek için bu klasördeki Worker'ı Cloudflare'e kur (ücretsiz plan yeter).

## Kurulum (bir kez)

1. Cloudflare hesabı aç, bu klasörde oturum aç:
   ```
   npx wrangler login
   ```
2. Veritabanını oluştur ve çıktıdaki `database_id` değerini `wrangler.toml` dosyasına yaz:
   ```
   npx wrangler d1 create qr
   ```
3. Tabloları kur:
   ```
   npx wrangler d1 execute qr --remote --file=schema.sql
   ```
4. Yönetim anahtarını belirle (uzun, rastgele bir metin; kimseyle paylaşma):
   ```
   npx wrangler secret put ADMIN_TOKEN
   ```
5. Yayınla:
   ```
   npx wrangler deploy
   ```
   Çıktıdaki adres (ör. `https://dinamik-qr.<hesap>.workers.dev`) senin kısa link alan adın olur.

## Panele bağlama

`config.js` içinde `api` alanına Worker adresini yaz. `token` alanını **boş bırak**: panel açılınca anahtarı bir kez sorar ve yalnızca o sekmede tutar.

> Portfolyodaki herkese açık demo için `api` boş kalmalı; ziyaretçiler demo modunu görür. Gerçek paneli ayrı ve gizli bir adreste (ya da yalnızca kendi bilgisayarında) çalıştır.

## CV QR'ı

1. Panelden `cv` kısa adıyla, hedefi portfolyo adresi olan bir QR oluştur.
2. Herkese açık sayaç için bir kez:
   ```
   npx wrangler d1 execute qr --remote --command "UPDATE links SET is_public = 1 WHERE slug = 'cv'"
   ```
3. PNG'yi indirip CV'ye koy. Portfolyo, `index.html` içindeki `QR_COUNTER_URL` ayarlıysa (`https://.../api/public/cv`) "Bu siteye bu QR ile N kez gelindi" bilgisini gösterir.

## Veritabanı

- `links`: kısa ad, hedef, başlık, herkese açık mı
- `scans`: her tarama bir satır (zaman, cihaz türü, ülke). IP adresi tutulmaz.
- `link_history`: hedef her değiştiğinde tetikleyiciyle (trigger) eski ve yeni adresi kaydeder.
