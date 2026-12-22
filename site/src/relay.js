// The full panel's pages, passed on to the host. The Worker checks the rank, writes the
// activity line, and signs the request; the host (entrance/site-service.mjs) checks
// the signature and its own copy of this table. Only these addresses exist. No shell.
import { seal, sha256, hex, randomHex } from './crypto.js';
import { audit, limited, Refused } from './actions.js';
import { serverState } from './facts.js';

export const BASE = '/api/servers/survival/';
const JOBS = ['mods.edit', 'backups.view', 'backups.create', 'backups.restore'];
// 'account.any' is any account: player names and heads are public.
const ANYONE = 'account.any';
export const ROUTES = Object.freeze({
  'GET console': 'console.view', 'POST console': 'console.use',
  'GET players': 'players.manage', 'POST players': 'players.manage', 'GET skins': 'account.any', 'GET pets': 'account.any',
  'GET files': 'files.read', 'GET files/content': 'files.read', 'GET files/download': 'files.read',
  'POST files/content': 'files.write', 'POST files/action': 'files.write', 'POST files/upload': 'files.write',
  'GET settings': 'settings.edit', 'POST settings': 'settings.edit', 'GET gamerules': 'settings.edit', 'POST gamerules': 'settings.edit',
  'GET mods': 'mods.edit', 'POST mods': 'mods.edit',
  'GET updates': 'mods.edit', 'GET updates/plan': 'mods.edit', 'POST updates': 'mods.edit',
  'GET backups': 'backups.view', 'GET backups/diff': 'backups.view', 'POST backups': body => body && 'id' in body ? 'backups.restore' : 'backups.create',
  'GET worlds': 'worlds.manage', 'POST worlds': 'worlds.manage', 'GET world/download': 'worlds.manage', 'POST world/upload': 'worlds.manage',
  'GET jobs': 'jobs.view', 'GET performance': 'account.any',});
const UPLOADS = ['files/upload', 'world/upload'], DOWNLOADS = ['files/download', 'world/download'];
/** These ask "is it still you?" when the last proof is over 15 minutes old. */
export const CONFIRM = new Set(['POST console', 'POST files/content', 'POST files/action', 'POST files/upload', 'POST worlds', 'POST world/upload']);
const MAX_JSON = 1200000, MAX_UPLOAD = 4 * 2 ** 30;

// What the activity list says. File contents and passwords never go in it.
const words = (...parts) => parts.filter(p => ['string', 'number', 'boolean'].includes(typeof p)).join(' ');
const SAY = {
  console: ['console command', b => b.text], players: ['players', b => words(b.action, b.name)],
  'files/content': ['file saved', b => b.path], 'files/action': ['files', b => words(b.action, b.path, b.name)],
  settings: ['settings', b => b.values && typeof b.values === 'object' ? Object.entries(b.values).map(([k, v]) => /pass|secret|token|seed/i.test(k) ? k : `${k}=${v}`).join(', ') : ''],
  gamerules: ['game rule', b => words(b.name, b.value)], mods: ['mods', b => 'slug' in b ? words('install', b.slug) : words(b.enabled ? 'turn on' : 'turn off', b.file)],
  updates: ['updates', b => 'auto' in b ? words('turn', b.auto ? 'on' : 'off', 'automatic updates') : 'update now'],
  backups: ['backup', b => 'id' in b ? words(b.full === true ? 'restore world, mods and version' : 'restore', b.id) : words('make', b.label)], worlds: ['worlds', b => 'title' in b ? words('add', b.title) : words('switch to', b.name)],
};
const clean = v => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ');

export function relayRoute(method, pathname) {
  const name = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : '', key = `${method} ${name}`;
  return Object.hasOwn(ROUTES, key) ? { name, key, needs: ROUTES[key], upload: UPLOADS.includes(name), download: DOWNLOADS.includes(name) } : null;
}

