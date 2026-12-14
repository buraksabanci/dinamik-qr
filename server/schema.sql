-- Dinamik QR · Cloudflare D1 (SQLite) şeması
-- Kurulum: npx wrangler d1 execute qr --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS links (
  slug        TEXT PRIMARY KEY CHECK (slug GLOB '[a-z0-9]*' AND length(slug) BETWEEN 2 AND 32),
  title       TEXT NOT NULL,
  target      TEXT NOT NULL CHECK (target LIKE 'http://%' OR target LIKE 'https://%'),
  is_public   INTEGER NOT NULL DEFAULT 0,          -- 1: toplam tarama sayısı herkese açık (ör. CV sayacı)
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- her tarama bir satır; kişisel veri tutulmaz (IP yok), yalnızca zaman, cihaz türü ve ülke
CREATE TABLE IF NOT EXISTS scans (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  slug     TEXT NOT NULL REFERENCES links(slug) ON DELETE CASCADE,
  ts       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  device   TEXT NOT NULL CHECK (device IN ('mobil','masaüstü','bot')),
  country  TEXT
);
CREATE INDEX IF NOT EXISTS scans_slug_ts ON scans(slug, ts);

-- hedef değişikliklerinin geçmişi (kim neyi ne zaman değiştirdi sorusuna cevap)
CREATE TABLE IF NOT EXISTS link_history (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL REFERENCES links(slug) ON DELETE CASCADE,
  old_target TEXT NOT NULL,
  new_target TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TRIGGER IF NOT EXISTS links_target_history
AFTER UPDATE OF target ON links
WHEN OLD.target <> NEW.target
BEGIN
  INSERT INTO link_history (slug, old_target, new_target) VALUES (OLD.slug, OLD.target, NEW.target);
END;
