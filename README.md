# Dinamik QR

Basılı bir QR kodu değiştirmeden hedef adresini güncelleyen ve taramaları gün/cihaz bazında raporlayan yönlendirme sistemi: web paneli + Cloudflare Worker (D1).

![JavaScript](https://img.shields.io/badge/Vanilla_JS-F7DF1E?logo=javascript&logoColor=black)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?logo=cloudflare&logoColor=white)
![D1](https://img.shields.io/badge/D1-SQLite-003B57?logo=sqlite&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

**Canlı demo:** [buraksabanci.pages.dev/demo/qr/](https://buraksabanci.pages.dev/demo/qr/)

![Panel](docs/panel.png)

## Özellikler

- Kısa ad + hedef adresle anında QR üretimi; PNG/SVG indirme, renk seçimi.
- Hedefi sonradan değiştirme: basılı QR aynı kalır.
- Tarama istatistikleri: toplam, bugün, son 14 gün grafiği, mobil/masaüstü dağılımı.
- **Gizlilik:** IP adresi saklanmaz; yalnızca zaman, cihaz türü ve ülke.
- Hedef değişikliklerini tetikleyici (trigger) ile `link_history` tablosunda tutma.
- Botları (önizleme, tarayıcı) sayımdan ayırma; yönetim API'si Bearer token ile korumalı, sabit zamanlı karşılaştırma.
- **Demo modu:** sunucu yokken veriler tarayıcıda (localStorage) tutulur; `config.js` içindeki `api` doldurulunca Worker kullanılır.

## Teknoloji

Vanilla JavaScript · qrcode-generator (MIT, `vendor/`) · Cloudflare Workers · Cloudflare D1 (SQLite)

## Çalıştırma

Demo modu için derleme gerekmez; herhangi bir statik sunucu yeterli:

```bash
npx serve .          # ya da: python -m http.server 8080
```

Gerçek sunucu (Worker + D1) kurulumu için bkz. [server/README.md](server/README.md):

```bash
cd server
npx wrangler d1 create qr            # database_id değerini wrangler.toml'a yaz
npx wrangler d1 execute qr --remote --file=schema.sql
npx wrangler secret put ADMIN_TOKEN
npx wrangler deploy
```

## Proje yapısı

```
index.html, store.js   yönetim paneli ve veri katmanı (demo/localStorage veya API)
r.html                 demo modunda yönlendirici sayfa
config.js              api adresi (boş = demo modu)
vendor/qrcode.min.js   qrcode-generator 1.4.4 (MIT)
server/worker.js       Worker: /r/:slug yönlendirme, yönetim API'si, herkese açık sayaç
server/schema.sql      D1 şeması: links, scans, link_history + tetikleyici
server/wrangler.toml   Worker yapılandırması (database_id yer tutucudur)
```

---

## English

**Dynamic QR** lets you change where a printed QR code points without reprinting it, and shows scans per day and device. It has a vanilla-JS admin panel and a Cloudflare Worker + D1 (SQLite) backend with a relational schema, a trigger that records target history, and scan logging without personal data (no IP). The panel runs in a serverless demo mode (localStorage) out of the box: serve the folder with any static server. See `server/README.md` for deploying the Worker.

## Yazar / Author

**Hasan Burak Sabancı** — Yazılım Geliştirici · ERP & SQL, İzmir

- Portfolyo: [buraksabanci.pages.dev](https://buraksabanci.pages.dev)
- LinkedIn: [burak-sabanci](https://www.linkedin.com/in/burak-sabanci-986667213/)
- E-posta: buraksa.2000@gmail.com

## Lisans / License

[MIT](LICENSE) © 2026 Hasan Burak Sabancı
