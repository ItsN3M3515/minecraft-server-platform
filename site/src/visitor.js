// What one request says about its visitor: cookies, browser, country and network.
// `visit` is { request, env, url, now }, made once per request in worker.js.
import { hmac } from './crypto.js';
import { invalidRequest } from './refused.js';

const LOOPBACK = ['127.0.0.1', 'localhost', '[::1]'];
const SECURE_COOKIES = {
  session: '__Host-session',
  state: '__Host-login',
  device: '__Host-device',
  check: '__Host-check',
  passkey: '__Host-passkey',
  flags: 'Path=/; HttpOnly; SameSite=Lax; Secure',
};
const PREVIEW_COOKIES = {
  session: 'session',
  state: 'login',
  device: 'device',
  check: 'check',
  passkey: 'passkey',
  flags: 'Path=/; HttpOnly; SameSite=Lax',
};

function cookiesFor(url) {
  if (url.protocol === 'https:') return SECURE_COOKIES;
  // Plain HTTP is only ever the local preview; anywhere else a login cookie must be Secure.
  if (LOOPBACK.includes(url.hostname)) return PREVIEW_COOKIES;
  throw invalidRequest();
}

export function readCookie({ request, url }, kind) {
  const start = cookiesFor(url)[kind] + '=';
  const all = (request.headers.get('cookie') || '').split(/;\s*/);
  return all.find(cookie => cookie.startsWith(start))?.slice(start.length) || '';
}

export function setCookie({ url }, kind, value, seconds) {
  const cookies = cookiesFor(url);
  return `${cookies[kind]}=${value}; ${cookies.flags}; Max-Age=${seconds}`;
}

export const forgetCookie = (visit, kind) => setCookie(visit, kind, '', 0);

const BROWSERS = [
  [/Edg/, 'Edge'],
  [/OPR\//, 'Opera'],
  [/Firefox\/|FxiOS/, 'Firefox'],
  [/Chrom(e|ium)\/|CriOS/, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const SYSTEMS = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'Mac'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

/** "Firefox on Linux": enough to recognise your own device, useless for tracking anyone. */
export function deviceName({ request }) {
  const agent = request.headers.get('user-agent') || '';
  const firstMatch = list => list.find(([pattern]) => pattern.test(agent))?.[1];
  const browser = firstMatch(BROWSERS);
  const system = firstMatch(SYSTEMS);
  if (browser && system) return `${browser} on ${system}`;
  return browser || system || 'Unknown device';
}

/** Cloudflare's guess, or null. It says XX when it doesn't know. */
export function country({ request }) {
  const code = request.headers.get('cf-ipcountry') || '';
  const isKnown = /^[A-Z]{2}$/.test(code) && code !== 'XX';
  return isKnown ? code : null;
}

/** Used only to count tries. Keyed, so the counter table does not reveal addresses. */
export async function visitorKey({ request, env }) {
  const address = request.headers.get('cf-connecting-ip') || 'unknown';
  return (await hmac(env.PASSWORD_PEPPER, 'ip:' + address)).slice(0, 32);
}
