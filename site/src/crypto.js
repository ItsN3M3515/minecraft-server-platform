// Keys, hashes and signatures: password hashes, the signed messages between the devices, and Discord's signature.
import { isObject } from './input.js';

const textBytes = new TextEncoder();

// --- Bytes as text ---

export const hex = bytes => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');

/** The bytes, or null when the text is not hex. */
export function unhex(value) {
  const isHex = typeof value === 'string' && value.length % 2 === 0 && /^[0-9a-f]*$/i.test(value);
  if (!isHex) return null;
  return Uint8Array.from(value.match(/../g) || [], pair => parseInt(pair, 16));
}

export const randomHex = byteCount => hex(crypto.getRandomValues(new Uint8Array(byteCount)));

// --- Hashes ---

export const sha256 = async value => hex(await crypto.subtle.digest('SHA-256', textBytes.encode(value)));

export async function hmac(secret, value) {
  return hex(await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), textBytes.encode(value)));
}

async function hmacKey(secret, use) {
  const raw = unhex(secret);
  if (!raw || raw.length !== 32) throw new Error('KEY_NOT_CONFIGURED');
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, [use]);
}

/** Compares without stopping early, so the time taken says nothing about where they differ. */
export function same(a, b) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

// --- Passwords ---

/** What the browser sends instead of a password (see passwords.js). */
export const isKey = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

// The key is as good as the password, so only a keyed hash of it is stored: a copied database
// is useless without PASSWORD_PEPPER.
export const storedKey = (env, salt, key) => hmac(env.PASSWORD_PEPPER, `password:${salt}:${key}`);

/** Gives [salt, hash]. */
export async function newPassword(env, key) {
  const salt = randomHex(16);
  return [salt, await storedKey(env, salt, key)];
}

// --- Signed messages ---
// json + "|" + HMAC-SHA256(key, KIND + "\n" + json).

export async function seal(secret, kind, value) {
  const body = JSON.stringify(value);
  return body + '|' + await hmac(secret, kind + '\n' + body);
}

/** The message's object, or null when it was not signed with this key for this kind. */
export async function unseal(secret, kind, message) {
  const cut = message.lastIndexOf('|');
  const signature = cut > 0 ? unhex(message.slice(cut + 1)) : null;
  if (!signature || signature.length !== 32) return null;

  const body = message.slice(0, cut);
  const isSigned = await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), signature, textBytes.encode(kind + '\n' + body));
  return isSigned ? parseObject(body) : null;
}

function parseObject(body) {
  try {
    const value = JSON.parse(body);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

export async function discordSigned(publicKey, timestamp, body, signature) {
  const keyBytes = unhex(publicKey);
  const signatureBytes = unhex(signature);
  const isWellFormed = keyBytes?.length === 32 && signatureBytes?.length === 64 && /^\d{1,12}$/.test(timestamp || '');
  if (!isWellFormed) return false;
  try {
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, signatureBytes, textBytes.encode(timestamp + body));
  } catch {
    return false;
  }
}
