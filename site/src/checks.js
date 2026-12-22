// Extra checks only for suspicious logins: new device, new country,
// impossible travel, repeated wrong passwords. Discord, a passkey or an authenticator code proves it; otherwise the owner or a co-owner decides.
import { sha256, randomHex, isKey } from './crypto.js';
import { Refused } from './actions.js';

const HOUR = 3600000, QUARTER_YEAR = 90 * 86400000;
export const WAIT = 24 * HOUR;
/** No flight between two countries' airports, door to door, is faster than this. */
const TRAVEL = 3 * HOUR;
export const WRONG = 5;
export const WRONG_WINDOW = HOUR;
const YEAR = 365 * 86400;

// Per name and place. Wrong tries elsewhere don't make a friend's own browser suspicious: a stranger could do that on purpose.
export const wrongKey = (username, from) => `wrong:${username.toLowerCase()}:${from}`;

/** What is odd about this login, as short words; nothing means go ahead. */
export async function suspicions(env, now, person, { token, country, wrong }) {
  const [devices, logins, tries] = (await env.DB.batch([
    env.DB.prepare('SELECT hash FROM devices WHERE person = ?').bind(person),
    env.DB.prepare('SELECT at, country FROM logins WHERE person = ? AND at > ? ORDER BY id DESC').bind(person, now - QUARTER_YEAR),
    env.DB.prepare('SELECT count FROM limits WHERE key = ? AND resets > ?').bind(wrong, now),
  ])).map(r => r.results);
  const mine = isKey(token) ? await sha256(token) : null, last = logins[0];
  return [
    // The very first login has nothing to be compared with.
    devices.length && !devices.some(d => d.hash === mine) && 'new device',
    last && !logins.some(l => l.country === country) && 'new country',
    last && last.country && country && last.country !== country && now - last.at < TRAVEL && 'impossible travel',
    tries[0]?.count >= WRONG && 'repeated wrong passwords',
  ].filter(Boolean);
}

/** Statements that remember this browser for this person. */
export function rememberDevice(env, now, person, hash, session) {
  return [
    env.DB.prepare('INSERT INTO devices (hash, person, created, seen, session) VALUES (?1, ?2, ?3, ?3, ?4) ON CONFLICT DO UPDATE SET seen = ?3, session = ?4').bind(hash, person, now, session),
    env.DB.prepare('DELETE FROM devices WHERE person = ?1 AND hash NOT IN (SELECT hash FROM devices WHERE person = ?1 ORDER BY seen DESC LIMIT 20)').bind(person),
  ];
}
export const deviceCookie = (c, token) => `${c.device}=${token}; ${c.flags}; Max-Age=${YEAR}`;

/** The password was right, but this login has to wait. Gives the cookie that only this browser holds. */
export async function hold(env, now, c, old, { person, device, country, why }) {
  await env.DB.prepare('DELETE FROM checks WHERE hash = ? OR expires < ?').bind(await sha256(old), now).run();
  const token = randomHex(32);
  const made = await env.DB.prepare(`INSERT INTO checks (id, hash, person, created, expires, device, country, why) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
    WHERE (SELECT COUNT(*) FROM checks WHERE person = ?3) < 5 RETURNING id`)
    .bind(randomHex(8), await sha256(token), person, now, now + WAIT, device, country, why.join(', ')).first();
  if (!made) throw new Refused('TOO_MANY', 429);
  return `${c.check}=${token}; ${c.flags}; Max-Age=${WAIT / 1000}`;
}
/** The waiting login of this browser, or null. */
export async function waiting(env, now, token) {
  if (!isKey(token)) return null;
  return env.DB.prepare(`SELECT c.id, c.person, c.approved, EXISTS (SELECT 1 FROM identities i WHERE i.person = c.person AND i.provider = 'discord') AS discord,
    EXISTS (SELECT 1 FROM passkeys k WHERE k.person = c.person) AS passkey, EXISTS (SELECT 1 FROM authenticators a WHERE a.person = c.person AND a.ready = 1) AS authenticator
    FROM checks c WHERE c.hash = ? AND c.expires > ?`).bind(await sha256(token), now).first();
}
/** Uses it up: one approval opens one login. */
export const take = (env, now, id, approvedOnly) => env.DB.prepare(`DELETE FROM checks WHERE id = ? AND expires > ? ${approvedOnly ? 'AND approved = 1' : ''} RETURNING person`).bind(id, now).first();
export const listWaiting = env => env.DB.prepare(`SELECT c.id, c.person, c.created, c.expires, c.device, c.country, c.why FROM checks c WHERE c.approved = 0 ORDER BY c.created DESC LIMIT 50`);