/** The caller has checked the login and, for changes, the origin and csrf value. */
export async function relay({ request, env, url, now, route, user, held, confirmed, headers }) {
  const { name, key, upload, download } = route, write = request.method === 'POST';
  let raw = null, body = null, size;
  if (upload) {
    size = Number(request.headers.get('content-length'));
    if (!request.headers.get('content-length') || !Number.isSafeInteger(size) || size < 0) throw new Refused('INVALID_REQUEST', 411);
    if (size > MAX_UPLOAD) throw new Refused('UPLOAD_LIMIT', 413);
  } else if (write) {
    if (Number(request.headers.get('content-length')) > MAX_JSON) throw new Refused('INVALID_REQUEST', 413);
    raw = new Uint8Array(await request.arrayBuffer());
    if (raw.length > MAX_JSON) throw new Refused('INVALID_REQUEST', 413);
    try { body = JSON.parse(new TextDecoder().decode(raw)); } catch {}
    if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new Refused('INVALID_REQUEST', 400);
  }
  const permission = typeof route.needs === 'function' ? route.needs(body) : route.needs;
  if (!(permission === ANYONE || (permission === 'jobs.view' ? JOBS.some(p => held.has(p)) : held.has(permission)))) throw new Refused('NOT_ALLOWED', 403);
  // Undoing an update changes the mods too.
  if (permission === 'backups.restore' && body.full && !held.has('mods.edit')) throw new Refused('NOT_ALLOWED', 403);
  if (CONFIRM.has(key) || permission === 'backups.restore') confirmed();
  const server = await serverState(env, now);
  if (server.host !== 'awake' || !(env.HOST || env.HOST_ORIGIN)) throw new Refused(server.host === 'asleep' ? 'HOST_ASLEEP' : 'HOST_SILENT', 503);
  if (write || download) {
    if (await limited(env, 'relay:' + user.id, now, 300)) throw new Refused('TOO_MANY', 429);
    const q = k => url.searchParams.get(k) ?? '';
    const [event, detail] = upload ? ['upload', words(q('path'), q('name'))] : download ? ['download', name === 'world/download' ? 'the world' : q('path')] : [SAY[name][0], SAY[name][1](body)];
    await audit(env, now, user, 'web', event, clean(detail));   // before sending, so nothing happens unrecorded
  }
  const target = url.pathname + url.search;
  const signed = await seal(env.SITE_KEY, 'SITE', { n: randomHex(16), ts: now, actor: user.id, permission, method: request.method, target,
    ...(raw ? { sha: hex(await crypto.subtle.digest('SHA-256', raw)) } : {}), ...(upload ? { size } : {}) });
  // The time limit is for the answer to begin; a long download may take as long as it needs.
  const stop = new AbortController(), timer = upload ? null : setTimeout(() => stop.abort(), name.startsWith('backups') || name === 'updates/plan' ? 65000 : 30000);
  let answer;
  try {
    // HOST_ORIGIN is the entrance on this same machine (server/app.mjs), only reachable from here.
    const go = env.HOST ? (path, init) => env.HOST.fetch('http://host' + path, init) : (path, init) => fetch(env.HOST_ORIGIN + path, init);
    answer = await go(target, { method: request.method, redirect: 'manual', signal: stop.signal,
      headers: { 'x-site-request': signed, ...(write ? { 'content-type': upload ? 'application/octet-stream' : 'application/json' } : {}), ...(upload ? { 'content-length': String(size) } : {}) },
      ...(upload ? { body: fixed(request.body, size), duplex: 'half' } : raw ? { body: raw } : {}) });
  } catch { throw new Refused(write ? 'HOST_UNSURE' : 'HOST_SILENT', 503); } finally { clearTimeout(timer); }
  const type = (answer.headers.get('content-type') || '').split(';')[0];
  const file = download && answer.status === 200 && type === 'application/octet-stream';
  // Anything else is a tunnel's error page, or the host refusing the signature: neither is for the reader.
  if (!file && (type !== 'application/json' || (answer.status === 403 && (await answer.clone().text()).includes('SITE_REQUIRED')))) {
    console.error('The host gave an unexpected answer', answer.status, type);
    throw new Refused(write ? 'HOST_UNSURE' : 'HOST_SILENT', 502);
  }
  const out = { ...headers, 'content-type': type };
  if (file) {
    const named = /filename="([A-Za-z0-9._-]{1,120})"/.exec(answer.headers.get('content-disposition') || '')?.[1] || 'download';
    out['content-disposition'] = `attachment; filename="${named}"`;
    if (/^\d+$/.test(answer.headers.get('content-length') || '')) out['content-length'] = answer.headers.get('content-length');
  }
  return new Response(answer.body, { status: answer.status, headers: out });
}
// Some platforms only send a stream's length along when it is promised this way; the host insists on one.
const fixed = (stream, size) => typeof FixedLengthStream === 'function' ? (stream ?? new Blob([]).stream()).pipeThrough(new FixedLengthStream(size)) : stream;
