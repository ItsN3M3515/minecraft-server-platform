// The public site's entrance to the host. The site's Worker
// signs every request with a key only it and the host hold, and names the permission it
// checked. The host then looks the route up in its own table below, so a mistake in the
// Worker alone cannot open a door. Same data code as the owner panel; no pages, no
// power buttons (those stay on the site's signed action queue) and never a shell.
import http from 'node:http';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { dataRoutes } from './data-routes.mjs';

const base = '/api/servers/survival/';
const WINDOW = 60000;
// Kept in step with ROUTES in the Worker's src/relay.js by a test there.
export const NEEDS = Object.freeze({
  'GET console': 'console.view', 'POST console': 'console.use',
  'GET players': 'players.manage', 'POST players': 'players.manage', 'GET skins': 'account.any', 'GET pets': 'account.any',
  'GET files': 'files.read', 'GET files/content': 'files.read', 'GET files/download': 'files.read',
  'POST files/content': 'files.write', 'POST files/action': 'files.write', 'POST files/upload': 'files.write',
  'GET settings': 'settings.edit', 'POST settings': 'settings.edit', 'GET gamerules': 'settings.edit', 'POST gamerules': 'settings.edit',
  'GET mods': 'mods.edit', 'POST mods': 'mods.edit',
  'GET updates': 'mods.edit', 'GET updates/plan': 'mods.edit', 'POST updates': 'mods.edit',
  'GET backups': 'backups.view', 'GET backups/diff': 'backups.view', 'POST backups': body => body && 'id' in body ? 'backups.restore' : 'backups.create',
  'GET worlds': 'worlds.manage', 'POST worlds': 'worlds.manage', 'GET world/download': 'worlds.manage', 'POST world/upload': 'worlds.manage',
  'GET jobs': 'jobs.view', 'GET performance': 'account.any',
});
const security = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" };
const keyOf = hex => { if (!/^[0-9a-f]{64}$/.test(hex || '')) throw new Error('SITE_KEY_NOT_CONFIGURED'); return Buffer.from(hex, 'hex'); };

/** Same format as the Worker's seal(): json + "|" + HMAC-SHA256(key, "SITE\n" + json). */
export function openSeal(key, message) {
  const cut = typeof message === 'string' && message.length <= 4096 ? message.lastIndexOf('|') : -1;
  if (cut < 1 || !/^[0-9a-f]{64}$/.test(message.slice(cut + 1))) return null;
  const body = message.slice(0, cut), mac = createHmac('sha256', key).update('SITE\n' + body).digest();
  if (!timingSafeEqual(mac, Buffer.from(message.slice(cut + 1), 'hex'))) return null;
  try { const v = JSON.parse(body); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

// Four numbers. Never the raw report.
const performanceOf = s => ({ ok: true, at: s.observedAt ? Date.parse(s.observedAt) : null, ...Object.fromEntries(['tps', 'tick', 'heap', 'heapMax'].map(k => [k, s.metrics[k]])) });

export function createSiteServer({ key, data, readStatus = null, now = Date.now, log = () => {} }) {
  const secret = keyOf(key), seen = new Map();
  const fresh = nonce => {
    const t = now();
    for (const [n, until] of seen) if (until < t) seen.delete(n);
    if (seen.has(nonce)) return false;
    seen.set(nonce, t + 2 * WINDOW); return true;
  };
  return http.createServer(async (req, res) => {
    const send = (code, value) => { res.writeHead(code, { ...security, 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
    const upload = req.method === 'POST' && /\/(files|world)\/upload$/.test((req.url || '').split('?')[0]);
    const guard = upload ? null : setTimeout(() => { if (!req.complete) req.socket.destroy(); }, 15000);
    res.on('close', () => clearTimeout(guard));
    try {
      const signed = openSeal(secret, req.headers['x-site-request']);
      if (!signed || signed.method !== req.method || signed.target !== req.url || !Number.isSafeInteger(signed.ts) || Math.abs(now() - signed.ts) > WINDOW
        || !/^[0-9a-f]{32}$/.test(String(signed.n)) || !/^[\w:-]{1,64}$/.test(String(signed.actor)) || !fresh(signed.n)) return send(403, { error: 'SITE_REQUIRED' });
      const url = new URL(req.url, 'http://host'), route = url.pathname.startsWith(base) ? url.pathname.slice(base.length) : '';
      const needed = Object.hasOwn(NEEDS, `${req.method} ${route}`) ? NEEDS[`${req.method} ${route}`] : null;
      if (!needed) return send(404, { error: 'NOT_FOUND' });
      const holds = permission => signed.permission === permission ? null : 'NOT_ALLOWED';
      const refused = typeof needed === 'string' ? holds(needed) : null;
      if (refused) return send(403, { error: refused });
      if (req.method === 'POST') log({ actor: signed.actor, route, permission: signed.permission });
      if (route === 'jobs') return send(200, { job: data.job() });
      if (route === 'performance') return readStatus ? send(200, performanceOf(await readStatus())) : send(503, { error: 'COMMAND_FAILED' });
      // JSON bodies are covered by the signature; an upload is covered by its exact size and name.
      if (upload && String(signed.size) !== req.headers['content-length']) return send(403, { error: 'SITE_REQUIRED' });
      const mayBody = (raw, body) => createHash('sha256').update(raw).digest('hex') !== signed.sha ? 'SITE_REQUIRED' : typeof needed === 'function' ? holds(needed(body)) : null;
      if (!await dataRoutes({ req, res, url, route, data, send, security, mayWrite: () => null, mayDownload: () => null, mayBody })) send(404, { error: 'NOT_FOUND' });
    } catch { if (!res.headersSent) send(500, { error: 'REQUEST_FAILED' }); else res.end(); }
  });
}
