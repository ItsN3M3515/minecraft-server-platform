// The full panel's pages, passed on to the host. The Worker checks the rank, writes the
// activity line, and signs the request; the host (entrance/site-service.mjs) checks
// the signature and its own copy of this table. Only these addresses exist. No shell.
import { permissionsOf } from './permissions.js';
import { Refused, invalidRequest, tooMany } from './refused.js';
import { limited } from './limits.js';
import { audit } from './activity.js';
import { isObject } from './input.js';
import { requireConfirmed } from './sessions.js';
import { serverState } from './facts.js';
import { describeRelay } from './relay-words.js';
import { askHost } from './host-request.js';

const BASE = '/api/servers/survival/';
// Any account: player names and heads are public.
const ANYONE = 'account.any';
// Whoever may start one of these jobs may see how it is going.
const JOBS = 'jobs.view';
const JOB_PERMISSIONS = ['mods.edit', 'backups.view', 'backups.create', 'backups.restore'];

export const ROUTES = Object.freeze({
  'GET console': 'console.view',
  'POST console': 'console.use',

  'GET players': 'players.manage',
  'POST players': 'players.manage',
  'GET skins': ANYONE,
  'GET pets': ANYONE,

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

  'GET jobs': JOBS,
  'GET performance': ANYONE,
});
const UPLOADS = ['files/upload', 'world/upload'];
const DOWNLOADS = ['files/download', 'world/download'];

/** These ask "is it still you?" when the last proof is over 15 minutes old. */
export const CONFIRM = new Set([
  'POST console',
  'POST files/content',
  'POST files/action',
  'POST files/upload',
  'POST worlds',
  'POST world/upload',
]);

const MAX_JSON = 1200000;
const MAX_UPLOAD = 4 * 2 ** 30;
const RELAYED_PER_WINDOW = 300;

export function relayRoute(method, pathname) {
  if (!pathname.startsWith(BASE)) return null;
  const name = pathname.slice(BASE.length);
  const key = `${method} ${name}`;
  if (!Object.hasOwn(ROUTES, key)) return null;
  return {
    name,
    key,
    needs: ROUTES[key],
    isChange: method === 'POST',
    isUpload: UPLOADS.includes(name),
    isDownload: DOWNLOADS.includes(name),
  };
}

/** The caller has checked the login and, for changes, the origin and csrf value. */
export async function relay(visit, route, user) {
  const { request, env, now } = visit;
  const sent = await readSent(request, route);
  const held = await permissionsOf(env, user.id);
  const permission = typeof route.needs === 'function' ? route.needs(sent.body) : route.needs;
  if (!mayUse(held, permission, sent.body)) throw new Refused('NOT_ALLOWED', 403);
  if (CONFIRM.has(route.key) || permission === 'backups.restore') requireConfirmed(user, now);
  await requireHost(env, now);

  if (route.isChange || route.isDownload) {
    if (await limited(env, 'relay:' + user.id, now, RELAYED_PER_WINDOW)) throw tooMany();
    const { event, detail } = describeRelay(visit.url, route, sent.body);
    await audit(env, now, user, 'web', event, detail);   // before sending, so nothing happens unrecorded
  }
  return askHost(visit, route, { actor: user.id, permission, raw: sent.raw, size: sent.size });
}

/** An upload streams through, so only its size is read here. */
async function readSent(request, route) {
  if (route.isUpload) return { size: uploadSize(request) };
  if (!route.isChange) return {};

  if (Number(request.headers.get('content-length')) > MAX_JSON) throw new Refused('INVALID_REQUEST', 413);
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.length > MAX_JSON) throw new Refused('INVALID_REQUEST', 413);
  const body = parse(raw);
  if (!isObject(body)) throw invalidRequest();
  return { raw, body };
}

function uploadSize(request) {
  const length = request.headers.get('content-length');
  const size = Number(length);
  if (!length || !Number.isSafeInteger(size) || size < 0) throw new Refused('INVALID_REQUEST', 411);
  if (size > MAX_UPLOAD) throw new Refused('UPLOAD_LIMIT', 413);
  return size;
}

function parse(raw) {
  try {
    return JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return null;
  }
}

function mayUse(held, permission, body) {
  if (permission === ANYONE) return true;
  if (permission === JOBS) return JOB_PERMISSIONS.some(one => held.has(one));
  // Undoing an update changes the mods too.
  if (permission === 'backups.restore' && body.full && !held.has('mods.edit')) return false;
  return held.has(permission);
}

async function requireHost(env, now) {
  const { host } = await serverState(env, now);
  const hasConnection = env.HOST || env.HOST_ORIGIN;
  if (host === 'awake' && hasConnection) return;
  throw new Refused(host === 'asleep' ? 'HOST_ASLEEP' : 'HOST_SILENT', 503);
}
