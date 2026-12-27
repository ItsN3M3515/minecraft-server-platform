// Open logins, and the browsers a person is known by.
import { OWNS, ownerDiscord } from './permissions.js';
import { sha256, randomHex, isKey } from './crypto.js';
import { Refused, invalidRequest } from './refused.js';
import { exactly } from './input.js';
import { readCookie, setCookie, forgetCookie, deviceName, country, visitorKey } from './visitor.js';

const HOUR = 3600000;
const WEEK = 7 * 24 * HOUR;
const YEAR_SECONDS = 365 * 86400;
const DEVICES_KEPT = 20;
/** Dangerous actions need proof of identity at most this old. */
export const CONFIRMED = 15 * 60000;

/** The logged-in person of this request, or null. */
export async function whoIs(visit) {
  const { env, now } = visit;
  ownerDiscord(env);
  const token = readCookie(visit, 'session');
  if (!isKey(token)) return null;

  const hash = await sha256(token);
  const row = await env.DB.prepare(`SELECT p.id, p.name, p.username, p.password_hash IS NOT NULL AS password, r.name AS role,
      s.id AS session, s.seen, s.verified, ${OWNS('p.id')} AS owner,
      (SELECT name FROM players WHERE person = p.id) AS player,
      EXISTS (SELECT 1 FROM passkeys WHERE person = p.id) AS passkey
    FROM sessions s JOIN people p ON p.id = s.person LEFT JOIN roles r ON r.id = p.role_id
    WHERE s.hash = ?1 AND s.expires > ?2`).bind(hash, now).first();
  if (!row) return null;

  if (now - row.seen > HOUR) await env.DB.prepare('UPDATE sessions SET seen = ? WHERE hash = ?').bind(now, hash).run();
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    password: !!row.password,
    passkey: !!row.passkey,
    owner: !!row.owner,
    player: row.player,
    rank: row.owner ? 'Owner' : row.role || 'Visitor',
    hash,
    session: row.session,
    verified: row.verified,
    // The page gets this value and must send it back; another site can't read it.
    csrf: await sha256('csrf:' + token),
  };
}

export function requireConfirmed(user, now) {
  if (now - user.verified > CONFIRMED) throw new Refused('CONFIRM_REQUIRED', 403);
}

/** The statement that notes this login proved who it is just now. */
export const markConfirmed = (env, now, user) => env.DB.prepare('UPDATE sessions SET verified = ? WHERE hash = ?').bind(now, user.hash);

/** Logs this browser in as `person`. Gives the cookies to set. */
export async function openSession(visit, person, how) {
  const { env, now } = visit;
  const knownBrowser = readCookie(visit, 'device');
  const browser = isKey(knownBrowser) ? knownBrowser : randomHex(32);
  const token = randomHex(32);
  const session = randomHex(8);
  const device = deviceName(visit);
  const from = country(visit);

  await env.DB.batch([
    // This browser's earlier login ends here, whoever it belonged to.
    env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(await sha256(readCookie(visit, 'session'))),
    env.DB.prepare('INSERT INTO sessions (hash, id, person, created, seen, verified, expires, device, country) VALUES (?1, ?2, ?3, ?4, ?4, ?4, ?5, ?6, ?7)')
      .bind(await sha256(token), session, person, now, now + WEEK, device, from),
    env.DB.prepare('INSERT INTO logins (person, at, how, device, country, session) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(person, now, how, device, from, session),
    env.DB.prepare('UPDATE people SET last_login = ? WHERE id = ?').bind(now, person),
    ...rememberDevice(env, now, { person, session, hash: await sha256(browser) }),
    // Let in, so earlier wrong passwords from this place no longer count.
    env.DB.prepare("DELETE FROM limits WHERE key = 'wrong:' || (SELECT lower(username) FROM people WHERE id = ?) || ':' || ?")
      .bind(person, await visitorKey(visit)),
  ]);

  return [
    setCookie(visit, 'session', token, WEEK / 1000),
    setCookie(visit, 'device', browser, YEAR_SECONDS),
    forgetCookie(visit, 'check'),
  ];
}

/** A browser that was already logged in before browsers were remembered. Gives its cookie, or nothing. */
export async function adoptDevice(visit, user) {
  if (readCookie(visit, 'device')) return [];
  const browser = randomHex(32);
  await visit.env.DB.batch(rememberDevice(visit.env, visit.now, { person: user.id, session: user.session, hash: await sha256(browser) }));
  return [setCookie(visit, 'device', browser, YEAR_SECONDS)];
}

/** The statements that remember this browser for this person. */
function rememberDevice(env, now, { person, session, hash }) {
  return [
    env.DB.prepare('INSERT INTO devices (hash, person, created, seen, session) VALUES (?1, ?2, ?3, ?3, ?4) ON CONFLICT DO UPDATE SET seen = ?3, session = ?4')
      .bind(hash, person, now, session),
    env.DB.prepare(`DELETE FROM devices WHERE person = ?1 AND hash NOT IN (SELECT hash FROM devices WHERE person = ?1 ORDER BY seen DESC LIMIT ${DEVICES_KEPT})`)
      .bind(person),
  ];
}

/** Signed out from elsewhere means not trusted any more: that browser is checked again next time. */
export async function signOutOthers(env, user) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE person = ? AND hash <> ?').bind(user.id, user.hash),
    env.DB.prepare('DELETE FROM devices WHERE person = ? AND session IS NOT ?').bind(user.id, user.session),
    env.DB.prepare('DELETE FROM checks WHERE person = ?').bind(user.id),
  ]);
}

/** One other device, picked on the account page. */
export async function signOutDevice(env, now, user, value) {
  exactly(value, 'op', 'device');
  if (typeof value.device !== 'string') throw invalidRequest();
  const gone = await env.DB.prepare('DELETE FROM sessions WHERE person = ? AND id = ? AND hash <> ? RETURNING device').bind(user.id, value.device, user.hash).first();
  if (!gone) throw new Refused('NOT_FOUND', 404);
  await env.DB.prepare('DELETE FROM devices WHERE person = ? AND session = ?').bind(user.id, value.device).run();
}

export async function signOut(env, user) {
  await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(user.hash).run();
}
