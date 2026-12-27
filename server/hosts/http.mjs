// Requests to a host's API, and reading its answers.
import { setTimeout as wait } from 'node:timers/promises';
import { Refused } from './errors.mjs';

const CODES = {
  401: 'HOST_KEY_REFUSED',
  403: 'HOST_KEY_REFUSED',
  404: 'HOST_NOT_FOUND',
  413: 'UPLOAD_TOO_LARGE',
  429: 'HOST_RATE_LIMIT',
};
const MINUTE = 60000;
const LONGEST_WAIT = MINUTE;
const FIRST_WAIT = 2000;
const MOST_REPEATS = 5;
const LARGEST_ANSWER = 8_000_000;

/** One request to a host's API; the caller reads the answer. The key only goes to the configured address: redirects are refused.
 *  missing: the answer when the host says "not found", instead of an error.
 *  again: repeating the request is harmless, so a "too many requests" answer is waited out. */
export async function request(url, options = {}) {
  const { key, method = 'GET', body, headers = {}, missing, minutes = 0.5, again = method === 'GET' } = options;
  const authorization = key ? { Authorization: `Bearer ${key}` } : {};

  for (let turn = 0; ; turn++) {
    const response = await send(url, { method, body, headers: { ...authorization, ...headers } }, minutes);
    if (response.ok) return response;
    await response.body?.cancel();

    if (response.status === 404 && missing !== undefined) return missing;
    const mayRepeat = response.status === 429 && again && turn < MOST_REPEATS;
    if (!mayRepeat) throw new Refused(CODES[response.status] ?? 'HOST_REFUSED', 502);
    await wait(waitingTime(response, turn));
  }
}

async function send(url, options, minutes) {
  try {
    return await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(minutes * MINUTE) });
  } catch {
    throw new Refused('HOST_UNREACHABLE', 502);
  }
}

/** As long as the host asks for, or else twice as long at every turn. */
function waitingTime(response, turn) {
  const asked = Number(response.headers.get('retry-after'));
  const time = asked > 0 ? asked * 1000 : FIRST_WAIT * 2 ** turn;
  return Math.min(time, LONGEST_WAIT);
}

/** The whole answer. A longer one than the limit is refused while it still arrives. */
export async function bytes(response, limit = LARGEST_ANSWER) {
  const received = [];
  let size = 0;
  try {
    for await (const part of response.body ?? []) {
      size += part.length;
      if (size > limit) throw new Refused('FILE_TOO_LARGE', 502);
      received.push(part);
    }
  } catch (error) {
    throw error instanceof Refused ? error : new Refused('HOST_UNREACHABLE', 502);
  }
  return Buffer.concat(received);
}

/** The answer as text. body: a value to send as JSON. */
export async function call(url, { body, headers, missing, limit, ...options } = {}) {
  const type = body ? { 'Content-Type': 'application/json' } : {};
  const answer = await request(url, {
    ...options,
    missing,
    headers: { ...type, ...headers },
    body: body && JSON.stringify(body),
  });

  if (missing !== undefined && answer === missing) return missing;
  return String(await bytes(answer, limit));
}

export function json(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Refused('HOST_ANSWER_UNREADABLE', 502);
  }
}

/** The address of an API without a / at the end. Only this computer may be asked without encryption. */
export function apiAddress(value) {
  const url = new URL(value);
  const isHere = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const isSafe = url.protocol === 'https:' || (url.protocol === 'http:' && isHere);
  if (!isSafe) throw new Error('A host address must use https://');
  if (url.username || url.search || url.hash) throw new Error('A host address is only https:// and a name');
  return url.href.replace(/\/+$/, '');
}
