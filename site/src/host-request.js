// Sends one signed request to the host and passes on only an answer that is really the host's.
import { seal, hex, randomHex } from './crypto.js';
import { Refused } from './refused.js';
import { HEADERS } from './responses.js';

const FILE_TYPE = 'application/octet-stream';
const JSON_TYPE = 'application/json';
const ANSWER_WITHIN_MS = 30000;
const SLOW_ANSWER_WITHIN_MS = 65000;

/** `sent` is { actor, permission } and, for a change, its bytes as `raw` or an upload's `size`. */
export async function askHost(visit, route, sent) {
  const signature = await sign(visit, sent);
  const answer = await send(visit, route, sent, signature);
  const type = (answer.headers.get('content-type') || '').split(';')[0];
  const isFile = route.isDownload && answer.status === 200 && type === FILE_TYPE;
  if (!isFile && !await isForTheReader(answer, type)) {
    console.error('The host gave an unexpected answer', answer.status, type);
    throw noAnswer(route, 502);
  }

  const headers = { ...HEADERS, 'content-type': type, ...(isFile ? fileHeaders(answer) : {}) };
  return new Response(answer.body, { status: answer.status, headers });
}

async function sign({ request, env, url, now }, { actor, permission, raw, size }) {
  return seal(env.SITE_KEY, 'SITE', {
    n: randomHex(16),
    ts: now,
    actor,
    permission,
    method: request.method,
    target: url.pathname + url.search,
    ...(raw ? { sha: hex(await crypto.subtle.digest('SHA-256', raw)) } : {}),
    ...(size !== undefined ? { size } : {}),
  });
}

async function send({ request, env, url }, route, { raw, size }, signature) {
  // The time limit is for the answer to begin; a long transfer may take as long as it needs.
  const stop = new AbortController();
  const timer = route.isUpload ? null : setTimeout(() => stop.abort(), timeLimit(route));
  try {
    return await fetchHost(env, url.pathname + url.search, {
      method: request.method,
      redirect: 'manual',
      signal: stop.signal,
      headers: {
        'x-site-request': signature,
        ...(route.isChange ? { 'content-type': route.isUpload ? FILE_TYPE : JSON_TYPE } : {}),
        ...(route.isUpload ? { 'content-length': String(size) } : {}),
      },
      ...(route.isUpload ? { body: withKnownLength(request.body, size), duplex: 'half' } : {}),
      ...(raw ? { body: raw } : {}),
    });
  } catch {
    throw noAnswer(route, 503);
  } finally {
    clearTimeout(timer);
  }
}

function timeLimit(route) {
  const isSlow = route.name.startsWith('backups') || route.name === 'updates/plan';
  return isSlow ? SLOW_ANSWER_WITHIN_MS : ANSWER_WITHIN_MS;
}

// HOST_ORIGIN is the entrance on this same machine (server/app.mjs), only reachable from here.
function fetchHost(env, path, options) {
  return env.HOST ? env.HOST.fetch('http://host' + path, options) : fetch(env.HOST_ORIGIN + path, options);
}

// Some platforms only send a stream's length along when it is promised this way; the host insists on one.
function withKnownLength(stream, size) {
  if (typeof FixedLengthStream !== 'function') return stream;
  const whole = stream ?? new Blob([]).stream();
  return whole.pipeThrough(new FixedLengthStream(size));
}

/** False for a tunnel's error page, and for the host refusing the signature. */
async function isForTheReader(answer, type) {
  if (type !== JSON_TYPE) return false;
  if (answer.status !== 403) return true;
  const text = await answer.clone().text();
  return !text.includes('SITE_REQUIRED');
}

/** A change may have arrived, so it is never called undone. */
const noAnswer = (route, status) => new Refused(route.isChange ? 'HOST_UNSURE' : 'HOST_SILENT', status);

function fileHeaders(answer) {
  const disposition = answer.headers.get('content-disposition') || '';
  const name = /filename="([A-Za-z0-9._-]{1,120})"/.exec(disposition)?.[1] || 'download';
  const length = answer.headers.get('content-length') || '';
  return {
    'content-disposition': `attachment; filename="${name}"`,
    ...(/^\d+$/.test(length) ? { 'content-length': length } : {}),
  };
}
