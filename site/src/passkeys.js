// Passkeys: adding one, removing one, and logging in or confirming with one.
// The question travels in a sealed cookie, so asking costs no database write; answering uses it up.
import { seal, unseal } from './crypto.js';
import { Refused, invalidRequest, tooMany } from './refused.js';
import { limited } from './limits.js';
import { audit } from './activity.js';
import { exactly } from './input.js';
import { readCookie, setCookie, deviceName, visitorKey } from './visitor.js';
import { openSession, requireConfirmed, markConfirmed, signOutOthers } from './sessions.js';
import { waitingLogin, takeWaiting } from './checks.js';
import { newPasskey, passkeyFits, b64url, ALGORITHMS } from './webauthn.js';

const PASSKEYS_PER_PERSON = 10;
const ANSWER_WITHIN = 5 * 60000;
const QUARTER_HOUR = 15 * 60000;
const failed = () => new Refused('PASSKEY_FAILED', 403);

/** `user` is null for a login: the device itself then offers the passkeys it has for this site. */
export async function passkeyQuestion(visit, user, value) {
  const { env, url, now } = visit;
  exactly(value, 'for');
  const why = value.for;
  const allowed = user ? ['add', 'confirm'] : ['login'];
  if (!allowed.includes(why)) throw invalidRequest();

  const passkeys = user ? await passkeyIds(env, user) : [];
  if (why === 'add') {
    requireConfirmed(user, now);
    if (passkeys.length >= PASSKEYS_PER_PERSON) throw new Refused('PASSKEYS_FULL');
  }
  if (why === 'confirm' && !passkeys.length) throw new Refused('NOT_FOUND', 404);

  const challenge = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const note = await seal(env.PASSWORD_PEPPER, 'PASSKEY', { challenge, why, session: user?.session ?? null, until: now + ANSWER_WITHIN });
  return {
    cookies: [setCookie(visit, 'passkey', btoa(note), ANSWER_WITHIN / 1000)],
    question: { challenge, site: url.hostname, passkeys, ...(why === 'add' ? newPasskeyDetails(user) : {}) },
  };
}

async function passkeyIds(env, user) {
  const { results } = await env.DB.prepare('SELECT id FROM passkeys WHERE person = ?').bind(user.id).all();
  return results.map(row => row.id);
}

const newPasskeyDetails = user => ({
  algorithms: ALGORITHMS,
  person: {
    id: b64url(new TextEncoder().encode(user.id)),
    name: user.username || user.name,
    shown: user.name,
  },
});

/** A passkey is the device and its finger, face or PIN together, so this login is not held. */
export async function passkeyLogin(visit, value) {
  if (await limited(visit.env, 'passkey-from:' + await visitorKey(visit), visit.now, 30, QUARTER_HOUR)) throw tooMany();
  const person = await provenPerson(visit, 'login', null, value);

  const held = await waitingLogin(visit);
  if (held?.person === person) await takeWaiting(visit, held.id);
  return openSession(visit, person, 'passkey');
}

export async function passkeyConfirm(visit, user, value) {
  await provenPerson(visit, 'confirm', user, value);
  await markConfirmed(visit.env, visit.now, user).run();
}

/** Whose passkey answered. Every failure looks the same from outside. */
async function provenPerson(visit, why, user, value) {
  const { env, url, now } = visit;
  exactly(value, 'id', 'client', 'auth', 'signature');
  const challenge = await useQuestion(visit, why, user);

  const passkey = await findPasskey(env, value.id);
  const mayAnswer = passkey && (!user || passkey.person === user.id);
  if (!mayAnswer) throw failed();
  const answer = await passkeyFits(url, challenge, value, passkey);
  if (!answer) throw failed();

  // A counter that stands still or goes back means a copied security key. Phones always say 0.
  const used = await env.DB.prepare('UPDATE passkeys SET count = ?2, used = ?3 WHERE id = ?1 AND (count < ?2 OR (count = 0 AND ?2 = 0)) RETURNING person')
    .bind(passkey.id, answer.count, now).first();
  if (!used) throw failed();
  return used.person;
}

async function findPasskey(env, id) {
  if (typeof id !== 'string') return null;
  return env.DB.prepare('SELECT id, person, key, alg FROM passkeys WHERE id = ?').bind(id).first();
}

/** The question this browser was asked, for this reason and this login. */
async function useQuestion(visit, why, user) {
  const { env, now } = visit;
  const note = await readQuestion(visit);
  const isCurrent = note && note.why === why && note.until >= now;
  const isSameLogin = isCurrent && note.session === (user?.session ?? null);
  if (!isSameLogin) throw failed();

  // Used up, right or wrong, so an answer seen once is worth nothing.
  if (await limited(env, 'asked:' + note.challenge, now, 1, ANSWER_WITHIN)) throw failed();
  return note.challenge;
}

async function readQuestion(visit) {
  try {
    return await unseal(visit.env.PASSWORD_PEPPER, 'PASSKEY', atob(readCookie(visit, 'passkey')));
  } catch {
    return null;
  }
}

export async function passkeyAdd(visit, user, value) {
  const { env, url, now } = visit;
  exactly(value, 'id', 'client', 'auth', 'key', 'alg');
  requireConfirmed(user, now);
  const challenge = await useQuestion(visit, 'add', user);
  const passkey = await newPasskey(url, challenge, value);
  const name = deviceName(visit);

  const added = await env.DB.prepare(`INSERT INTO passkeys (id, person, key, alg, count, name, created) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
    WHERE (SELECT COUNT(*) FROM passkeys WHERE person = ?2) < ${PASSKEYS_PER_PERSON} ON CONFLICT DO NOTHING RETURNING id`)
    .bind(passkey.id, user.id, passkey.key, passkey.alg, passkey.count, name, now).first();
  if (!added) throw failed();
  await audit(env, now, user, 'web', 'passkey added', name);
}

export async function removePasskey(env, now, user, value) {
  exactly(value, 'op', 'passkey');
  if (typeof value.passkey !== 'string') throw invalidRequest();
  requireConfirmed(user, now);

  const gone = await env.DB.prepare('DELETE FROM passkeys WHERE person = ? AND id = ? RETURNING name').bind(user.id, value.passkey).first();
  if (!gone) throw new Refused('NOT_FOUND', 404);
  await signOutOthers(env, user);
  await audit(env, now, user, 'web', 'passkey removed', `${gone.name}, other devices signed out`);
}
