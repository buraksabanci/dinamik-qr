/* Dinamik QR veri katmanı.
   QR_CONFIG.api boşsa "demo modu": her şey bu tarayıcının localStorage'ında tutulur.
   Doluysa aynı arayüz Cloudflare Worker + D1 sunucusuna (server/ klasörü) bağlanır. */
window.QR_CONFIG = window.QR_CONFIG || { api: '', token: '' };

const QRStore = (() => {
  const KEY = 'qr-demo:v1';
  const day = d => d.toISOString().slice(0, 10);
  const now = () => new Date().toISOString();
  const okSlug = s => /^[a-z0-9][a-z0-9-]{1,31}$/.test(s);
  const okUrl = u => { try { const x = new URL(u, location.href); return /^https?:$/.test(x.protocol); } catch { return false; } };

  function seed() {
    // örnek veri: son 21 güne yayılmış uydurma taramalar
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const mk = (slug, title, target, base, days = 21) => {
      const scans = [];
      for (let i = days; i >= 0; i--) {
        const n = Math.floor(r() * base * (i < 7 ? 1.4 : 1));
        for (let k = 0; k < n; k++) {
          const t = new Date(Date.now() - i * 864e5 - r() * 864e5 * .9);
          scans.push({ ts: t.toISOString(), dev: r() < .82 ? 'mobil' : 'masaüstü' });
        }
      }
      return { slug, title, target, created: new Date(Date.now() - (days + 2) * 864e5).toISOString(), updated: now(), scans, sample: true };
    };
    return { links: [
      mk('cv', 'CV\'deki QR kod', 'https://buraksabanci.pages.dev/', 3),
      mk('menu', 'Kafe menüsü (örnek)', 'https://example.com/menu-kis-2026', 9),
      mk('kampanya', 'Broşür kampanyası (örnek)', 'https://example.com/aralik-indirimi', 5, 12),
    ] };
  }
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { return seed(); } };
  const save = d => localStorage.setItem(KEY, JSON.stringify(d));

  const local = {
    mode: 'demo',
    async list() { const d = load(); save(d); return d.links.map(summary); },
    async get(slug) { const l = load().links.find(x => x.slug === slug); return l ? detail(l) : null; },
    async create({ slug, title, target }) {
      const d = load();
      if (!okSlug(slug)) throw new Error('Kısa ad 2–32 karakter olmalı; küçük harf, rakam ve tire kullanılabilir.');
      if (!okUrl(target)) throw new Error('Hedef adres http:// ya da https:// ile başlamalı.');
      if (d.links.some(l => l.slug === slug)) throw new Error('Bu kısa ad zaten kullanılıyor.');
      d.links.unshift({ slug, title: title || slug, target: new URL(target, location.href).href, created: now(), updated: now(), scans: [] }); save(d);
    },
    async update(slug, { title, target }) {
      const d = load(), l = d.links.find(x => x.slug === slug); if (!l) throw new Error('Bulunamadı');
      if (target !== undefined) { if (!okUrl(target)) throw new Error('Hedef adres http:// ya da https:// ile başlamalı.'); l.target = new URL(target, location.href).href; }
      if (title !== undefined) l.title = title || slug;
      l.updated = now(); save(d);
    },
    async remove(slug) { const d = load(); d.links = d.links.filter(l => l.slug !== slug); save(d); },
    async hit(slug) {
      const d = load(), l = d.links.find(x => x.slug === slug); if (!l) return null;
      l.scans.push({ ts: now(), dev: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobil' : 'masaüstü' }); save(d);
      return { target: l.target, total: l.scans.length };
    },
    reset() { localStorage.removeItem(KEY); },
  };
  function summary(l) {
    const today = day(new Date());
    return { slug: l.slug, title: l.title, target: l.target, created: l.created, updated: l.updated, total: l.scans.length,
      today: l.scans.filter(s => s.ts.slice(0, 10) === today).length, sample: !!l.sample };
  }
  function detail(l) {
    const byDay = {}; for (let i = 13; i >= 0; i--) byDay[day(new Date(Date.now() - i * 864e5))] = 0;
    const dev = {}; l.scans.forEach(s => { const k = s.ts.slice(0, 10); if (k in byDay) byDay[k]++; dev[s.dev] = (dev[s.dev] || 0) + 1; });
    return { ...summary(l), byDay, devices: dev, last: l.scans.slice(-1)[0]?.ts || null };
  }

  // sunucu modu: server/worker.js ile aynı uç noktalar
  const remote = {
    mode: 'live',
    // yönetim anahtarı: config.js'te yoksa bir kez sorulur ve yalnızca bu sekmede tutulur
    token() {
      let t = QR_CONFIG.token || sessionStorage.getItem('qr-admin-token');
      if (!t) { t = prompt('Yönetim anahtarı (ADMIN_TOKEN):') || ''; sessionStorage.setItem('qr-admin-token', t); }
      return t;
    },
    async call(path, opt = {}) {
      const r = await fetch(QR_CONFIG.api.replace(/\/$/, '') + path, { ...opt, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + this.token(), ...(opt.headers || {}) } });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j;
    },
    list() { return this.call('/api/links'); },
    get(slug) { return this.call('/api/links/' + slug); },
    create(b) { return this.call('/api/links', { method: 'POST', body: JSON.stringify(b) }); },
    update(slug, b) { return this.call('/api/links/' + slug, { method: 'PUT', body: JSON.stringify(b) }); },
    remove(slug) { return this.call('/api/links/' + slug, { method: 'DELETE' }); },
  };
  const api = QR_CONFIG.api ? remote : local;
  api.shortUrl = slug => QR_CONFIG.api ? QR_CONFIG.api.replace(/\/$/, '') + '/r/' + slug : new URL('r.html?k=' + encodeURIComponent(slug), location.href).href;
  return api;
})();
