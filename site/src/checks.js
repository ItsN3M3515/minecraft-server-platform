// Extra checks only for suspicious logins: new device, new country,
// impossible travel, repeated wrong passwords. Discord, a passkey or an authenticator code proves it;
// otherwise the owner or a co-owner decides.
import { sha256, randomHex, isKey } from './crypto.js';
import { Refused, tooMany } from './refused.js';
import { audit } from './activity.js';
import { exactly } from './input.js';
import { readCookie, setCookie } from './visitor.js';
import { openSession } from './sessions.js';
import { useCode } from './authenticator.js';

const HOUR = 3600000;
const LOGINS_COMPARED = 90 * 24 * HOUR;
const WAIT = 24 * HOUR;
const WAITING_PER_PERSON = 5;
/** No flight between two countries' airports, door to door, is faster than this. */
const SHORTEST_TRAVEL = 3 * HOUR;
const WRONG = 5;
export const WRONG_WINDOW = HOUR;

// Per name and place. Wrong tries elsewhere don't make a friend's own browser suspicious: a stranger could do that on purpose.
export const wrongKey = (username, from) => `wrong:${username.toLowerCase()}:${from}`;

/** What is odd about this login, as short words; nothing means go ahead. */
export async function suspicions(env, now, person, { token, country, wrong }) {
  const [devices, logins, tries] = (await env.DB.batch([
    env.DB.prepare('SELECT hash FROM devices WHERE person = ?').bind(person),
    env.DB.prepare('SELECT at, country FROM logins WHERE person = ? AND at > ? ORDER BY id DESC').bind(person, now - LOGINS_COMPARED),
    env.DB.prepare('SELECT count FROM limits WHERE key = ? AND resets > ?').bind(wrong, now),
  ])).map(answer => answer.results);

  const thisDevice = isKey(token) ? await sha256(token) : null;
  const last = logins[0];
  // The very first login has nothing to be compared with.
  const isNewDevice = devices.length > 0 && !devices.some(device => device.hash === thisDevice);
  const isNewCountry = last && !logins.some(login => login.country === country);
  const changedCountry = last?.country && country && last.country !== country;
  const isImpossibleTravel = changedCountry && now - last.at < SHORTEST_TRAVEL;

  const found = [];
  if (isNewDevice) found.push('new device');
  if (isNewCountry) found.push('new country');
  if (isImpossibleTravel) found.push('impossible travel');
  if (tries[0]?.count >= WRONG) found.push('repeated wrong passwords');
  return found;
}

/** The password was right, but this login has to wait. Gives the cookie that only this browser holds. */
export async function hold(visit, { person, device, country, why }) {
  const { env, now } = visit;
  const earlier = await sha256(readCookie(visit, 'check'));
  await env.DB.prepare('DELETE FROM checks WHERE hash = ? OR expires < ?').bind(earlier, now).run();

  const token = randomHex(32);
  const made = await env.DB.prepare(`INSERT INTO checks (id, hash, person, created, expires, device, country, why) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
    WHERE (SELECT COUNT(*) FROM checks WHERE person = ?3) < ${WAITING_PER_PERSON} RETURNING id`)
    .bind(randomHex(8), await sha256(token), person, now, now + WAIT, device, country, why.join(', ')).first();
  if (!made) throw tooMany();
  return setCookie(visit, 'check', token, WAIT / 1000);
}

/** The waiting login of this browser, or null. */
export async function waitingLogin(visit) {
  const token = readCookie(visit, 'check');
  if (!isKey(token)) return null;
  return visit.env.DB.prepare(`SELECT c.id, c.person, c.approved,
      EXISTS (SELECT 1 FROM identities i WHERE i.person = c.person AND i.provider = 'discord') AS discord,
      EXISTS (SELECT 1 FROM passkeys k WHERE k.person = c.person) AS passkey,
      EXISTS (SELECT 1 FROM authenticators a WHERE a.person = c.person AND a.ready = 1) AS authenticator
    FROM checks c WHERE c.hash = ? AND c.expires > ?`).bind(await sha256(token), visit.now).first();
}

/** Uses a waiting login up: one proof opens one login. Gives its person, or null when it is gone. */
export const takeWaiting = ({ env, now }, id) =>
  env.DB.prepare('DELETE FROM checks WHERE id = ? AND expires > ? RETURNING person').bind(id, now).first();

const takeApproved = ({ env, now }, id) =>
  env.DB.prepare('DELETE FROM checks WHERE id = ? AND expires > ? AND approved = 1 RETURNING person').bind(id, now).first();

/** The page of a waiting login asks this. Once approved, it opens the login. */
export async function heldLogin(visit) {
  const held = await waitingLogin(visit);
  if (!held) return { state: 'gone' };
  if (!held.approved) return { state: 'waiting', discord: !!held.discord, passkey: !!held.passkey, authenticator: !!held.authenticator };

  const taken = await takeApproved(visit, held.id);
  if (!taken) return { state: 'gone' };
  return { state: 'open', cookies: await openSession(visit, taken.person, 'password') };
}

/** The code of an authenticator app lets this browser's waiting login in. */
export async function codeLogin(visit, value) {
  const { env, now } = visit;
  exactly(value, 'code');
  const held = await waitingLogin(visit);
  if (!held) throw new Refused('LOGIN_GONE', 404);
  await useCode(env, now, { person: held.person, code: value.code, ready: 1 });
  const taken = await takeWaiting(visit, held.id);
  if (!taken) throw new Refused('LOGIN_GONE', 404);

  const person = await env.DB.prepare('SELECT id, name FROM people WHERE id = ?').bind(taken.person).first();
  await audit(env, now, person, 'web', 'login verified', 'with an authenticator app');
  return openSession(visit, taken.person, 'password');
}

/** The statement that lists every login waiting for a decision. */
export const listWaiting = env => env.DB.prepare(`SELECT c.id, c.person, c.created, c.expires, c.device, c.country, c.why FROM checks c WHERE c.approved = 0 ORDER BY c.created DESC LIMIT 50`);
