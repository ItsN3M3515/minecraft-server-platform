// Sign-up, log-in and "is it still you?" with a username and password.
// The browser turns the password into `key` with a slow hash (PBKDF2, 600,000 rounds),
// so the password itself never travels.
import { randomHex, same, isKey, storedKey, newPassword } from './crypto.js';
import { Refused, invalidRequest, tooMany } from './refused.js';
import { limited, forgetTries } from './limits.js';
import { audit } from './activity.js';
import { exactly, cleanName, isUsername } from './input.js';
import { readCookie, deviceName, country, visitorKey } from './visitor.js';
import { openSession, requireConfirmed, markConfirmed, signOutOthers } from './sessions.js';
import { requireHuman } from './robot-check.js';
import { suspicions, hold, wrongKey, WRONG_WINDOW } from './checks.js';

const QUARTER_HOUR = 15 * 60000;
const HOUR = 3600000;
export const LONGEST_NAME = 40;

/** Gives the cookies to set. */
export async function signup(visit, value) {
  const { env, now } = visit;
  exactly(value, 'username', 'name', 'key', 'check');
  const name = cleanName(value.name, LONGEST_NAME);
  if (!isUsername(value.username) || !isKey(value.key)) throw invalidRequest();
  if (await limited(env, 'signup:' + await visitorKey(visit), now, 10, HOUR)) throw tooMany();
  await requireHuman(visit, value.check, 'signup');

  const id = 'p-' + randomHex(8);
  const [salt, hash] = await newPassword(env, value.key);
  const made = await env.DB.prepare('INSERT INTO people (id, name, created, username, password_salt, password_hash, password_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?3) ON CONFLICT DO NOTHING RETURNING id')
    .bind(id, name, now, value.username, salt, hash).first();
  if (!made) throw new Refused('USERNAME_TAKEN');

  await audit(env, now, { id, name }, 'web', 'sign up', `username ${value.username}`);
  return openSession(visit, id, 'signup');
}

/** Gives { cookies }, and `held: true` when the password was right but the login has to wait. */
export async function passwordLogin(visit, value) {
  const { env, now } = visit;
  exactly(value, 'username', 'key', 'check');
  if (!isUsername(value.username) || !isKey(value.key)) throw new Refused('WRONG_LOGIN', 403);

  const username = value.username.toLowerCase();
  const from = await visitorKey(visit);
  const triesHere = `login:${username}:${from}`;
  // Per name and place, so a stranger's wrong guesses do not lock a friend out; then wider nets.
  if (await limited(env, triesHere, now, 10, QUARTER_HOUR)) throw tooMany();
  if (await limited(env, 'login-from:' + from, now, 30, QUARTER_HOUR)) throw tooMany();
  if (await limited(env, 'login-to:' + username, now, 100, HOUR)) throw tooMany();
  await requireHuman(visit, value.check, 'login');

  const person = await env.DB.prepare('SELECT id, name, password_salt, password_hash FROM people WHERE username = ?').bind(value.username).first();
  const browser = readCookie(visit, 'device');
  const wrong = wrongKey(username, from);
  if (!await passwordFits(env, person, value.key)) {
    await limited(env, wrong, now, Infinity, WRONG_WINDOW);
    throw new Refused('WRONG_LOGIN', 403);
  }
  await forgetTries(env, triesHere);

  const why = await suspicions(env, now, person.id, { token: browser, country: country(visit), wrong });
  if (why.length) return { held: true, cookies: [await holdLogin(visit, person, why)] };
  return { cookies: await openSession(visit, person.id, 'password') };
}

async function holdLogin(visit, person, why) {
  const device = deviceName(visit);
  const from = country(visit);
  const cookie = await hold(visit, { person: person.id, device, country: from, why });
  await audit(visit.env, visit.now, person, 'web', 'suspicious login', `${why.join(', ')}: ${device}${from ? ', ' + from : ''}`);
  return cookie;
}

/** "Is it still you?" before a dangerous action. */
export async function confirmPassword(env, now, user, value) {
  exactly(value, 'key');
  if (!isKey(value.key)) throw invalidRequest();
  if (!user.password) throw new Refused('NO_PASSWORD');
  const tries = 'confirm:' + user.id;
  if (await limited(env, tries, now, 10, QUARTER_HOUR)) throw tooMany();

  const person = await env.DB.prepare('SELECT password_salt, password_hash FROM people WHERE id = ?').bind(user.id).first();
  if (!await passwordFits(env, person, value.key)) throw new Refused('WRONG_PASSWORD', 403);
  await env.DB.batch([
    markConfirmed(env, now, user),
    env.DB.prepare('DELETE FROM limits WHERE key = ?').bind(tries),
  ]);
}

/** Changes the password, or adds the first one. */
export async function setPassword(env, now, user, value) {
  exactly(value, 'op', 'username', 'key');
  if (!isKey(value.key) || !isUsername(value.username)) throw invalidRequest();
  requireConfirmed(user, now);
  // The browser mixes the username into the key, so the name is chosen once and then stays.
  if (user.username && value.username !== user.username) throw invalidRequest();

  const [salt, hash] = await newPassword(env, value.key);
  const saved = await env.DB.prepare('UPDATE OR IGNORE people SET username = ?2, password_salt = ?3, password_hash = ?4, password_at = ?5 WHERE id = ?1 AND (username IS NULL OR username = ?2) RETURNING id')
    .bind(user.id, value.username, salt, hash, now).first();
  if (!saved) throw new Refused('USERNAME_TAKEN');
  await signOutOthers(env, user);
  await audit(env, now, user, 'web', user.password ? 'password changed' : 'password added', 'other devices signed out');
}

async function passwordFits(env, person, key) {
  const hasPassword = Boolean(person?.password_hash);
  // An unknown name costs the same work as a wrong password.
  const salt = hasPassword ? person.password_salt : '0'.repeat(32);
  const expected = hasPassword ? person.password_hash : '0'.repeat(64);
  const isRight = same(await storedKey(env, salt, key), expected);
  return isRight && hasPassword;
}
