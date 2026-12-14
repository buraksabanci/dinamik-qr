/* Dinamik QR · Cloudflare Worker
   GET  /r/:slug                 → taramayı kaydeder, hedefe 302 yönlendirir
   GET  /api/public/:slug        → herkese açık sayaç (yalnızca is_public = 1 olanlar)
   GET  /api/links               → liste            (Bearer ADMIN_TOKEN)
   POST /api/links               → oluştur          (Bearer ADMIN_TOKEN)
   GET  /api/links/:slug         → ayrıntı + 14 gün (Bearer ADMIN_TOKEN)
   PUT  /api/links/:slug         → güncelle         (Bearer ADMIN_TOKEN)
   DELETE /api/links/:slug       → sil              (Bearer ADMIN_TOKEN)
   Bağlamalar: DB (D1), ADMIN_TOKEN (secret), ALLOWED_ORIGIN (panelin adresi) */

const SLUG = /^[a-z0-9][a-z0-9-]{1,31}$/;
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...extra } });
const isUrl = u => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
const device = ua => /bot|crawler|spider|preview|facebookexternalhit|whatsapp/i.test(ua) ? 'bot' : /Mobi|Android|iPhone|iPad/i.test(ua) ? 'mobil' : 'masaüstü';

// zamanlamaya dayalı karşılaştırma sızıntısı olmasın
function safeEqual(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}

async function summary(db, where = '', ...args) {
  const today = new Date().toISOString().slice(0, 10);
  const { results } = await db.prepare(`
    SELECT l.slug, l.title, l.target, l.is_public, l.created_at AS created, l.updated_at AS updated,
           COUNT(s.id) AS total,
           SUM(CASE WHEN substr(s.ts,1,10) = ?1 AND s.device <> 'bot' THEN 1 ELSE 0 END) AS today,
           MAX(s.ts) AS last
    FROM links l LEFT JOIN scans s ON s.slug = l.slug AND s.device <> 'bot'
    ${where}
    GROUP BY l.slug ORDER BY l.created_at DESC`).bind(today, ...args).all();
  return results.map(r => ({ ...r, today: r.today || 0 }));
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname.split('/').filter(Boolean);
    const cors = { 'access-control-allow-origin': env.ALLOWED_ORIGIN || '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    // --- yönlendirme ---
    if (p[0] === 'r' && p[1]) {
      const slug = p[1].toLowerCase();
      const link = SLUG.test(slug) && await env.DB.prepare('SELECT target FROM links WHERE slug = ?').bind(slug).first();
      if (!link) return new Response('QR kod bulunamadı', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      // kaydı yanıtı bekletmeden yaz
      ctx.waitUntil(env.DB.prepare('INSERT INTO scans (slug, device, country) VALUES (?, ?, ?)')
        .bind(slug, device(req.headers.get('user-agent') || ''), req.cf?.country || null).run());
      return Response.redirect(link.target, 302);
    }

    // --- herkese açık sayaç ---
    if (p[0] === 'api' && p[1] === 'public' && p[2]) {
      const r = await env.DB.prepare(`SELECT COUNT(s.id) AS total FROM links l LEFT JOIN scans s ON s.slug = l.slug AND s.device <> 'bot'
        WHERE l.slug = ? AND l.is_public = 1`).bind(p[2]).first();
      return r && r.total !== null ? json({ total: r.total }, 200, { ...cors, 'cache-control': 'public, max-age=60' }) : json({ error: 'yok' }, 404, cors);
    }

    // --- yönetim API'si ---
    if (p[0] === 'api' && p[1] === 'links') {
      const auth = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (!env.ADMIN_TOKEN || !safeEqual(auth, env.ADMIN_TOKEN)) return json({ error: 'Yetkisiz' }, 401, cors);
      const slug = p[2]?.toLowerCase();
      try {
        if (!slug && req.method === 'GET') return json(await summary(env.DB), 200, cors);
        if (!slug && req.method === 'POST') {
          const b = await req.json();
          if (!SLUG.test(b.slug || '')) return json({ error: 'Kısa ad 2–32 karakter olmalı; küçük harf, rakam ve tire kullanılabilir.' }, 400, cors);
          if (!isUrl(b.target)) return json({ error: 'Hedef adres http:// ya da https:// ile başlamalı.' }, 400, cors);
          const r = await env.DB.prepare('INSERT OR IGNORE INTO links (slug, title, target, is_public) VALUES (?, ?, ?, ?)')
            .bind(b.slug, (b.title || b.slug).slice(0, 120), b.target, b.is_public ? 1 : 0).run();
          return r.meta.changes ? json({ ok: true }, 201, cors) : json({ error: 'Bu kısa ad zaten kullanılıyor.' }, 409, cors);
        }
        if (slug && req.method === 'GET') {
          const [l] = await summary(env.DB, 'WHERE l.slug = ?2', slug); if (!l) return json({ error: 'Bulunamadı' }, 404, cors);
          const since = new Date(Date.now() - 13 * 864e5).toISOString().slice(0, 10);
          const days = await env.DB.prepare(`SELECT substr(ts,1,10) AS d, COUNT(*) AS n FROM scans WHERE slug = ? AND device <> 'bot' AND ts >= ? GROUP BY d`).bind(slug, since).all();
          const devs = await env.DB.prepare(`SELECT device, COUNT(*) AS n FROM scans WHERE slug = ? AND device <> 'bot' GROUP BY device`).bind(slug).all();
          const byDay = {}; for (let i = 13; i >= 0; i--) byDay[new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)] = 0;
          days.results.forEach(r => { if (r.d in byDay) byDay[r.d] = r.n; });
          return json({ ...l, byDay, devices: Object.fromEntries(devs.results.map(r => [r.device, r.n])) }, 200, cors);
        }
        if (slug && req.method === 'PUT') {
          const b = await req.json();
          if (b.target !== undefined && !isUrl(b.target)) return json({ error: 'Hedef adres http:// ya da https:// ile başlamalı.' }, 400, cors);
          const r = await env.DB.prepare(`UPDATE links SET target = COALESCE(?, target), title = COALESCE(?, title),
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE slug = ?`).bind(b.target ?? null, b.title ?? null, slug).run();
          return r.meta.changes ? json({ ok: true }, 200, cors) : json({ error: 'Bulunamadı' }, 404, cors);
        }
        if (slug && req.method === 'DELETE') {
          await env.DB.batch([env.DB.prepare('DELETE FROM scans WHERE slug = ?').bind(slug), env.DB.prepare('DELETE FROM link_history WHERE slug = ?').bind(slug), env.DB.prepare('DELETE FROM links WHERE slug = ?').bind(slug)]);
          return json({ ok: true }, 200, cors);
        }
      } catch (e) { return json({ error: 'Sunucu hatası' }, 500, cors); }
      return json({ error: 'Desteklenmiyor' }, 405, cors);
    }
    return new Response('Dinamik QR servisi', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  },
};
