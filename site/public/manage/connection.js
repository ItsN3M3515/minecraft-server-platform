// Asking the host for a reading or a change, and what this visitor may do there.
import { SAMPLE } from './samples.js';

const API = '/api/servers/survival';
const REQUEST_LIMIT_MS = 30000;
const SLOW_REQUEST_LIMIT_MS = 65000;
const NOT_THERE = [404, 405];
const TOO_LARGE = 413;

/**
 * Public site: the same pages, each behind a permission of the visitor's rank.
 * There `source` is given. `source.copy` answers from the Worker's published copy when the rank or a sleeping
 * host leaves no live reading; null means "ask the host", through the Worker, at the same addresses.
 */
export function createConnection({ source, token, example }) {
  const isFriendsSite = Boolean(source);
  const tokenHeader = isFriendsSite ? 'x-csrf' : 'X-Panel-CSRF';
  let wasRefused = false;   // something was asked before the owner session arrived

  async function call(path, body, isConfirmed = false) {
    const copy = source && await source.copy(path, body);
    if (copy) return copy;

    if (example) return body ? failed('EXAMPLE') : sampleFor(path);

    // The read-only preview has no owner session: say so without asking the server.
    if (!token()) {
      wasRefused = true;
      return failed('OWNER_ONLY');
    }

    const result = await ask(path, body);
    // The site refused before doing anything, so sending it again after "is it still you?" is safe.
    const needsConfirmation = isFriendsSite && result?.error === 'CONFIRM_REQUIRED' && !isConfirmed;
    if (needsConfirmation && await source.confirm()) return call(path, body, true);
    return result;
  }

  async function ask(path, body) {
    let response;
    try {
      response = await fetch(API + path, requestFor(path, body));
    } catch {
      return failed('NETWORK');
    }
    if (!isFriendsSite && NOT_THERE.includes(response.status)) return failed('OWNER_ONLY');

    try {
      return await response.json();
    } catch {
      return failed('NETWORK');
    }
  }

  function requestFor(path, body) {
    const signal = AbortSignal.timeout(isSlow(path) ? SLOW_REQUEST_LIMIT_MS : REQUEST_LIMIT_MS);
    if (!body) return { cache: 'no-store', signal };

    const headers = { 'Content-Type': 'application/json', [tokenHeader]: token() };
    return { method: 'POST', cache: 'no-store', headers, body: JSON.stringify(body), signal };
  }

  /** Sends a whole file. fetch cannot report how much was sent, so this uses the older browser request. */
  function sendFile(path, file, { onProgress, onResult }) {
    const request = new XMLHttpRequest();
    request.open('POST', API + path);
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.setRequestHeader(tokenHeader, token());
    request.upload.onprogress = event => onProgress(event.loaded);
    request.onload = () => onResult(uploadAnswer(request));
    request.onerror = () => onResult(failed('NETWORK'));
    request.send(file);
  }

  // The owner may change things everywhere; on the public site each page asks its own permission.
  function can(permission) {
    if (example) return false;
    return isFriendsSite ? source.can(permission) : hasSession();
  }

  function hasSession() {
    return Boolean(token());
  }

  /** Whether this person's rank includes the permission, also while the host sleeps and nothing can be done. */
  function isGranted(permission) {
    return !isFriendsSite || source.has(permission);
  }

  /** The read-only version of a page: no permission for the full one, or only the published copy to show. */
  function isReadOnly(permission, data) {
    return isFriendsSite && (Boolean(data?.copy) || !source.has(permission));
  }

  function readOnlyReason() {
    if (!isFriendsSite) return 'Owner panel only';
    return example ? 'Example: nothing is sent' : 'Read-only for your rank';
  }

  /** The words beside a page's title: `live`, unless the page shows something else than a fresh reading. */
  function tag(live, { data, error } = {}) {
    if (example) return 'EXAMPLE DATA';
    if (data?.copy) return source.tag();
    // The last answer stays on the page when a reload fails, but it is not LIVE any more.
    return data && error ? 'OLD READING' : live;
  }

  return {
    example,
    isFriendsSite,
    call,
    sendFile,
    can,
    hasSession,
    isGranted,
    isReadOnly,
    readOnlyReason,
    tag,
    confirm: () => source.confirm(),
    isRecentlyConfirmed: () => source.fresh(),
    wasRefused: () => wasRefused,
    forgetRefusal: () => { wasRefused = false; },
  };
}

export const WORLD_DOWNLOAD = `${API}/world/download`;

export function fileAddress(path) {
  return `${API}/files/download?path=${encodeURIComponent(path)}`;
}

export function failed(error) {
  return { ok: false, error };
}

function isSlow(path) {
  return path.startsWith('/backups') || path === '/updates/plan';
}

function sampleFor(path) {
  if (path.startsWith('/files/content')) return SAMPLE.read;
  if (path.startsWith('/backups/diff')) return SAMPLE.diff;
  if (path === '/updates/plan') return SAMPLE.plan;

  const page = path.split(/[/?]/)[1];
  return SAMPLE[page];
}

function uploadAnswer(request) {
  try {
    return JSON.parse(request.responseText);
  } catch {
    return failed(request.status === TOO_LARGE ? 'UPLOAD_TOO_LARGE' : 'NETWORK');
  }
}
