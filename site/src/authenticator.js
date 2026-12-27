// Authenticator app codes (TOTP, RFC 6238): connecting an app and using its codes.
import { hmac, randomHex, hex, unhex } from './crypto.js';
import { Refused, invalidRequest, tooMany } from './refused.js';
import { limited, forgetTries } from './limits.js';
import { audit } from './activity.js';
import { exactly } from './input.js';
import { requireConfirmed } from './sessions.js';

const BASE32_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_MS = 30000;
const SECRET_BYTES = 20;
const IV_BYTES = 12;
const QUARTER_HOUR = 15 * 60000;
const DAY = 86400000;

export async function startAuthenticator(env, now, user, value) {
  exactly(value, 'op');
  requireConfirmed(user, now);
  const { secret, stored } = await newSecret(env, user.id);
  // A connected app stays as it is until it is disconnected; an unfinished one starts again.
  const made = await env.DB.prepare('INSERT INTO authenticators (person, secret, created) VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET secret = ?2, created = ?3 WHERE ready = 0 RETURNING person')
    .bind(user.id, stored, now).first();
  if (!made) throw invalidRequest();
  return { secret };   // shown this once
}

export async function finishAuthenticator(env, now, user, value) {
  exactly(value, 'op', 'code');
  requireConfirmed(user, now);
  await useCode(env, now, { person: user.id, code: value.code, ready: 0 });
  await audit(env, now, user, 'web', 'authenticator app connected', '');
}

export async function removeAuthenticator(env, now, user, value) {
  exactly(value, 'op');
  requireConfirmed(user, now);
  const gone = await env.DB.prepare('DELETE FROM authenticators WHERE person = ? RETURNING person').bind(user.id).first();
  if (!gone) throw new Refused('NOT_FOUND', 404);
  await audit(env, now, user, 'web', 'authenticator app disconnected', '');
}

/** Right, recent and never used before; anything else is refused. `ready`: 1 for a connected app, 0 while connecting it. */
export async function useCode(env, now, { person, code, ready }) {
  const isCode = typeof code === 'string' && /^\d{6}$/.test(code);
  if (!isCode) throw new Refused('CODE_WRONG', 403);
  // Six digits can be guessed, so few tries, and few per day.
  if (await limited(env, 'code:' + person, now, 5, QUARTER_HOUR)) throw tooMany();
  if (await limited(env, 'code-day:' + person, now, 30, DAY)) throw tooMany();

  const row = await env.DB.prepare('SELECT secret FROM authenticators WHERE person = ? AND ready = ?').bind(person, ready).first();
  if (!row) throw new Refused('NOT_FOUND', 404);
  const step = await stepOfCode(await openSecret(env, person, row.secret), now, code);
  if (step === null) throw new Refused('CODE_WRONG', 403);

  const used = await env.DB.prepare('UPDATE authenticators SET used = ?2, ready = 1 WHERE person = ?1 AND ready = ?3 AND secret = ?4 AND used < ?2 RETURNING person')
    .bind(person, step, ready, row.secret).first();
  if (!used) throw new Refused('CODE_WRONG', 403);
  await forgetTries(env, 'code:' + person);
}

async function stepOfCode(secret, now, code) {
  const current = Math.floor(now / STEP_MS);
  // One step either way, for clocks that differ a little.
  for (const step of [current, current - 1, current + 1]) {
    if (await codeAt(secret, step) === code) return step;
  }
  return null;
}

export async function codeAt(secret, step) {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const time = new DataView(new ArrayBuffer(8));
  time.setBigUint64(0, BigInt(step));
  const mac = new DataView(await crypto.subtle.sign('HMAC', key, time.buffer));

  // The last half byte says where in the answer the code starts (RFC 4226, 5.3).
  const start = mac.getUint8(19) & 15;
  const number = mac.getUint32(start) & 0x7fffffff;
  return String(number % 1000000).padStart(6, '0');
}

// The site has to know this secret, unlike a password. So it is encrypted with a key that is not in the
// database, and tied to its person: a row moved to somebody else does not open.
async function newSecret(env, person) {
  const secret = crypto.getRandomValues(new Uint8Array(SECRET_BYTES));
  const iv = randomHex(IV_BYTES);
  const encrypted = await crypto.subtle.encrypt(cipher(iv, person), await encryptionKey(env), secret);
  return { secret: base32(secret), stored: iv + hex(encrypted) };
}

async function openSecret(env, person, stored) {
  const ivEnd = 2 * IV_BYTES;
  const iv = stored.slice(0, ivEnd);
  const encrypted = unhex(stored.slice(ivEnd));
  return new Uint8Array(await crypto.subtle.decrypt(cipher(iv, person), await encryptionKey(env), encrypted));
}

const cipher = (iv, person) => ({ name: 'AES-GCM', iv: unhex(iv), additionalData: new TextEncoder().encode(person) });

async function encryptionKey(env) {
  const raw = unhex(await hmac(env.PASSWORD_PEPPER, 'authenticator'));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export function base32(bytes) {
  const bits = [...bytes].map(byte => byte.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{5}/g).map(five => BASE32_LETTERS[parseInt(five, 2)]).join('');
}
