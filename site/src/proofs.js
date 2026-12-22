// Passkeys (WebAuthn) and authenticator codes (TOTP, RFC 6238). Only the checking; accounts.js decides what each one allows.
import { hmac, randomHex, hex, unhex } from './crypto.js';
import { limited, Refused } from './actions.js';

const invalid = () => new Refused('INVALID_REQUEST', 400);
export const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export function unb64url(value, max = 2048) {
  if (typeof value !== 'string' || !value || value.length > max || !/^[\w-]+$/.test(value)) throw invalid();
  try { return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)); } catch { throw invalid(); }
}

// --- Passkeys ---
// The two kinds every phone, computer and security key can make. -7 is ES256, -257 is RS256 (Windows Hello).
const KINDS = { '-7': [{ name: 'ECDSA', namedCurve: 'P-256' }, { name: 'ECDSA', hash: 'SHA-256' }], '-257': [{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, { name: 'RSASSA-PKCS1-v1_5' }] };
export const ALGORITHMS = Object.keys(KINDS).map(Number).sort((a, b) => b - a);
const keyOf = (alg, key) => crypto.subtle.importKey('spki', key, KINDS[alg][0], false, ['verify']);

/** What both answers share: made for this question, on this site, by a person who unlocked the device. */
async function read(url, challenge, type, value) {
  const client = unb64url(value.client), auth = unb64url(value.auth);
  let said; try { said = JSON.parse(new TextDecoder().decode(client)); } catch { throw invalid(); }
  if (said?.type !== type || said.challenge !== challenge || said.origin !== url.origin || said.crossOrigin === true) throw invalid();
  const site = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url.hostname)));
  // 1: someone was there. 4: the device checked a finger, a face or a PIN.
  if (auth.length < 37 || site.some((b, i) => b !== auth[i]) || (auth[32] & 5) !== 5) throw invalid();
  return { client, auth, count: new DataView(auth.buffer).getUint32(33) };
}
/** A new passkey. The public key comes from the person's own logged-in page, so a false one only locks out its maker. */
export async function newPasskey(url, challenge, value) {
  const { auth, count } = await read(url, challenge, 'webauthn.create', value), id = unb64url(value.id, 1400), key = unb64url(value.key);
  const length = auth.length > 55 ? new DataView(auth.buffer).getUint16(53) : 0;
  if (!(auth[32] & 64) || length !== id.length || id.some((b, i) => b !== auth[55 + i]) || !Object.hasOwn(KINDS, String(value.alg))) throw invalid();
  try { await keyOf(value.alg, key); } catch { throw invalid(); }
  return { id: b64url(id), key: b64url(key), alg: value.alg, count };
}
/** ECDSA signatures arrive as DER; the platform wants the two numbers side by side. */
export function plainSignature(der) {
  const out = new Uint8Array(64); let at = 2;
  if (der[0] !== 0x30 || der[1] !== der.length - 2) return null;
  for (const end of [32, 64]) {
    const length = der[at + 1]; if (der[at] !== 2 || !length || at + 2 + length > der.length) return null;
    let n = der.subarray(at + 2, at + 2 + length); while (n.length > 1 && n[0] === 0) n = n.subarray(1);
    if (n.length > 32) return null;
    out.set(n, end - n.length); at += 2 + length;
  }
  return at === der.length ? out : null;
}
/** Is this the passkey's own answer to the question? Gives its new counter, or null. */
export async function passkeyFits(url, challenge, value, row) {
  const { client, auth, count } = await read(url, challenge, 'webauthn.get', value), raw = unb64url(value.signature), signature = row.alg === -7 ? plainSignature(raw) : raw;
  if (!signature) return null;
  const signed = new Uint8Array(auth.length + 32); signed.set(auth); signed.set(new Uint8Array(await crypto.subtle.digest('SHA-256', client)), auth.length);
  return await crypto.subtle.verify(KINDS[row.alg][1], await keyOf(row.alg, unb64url(row.key)), signature, signed) ? { count } : null;
}

// --- Authenticator app ---
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', STEP = 30000;
export const base32 = bytes => { const bits = [...bytes].map(b => b.toString(2).padStart(8, '0')).join(''); return bits.match(/.{5}/g).map(b => LETTERS[parseInt(b, 2)]).join(''); };
export async function codeAt(secret, step) {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']), time = new DataView(new ArrayBuffer(8));
  time.setBigUint64(0, BigInt(step));
  const mac = new DataView(await crypto.subtle.sign('HMAC', key, time.buffer));
  return String((mac.getUint32(mac.getUint8(19) & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}
// The site has to know this secret, unlike a password. So it is encrypted with a key that is not in the
// database, and tied to its person: a row moved to somebody else does not open.
const boxKey = async env => crypto.subtle.importKey('raw', unhex(await hmac(env.PASSWORD_PEPPER, 'authenticator')), 'AES-GCM', false, ['encrypt', 'decrypt']);
const box = (iv, person) => ({ name: 'AES-GCM', iv: unhex(iv), additionalData: new TextEncoder().encode(person) });
export async function newSecret(env, person) {
  const secret = crypto.getRandomValues(new Uint8Array(20)), iv = randomHex(12);
  return { secret: base32(secret), stored: iv + hex(await crypto.subtle.encrypt(box(iv, person), await boxKey(env), secret)) };
}
const openSecret = async (env, person, stored) => new Uint8Array(await crypto.subtle.decrypt(box(stored.slice(0, 24), person), await boxKey(env), unhex(stored.slice(24))));

/** Right, recent and never used before; anything else is refused. `ready`: 1 for a connected app, 0 while connecting it. */
export async function useCode(env, now, person, code, ready) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new Refused('CODE_WRONG', 403);
  // Six digits can be guessed, so few tries, and few per day.
  if (await limited(env, 'code:' + person, now, 5, 15 * 60000) || await limited(env, 'code-day:' + person, now, 30, 86400000)) throw new Refused('TOO_MANY', 429);
  const row = await env.DB.prepare('SELECT secret FROM authenticators WHERE person = ? AND ready = ?').bind(person, ready).first();
  if (!row) throw new Refused('NOT_FOUND', 404);
  const secret = await openSecret(env, person, row.secret), here = Math.floor(now / STEP);
  // One step either way, for clocks that differ a little.
  for (const step of [here, here - 1, here + 1]) if (await codeAt(secret, step) === code) {
    const used = await env.DB.prepare('UPDATE authenticators SET used = ?2, ready = 1 WHERE person = ?1 AND ready = ?3 AND secret = ?4 AND used < ?2 RETURNING person').bind(person, step, ready, row.secret).first();
    if (!used) break;
    await env.DB.prepare('DELETE FROM limits WHERE key = ?').bind('code:' + person).run();
    return;
  }
  throw new Refused('CODE_WRONG', 403);
}
