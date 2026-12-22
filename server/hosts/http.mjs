import { setTimeout as wait } from 'node:timers/promises';
import { Refused } from './errors.mjs';

const CODES = { 401: 'HOST_KEY_REFUSED', 403: 'HOST_KEY_REFUSED', 404: 'HOST_NOT_FOUND', 413: 'UPLOAD_TOO_LARGE', 429: 'HOST_RATE_LIMIT' };

/** One request to a host's API; the caller reads the answer. The key only goes to the configured address: redirects are refused.
 *  again: repeating the request is harmless, so a "too many requests" answer is waited out. */
export async function request(url, { key, method = 'GET', body, headers = {}, missing, minutes = 0.5, again = method === 'GET' } = {}) {
  for (let turn = 0; ; turn++) {
    let response;
    try {
      response = await fetch(url, { method, redirect: 'error', signal: AbortSignal.timeout(minutes * 60000), headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...headers }, body });
    } catch { throw new Refused('HOST_UNREACHABLE', 502); }
    if (response.ok) return response;
    await response.body?.cancel();
    if (response.status === 404 && missing !== undefined) return missing;
    if (response.status !== 429 || !again || turn === 5) throw new Refused(CODES[response.status] ?? 'HOST_REFUSED', 502);
    const asked = Number(response.headers.get('retry-after'));
    await wait(Math.min(asked > 0 ? asked * 1000 : 2000 * 2 ** turn, 60000));
  }
}

export async function bytes(response, limit = 8_000_000) {
  const parts = [];
  let size = 0;
  try {
    for await (const part of response.body ?? []) {
      if ((size += part.length) > limit) throw new Refused('FILE_TOO_LARGE', 502);
      parts.push(part);
    }
  } catch (error) { throw error instanceof Refused ? error : new Refused('HOST_UNREACHABLE', 502); }
  return Buffer.concat(parts);
}

/** The answer as text. body: a value to send as JSON. */
export async function call(url, { body, headers, missing, limit, ...options } = {}) {
  const answer = await request(url, { ...options, missing, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) });
  return missing !== undefined && answer === missing ? missing : String(await bytes(answer, limit));
}

export function json(value) {
  try { return JSON.parse(value); } catch { throw new Refused('HOST_ANSWER_UNREADABLE', 502); }
}

/** On Windows these mean something else than they say: \ is a separator, : another disk or stream,
 *  a last dot or space is dropped, NAME~1 is a second name for a longer one. */
export const windowsTrick = part => /[\\:*?"<>|]|[. ]$|~\d/.test(part);
export function parts(path) {
  const list = path.split('/').filter(Boolean);
  if (list.some(p => p === '.' || p === '..')) throw new Refused('PATH_DENIED', 400);
  return list;
}
/** Encodes every part of a path, so a name can never climb out of the server's folder. */
export const filePath = path => parts(path).map(encodeURIComponent).join('/');

export function apiAddress(value) {
  const url = new URL(value);
  const here = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && here)) throw new Error('A host address must use https://');
  if (url.username || url.search || url.hash) throw new Error('A host address is only https:// and a name');
  return url.href.replace(/\/+$/, '');
}

/** For hosts that give the whole log at once: what the console page needs to continue where it was. */
export function wholeLog(text) {
  const data = Buffer.from(text), end = data.indexOf(10);
  let id = 7n;
  for (const b of data.subarray(0, end < 0 ? data.length : end)) id = (id * 31n + BigInt(b)) % 10n ** 15n;
  return { id: String(id), start: 0, data };
}
