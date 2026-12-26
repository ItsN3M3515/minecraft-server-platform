// The public site's entrance to the host. The site's Worker
// signs every request with a key only it and the host hold, and names the permission it
// checked. The host then looks the route up in its own table below, so a mistake in the
// Worker alone cannot open a door. Same data code as the owner panel; no pages, no
// power buttons (those stay on the site's signed action queue) and never a shell.
import http from 'node:http';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { dataRoutes } from './data-routes.mjs';

const SERVER_ADDRESS = '/api/servers/survival/';
const SIGNATURE_VALID_MS = 60000;
const SIGNATURE_CHARACTERS = 4096;
const REQUEST_ARRIVAL_MS = 15000;

// Kept in step with ROUTES in the Worker's src/relay.js.
export const NEEDS = Object.freeze({
  'GET console': 'console.view',
  'POST console': 'console.use',

  'GET players': 'players.manage',
  'POST players': 'players.manage',
  'GET skins': 'account.any',
  'GET pets': 'account.any',

  'GET files': 'files.read',
  'GET files/content': 'files.read',
  'GET files/download': 'files.read',
  'POST files/content': 'files.write',
  'POST files/action': 'files.write',
  'POST files/upload': 'files.write',

  'GET settings': 'settings.edit',
  'POST settings': 'settings.edit',
  'GET gamerules': 'settings.edit',
  'POST gamerules': 'settings.edit',

  'GET mods': 'mods.edit',
  'POST mods': 'mods.edit',
  'GET updates': 'mods.edit',
  'GET updates/plan': 'mods.edit',
  'POST updates': 'mods.edit',

  'GET backups': 'backups.view',
  'GET backups/diff': 'backups.view',
  'POST backups': body => body && 'id' in body ? 'backups.restore' : 'backups.create',

  'GET worlds': 'worlds.manage',
  'POST worlds': 'worlds.manage',
  'GET world/download': 'worlds.manage',
  'POST world/upload': 'worlds.manage',

  'GET jobs': 'jobs.view',
  'GET performance': 'account.any',
});

const SECURITY = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

export function createSiteServer({ key, data, readStatus = null, now = Date.now, log = () => {} }) {
  const site = {
    secret: keyBytes(key),
    isFirstUse: createNonceMemory(now),
    startedAt: now(),
    data,
    readStatus,
    now,
    log,
  };

  return http.createServer(async (req, res) => {
    const send = (code, value) => {
      res.writeHead(code, { ...SECURITY, 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    // Uploads may take hours; every other request has to arrive in full within the limit.
    if (!isUpload(req)) limitArrivalTime(req, res);

    try {
      await answer({ site, req, res, send });
    } catch {
      if (res.headersSent) res.end();
      else send(500, { error: 'REQUEST_FAILED' });
    }
  });
}

function keyBytes(hex) {
  if (!/^[0-9a-f]{64}$/.test(hex || '')) throw new Error('SITE_KEY_NOT_CONFIGURED');
  return Buffer.from(hex, 'hex');
}

/** Each signed request carries a one-use number, remembered for as long as its signature could be valid. */
function createNonceMemory(now) {
  const rememberedUntil = new Map();
  return nonce => {
    const time = now();
    for (const [old, until] of rememberedUntil) if (until < time) rememberedUntil.delete(old);
    if (rememberedUntil.has(nonce)) return false;
    rememberedUntil.set(nonce, time + 2 * SIGNATURE_VALID_MS);
    return true;
  };
}

function isUpload(req) {
  const pathname = (req.url || '').split('?')[0];
  return req.method === 'POST' && /\/(files|world)\/upload$/.test(pathname);
}

function limitArrivalTime(req, res) {
  const timer = setTimeout(() => { if (!req.complete) req.socket.destroy(); }, REQUEST_ARRIVAL_MS);
  res.on('close', () => clearTimeout(timer));
}

async function answer({ site, req, res, send }) {
  const signed = openSeal(site.secret, req.headers['x-site-request']);
  if (!signed || !isValidNow(signed, req, site)) return send(403, { error: 'SITE_REQUIRED' });

  const url = new URL(req.url, 'http://host');
  const route = url.pathname.startsWith(SERVER_ADDRESS) ? url.pathname.slice(SERVER_ADDRESS.length) : '';
  const name = `${req.method} ${route}`;
  if (!Object.hasOwn(NEEDS, name)) return send(404, { error: 'NOT_FOUND' });

  // One route needs its body to know the permission; mayBody below checks that one.
  const needed = NEEDS[name];
  const dependsOnBody = typeof needed === 'function';
  if (!dependsOnBody && signed.permission !== needed) return send(403, { error: 'NOT_ALLOWED' });
  if (req.method === 'POST') site.log({ actor: signed.actor, route, permission: signed.permission });

  if (route === 'jobs') return send(200, { job: site.data.job() });
  if (route === 'performance') return answerPerformance(site.readStatus, send);

  // JSON bodies are covered by the signature; an upload is covered by its exact size and name.
  if (isUpload(req) && String(signed.size) !== req.headers['content-length']) return send(403, { error: 'SITE_REQUIRED' });
  const mayBody = (raw, body) => {
    if (createHash('sha256').update(raw).digest('hex') !== signed.sha) return 'SITE_REQUIRED';
    if (dependsOnBody && signed.permission !== needed(body)) return 'NOT_ALLOWED';
    return null;
  };

  // The signature replaces the browser's proof of the owner panel.
  const allow = () => null;
  const { data } = site;
  const answered = await dataRoutes({ req, res, url, route, data, send, security: SECURITY, mayWrite: allow, mayDownload: allow, mayBody });
  if (!answered) send(404, { error: 'NOT_FOUND' });
}

/** Same format as the Worker's seal(): json + "|" + HMAC-SHA256(key, "SITE\n" + json). */
export function openSeal(key, message) {
  if (typeof message !== 'string' || message.length > SIGNATURE_CHARACTERS) return null;
  const separator = message.lastIndexOf('|');
  const json = message.slice(0, separator);
  const signature = message.slice(separator + 1);
  if (separator < 1 || !/^[0-9a-f]{64}$/.test(signature)) return null;

  const expected = createHmac('sha256', key).update('SITE\n' + json).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return null;

  try {
    const value = JSON.parse(json);
    const isObject = value && typeof value === 'object' && !Array.isArray(value);
    return isObject ? value : null;
  } catch {
    return null;
  }
}

function isValidNow(signed, req, { now, startedAt, isFirstUse }) {
  return signed.method === req.method
    && signed.target === req.url
    && Number.isSafeInteger(signed.ts)
    && Math.abs(now() - signed.ts) <= SIGNATURE_VALID_MS
    && signed.ts >= startedAt   // the used numbers from before a restart are forgotten
    && /^[0-9a-f]{32}$/.test(String(signed.n))
    && /^[\w:-]{1,64}$/.test(String(signed.actor))
    && isFirstUse(signed.n);   // last, because it uses the number up
}

async function answerPerformance(readStatus, send) {
  if (!readStatus) return send(503, { error: 'COMMAND_FAILED' });
  return send(200, performanceOf(await readStatus()));
}

// Four numbers. Never the raw report.
function performanceOf({ observedAt, metrics }) {
  const { tps, tick, heap, heapMax } = metrics;
  return { ok: true, at: observedAt ? Date.parse(observedAt) : null, tps, tick, heap, heapMax };
}
