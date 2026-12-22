const text = new TextEncoder();
export const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
export const unhex = value => typeof value === 'string' && value.length % 2 === 0 && /^[0-9a-f]*$/i.test(value)
  ? Uint8Array.from(value.match(/../g) || [], h => parseInt(h, 16)) : null;
export const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async value => hex(await crypto.subtle.digest('SHA-256', text.encode(value)));

async function hmacKey(secret, use) {
  const raw = unhex(secret);
  if (!raw || raw.length !== 32) throw new Error('KEY_NOT_CONFIGURED');
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, [use]);
}
export const hmac = async (secret, value) => hex(await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), text.encode(value)));
// Both are 64 hex digits; the time taken says nothing about where they differ.
export function same(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
/** What the browser sends instead of a password (see accounts.js). */
export const isKey = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
// The key is as good as the password, so only a keyed hash of it is stored: a copied database
// is useless without PASSWORD_PEPPER.
export const storedKey = (env, salt, key) => hmac(env.PASSWORD_PEPPER, `password:${salt}:${key}`);
export const newPassword = async (env, key) => { const salt = randomHex(16); return [salt, await storedKey(env, salt, key)]; };
// json + "|" + HMAC-SHA256(key, KIND + "\n" + json).
export async function seal(secret, kind, value) {
  const body = JSON.stringify(value);
  return body + '|' + hex(await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), text.encode(kind + '\n' + body)));
}
export async function unseal(secret, kind, message) {
  const cut = message.lastIndexOf('|'), mac = cut > 0 ? unhex(message.slice(cut + 1)) : null;
  if (!mac || mac.length !== 32) return null;
  const body = message.slice(0, cut);
  if (!await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), mac, text.encode(kind + '\n' + body))) return null;
  try { const v = JSON.parse(body); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}
export async function discordSigned(publicKey, timestamp, body, signature) {
  const key = unhex(publicKey), sig = unhex(signature);
  if (!key || key.length !== 32 || !sig || sig.length !== 64 || !/^\d{1,12}$/.test(timestamp || '')) return false;
  try {
    const k = await crypto.subtle.importKey('raw', key, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, k, sig, text.encode(timestamp + body));
  } catch { return false; }
}
