// Checks what a passkey answers (WebAuthn). Only the checking; passkeys.js decides what an answer allows.
import { invalidRequest } from './refused.js';

// The two kinds every phone, computer and security key can make.
const ES256 = -7;
const RS256 = -257;   // Windows Hello
const KINDS = {
  [ES256]: {
    key: { name: 'ECDSA', namedCurve: 'P-256' },
    signature: { name: 'ECDSA', hash: 'SHA-256' },
  },
  [RS256]: {
    key: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    signature: { name: 'RSASSA-PKCS1-v1_5' },
  },
};
export const ALGORITHMS = [ES256, RS256];

// Where things are in the authenticator's data (WebAuthn, section 6.1).
const FLAGS_AT = 32;
const COUNTER_AT = 33;
const SHORTEST = 37;
const ID_LENGTH_AT = 53;
const ID_AT = 55;
const SOMEONE_WAS_THERE = 1;
const CHECKED_FINGER_FACE_OR_PIN = 4;
const HOLDS_A_NEW_KEY = 64;

/** A new passkey. The public key comes from the person's own logged-in page, so a false one only locks out its maker. */
export async function newPasskey(url, challenge, value) {
  const { auth, count } = await readAnswer(url, challenge, 'webauthn.create', value);
  const id = unb64url(value.id, 1400);
  const key = unb64url(value.key);

  const holdsNewKey = Boolean(auth[FLAGS_AT] & HOLDS_A_NEW_KEY);
  const isKnownKind = Object.hasOwn(KINDS, String(value.alg));
  if (!holdsNewKey || !holdsId(auth, id) || !isKnownKind) throw invalidRequest();
  try {
    await importKey(value.alg, key);
  } catch {
    throw invalidRequest();
  }
  return { id: b64url(id), key: b64url(key), alg: value.alg, count };
}

function holdsId(auth, id) {
  const length = auth.length > ID_AT ? new DataView(auth.buffer).getUint16(ID_LENGTH_AT) : 0;
  return length === id.length && id.every((byte, i) => byte === auth[ID_AT + i]);
}

/** Is this the passkey's own answer to the question? Gives its new counter, or null. */
export async function passkeyFits(url, challenge, value, row) {
  const { client, auth, count } = await readAnswer(url, challenge, 'webauthn.get', value);
  const sent = unb64url(value.signature);
  const signature = row.alg === ES256 ? plainSignature(sent) : sent;
  if (!signature) return null;

  const clientHash = await sha256Bytes(client);
  const signed = new Uint8Array([...auth, ...clientHash]);
  const key = await importKey(row.alg, unb64url(row.key));
  const isRight = await crypto.subtle.verify(KINDS[row.alg].signature, key, signature, signed);
  return isRight ? { count } : null;
}

/** What both answers share: made for this question, on this site, by a person who unlocked the device. */
async function readAnswer(url, challenge, type, value) {
  const client = unb64url(value.client);
  const auth = unb64url(value.auth);

  const said = parseClient(client);
  const answersThisQuestion = said?.type === type && said.challenge === challenge;
  if (!answersThisQuestion || said.origin !== url.origin || said.crossOrigin === true) throw invalidRequest();

  const siteHash = await sha256Bytes(new TextEncoder().encode(url.hostname));
  const isForThisSite = auth.length >= SHORTEST && siteHash.every((byte, i) => byte === auth[i]);
  const needed = SOMEONE_WAS_THERE | CHECKED_FINGER_FACE_OR_PIN;
  if (!isForThisSite || (auth[FLAGS_AT] & needed) !== needed) throw invalidRequest();
  return { client, auth, count: new DataView(auth.buffer).getUint32(COUNTER_AT) };
}

function parseClient(bytes) {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw invalidRequest();
  }
}

const sha256Bytes = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
const importKey = (alg, key) => crypto.subtle.importKey('spki', key, KINDS[alg].key, false, ['verify']);

const DER_SEQUENCE = 0x30;
const DER_INTEGER = 2;
const NUMBER_BYTES = 32;

/** ECDSA signatures arrive as DER; the platform wants the two numbers side by side. */
export function plainSignature(der) {
  if (der[0] !== DER_SEQUENCE || der[1] !== der.length - 2) return null;
  const plain = new Uint8Array(2 * NUMBER_BYTES);
  let at = 2;
  for (const end of [NUMBER_BYTES, 2 * NUMBER_BYTES]) {
    const length = der[at + 1];
    const next = at + 2 + length;
    if (der[at] !== DER_INTEGER || !length || next > der.length) return null;

    const number = withoutLeadingZeros(der.subarray(at + 2, next));
    if (number.length > NUMBER_BYTES) return null;
    plain.set(number, end - number.length);
    at = next;
  }
  return at === der.length ? plain : null;
}

function withoutLeadingZeros(bytes) {
  let start = 0;
  while (start < bytes.length - 1 && bytes[start] === 0) start += 1;
  return bytes.subarray(start);
}

export function b64url(bytes) {
  const plain = btoa(String.fromCharCode(...new Uint8Array(bytes)));
  return plain.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function unb64url(value, longest = 2048) {
  const isReadable = typeof value === 'string' && value.length <= longest && /^[\w-]+$/.test(value);
  if (!isReadable) throw invalidRequest();
  try {
    const plain = atob(value.replaceAll('-', '+').replaceAll('_', '/'));
    return Uint8Array.from(plain, character => character.charCodeAt(0));
  } catch {
    throw invalidRequest();
  }
}
