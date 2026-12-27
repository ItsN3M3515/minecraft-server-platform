// Reads a request and refuses what isn't from this site's own pages or from a logged-in person.
import { permissionsOf, RANKS } from './permissions.js';
import { Refused, invalidRequest } from './refused.js';
import { isObject } from './input.js';
import { whoIs } from './sessions.js';

const JSON_TYPE = 'application/json';
export const SMALL_FORM = 64;
export const FORM = 4096;
export const PASSKEY_FORM = 8192;

export async function readText(request, longest) {
  if (Number(request.headers.get('content-length')) > longest) throw new Refused('INVALID_REQUEST', 413);
  const text = await request.text();
  if (text.length > longest) throw new Refused('INVALID_REQUEST', 413);
  return text;
}

async function readObject(request, longest) {
  const value = parse(await readText(request, longest));
  if (!isObject(value)) throw invalidRequest();
  return value;
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw invalidRequest();
  }
}

/** Only this site's own pages: another site can't send this origin, nor JSON without asking first. */
function requireOwnPage({ request, url }, type = JSON_TYPE) {
  const isOwn = request.headers.get('origin') === url.origin && request.headers.get('content-type') === type;
  if (!isOwn) throw new Refused('INVALID_REQUEST', 403);
}

/** A form sent by someone who isn't logged in yet. */
export async function readOwnForm(visit, longest = FORM) {
  requireOwnPage(visit);
  return readObject(visit.request, longest);
}

/** A change sent by a logged-in person. */
export async function readChange(visit, longest = FORM) {
  const user = await requireSender(visit);
  return { user, value: await readObject(visit.request, longest) };
}

/** The logged-in person, proven to have sent this from the site's own page. */
export async function requireSender(visit, type) {
  requireOwnPage(visit, type);
  const user = await requireLogin(visit);
  if (visit.request.headers.get('x-csrf') !== user.csrf) throw new Refused('INVALID_REQUEST', 403);
  return user;
}

export async function requireLogin(visit) {
  const user = await whoIs(visit);
  if (!user) throw new Refused('LOGIN_REQUIRED', 401);
  return user;
}

export async function requirePermission(visit, permission) {
  const user = await whoIs(visit);
  const held = await permissionsOf(visit.env, user?.id);
  if (held.has(permission)) return user;

  // Whoever may not manage ranks is not told that the page exists.
  if (permission === RANKS) throw new Refused('NOT_FOUND', 404);
  if (!user) throw new Refused('LOGIN_REQUIRED', 401);
  throw new Refused('NOT_ALLOWED', 403);
}
