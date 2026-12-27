// A server at a host with a Pterodactyl panel, through the client API that such hosts offer their customers.
import { posix } from 'node:path';
import { apiAddress, bytes, call, json, request } from './http.mjs';
import { parts } from './paths.mjs';
import { ping } from './ping.mjs';
import { wholeLog } from './whole-log.mjs';

const STATES = { running: 'online', starting: 'starting', stopping: 'stopping', offline: 'offline' };
const HEADERS = { Accept: 'Application/vnd.pterodactyl.v1+json' };
const LARGEST_LOG = 32_000_000;
/** Larger files take the way of an upload. */
const LARGEST_WRITE = 1_000_000;
const TRANSFER_MINUTES = 60;

export function pterodactyl({ panel, key, server, address }) {
  if (!/^[A-Za-z0-9-]{8,36}$/.test(server ?? '') || !key || !panel) throw new Error('pterodactyl needs "panel", "server" and "key"');
  const root = `${apiAddress(panel)}/api/client/servers/${server}`;
  const ask = (path, options) => call(root + path, { key, headers: HEADERS, ...options });
  const files = serverFiles({ root, key, ask });
  let limits = null;

  return {
    name: 'Pterodactyl',
    every: 10000,
    files,
    async status() {
      const now = json(await ask('/resources'))?.attributes;
      const state = STATES[now?.current_state] ?? 'unknown';
      // The API has no player count. The game's own server-list answer does.
      const seen = state === 'online' && address ? await ping(address) : null;
      return { state, players: seen?.players ?? null };
    },
    async power(signal) {
      await ask('/power', { method: 'POST', body: { signal } });
    },
    async command(command) {
      await ask('/command', { method: 'POST', body: { command } });
    },
    async log() {
      const log = await files.read('logs/latest.log', LARGEST_LOG);
      return wholeLog(String(log ?? ''));
    },
    /** In GB. max is null when the host sets no limit. */
    async memory() {
      const used = json(await ask('/resources'))?.attributes?.resources?.memory_bytes;
      limits ??= json(await ask(''))?.attributes?.limits ?? {};
      return { used: used / 2 ** 30, max: limits.memory > 0 ? limits.memory / 1024 : null };
    },
  };
}

function serverFiles({ root, key, ask }) {
  /** Files come and go through an address that is signed for one use. It never gets the key. */
  async function signedAddress(path) {
    const answer = json(await ask(path, { missing: '{}' }));
    const url = URL.parse(answer?.attributes?.url);
    if (!url) return null;
    const isHere = ['localhost', '127.0.0.1'].includes(url.hostname);
    return url.protocol === 'https:' || isHere ? url : null;
  }

  async function download(path, options) {
    const url = await signedAddress(`/files/download?file=${inAddress(path)}`);
    return url && request(url, { missing: null, ...options });
  }

  async function writeSmall(path, content) {
    const headers = { ...HEADERS, 'Content-Type': 'text/plain' };
    const answer = await request(`${root}/files/write?file=${inAddress(path)}`, { key, method: 'POST', body: content, headers, again: true });
    await bytes(answer);
  }

  async function upload(path, content) {
    const { folder, name } = split(path);
    const url = await signedAddress('/files/upload');
    const form = new FormData();
    url.searchParams.set('directory', folder);
    form.append('files', content instanceof Blob ? content : new Blob([content]), name);
    await bytes(await request(url, { method: 'POST', body: form, minutes: TRANSFER_MINUTES }));
  }

  return {
    async entries(path) {
      const answer = await ask(`/files/list?directory=${inAddress(path)}`, { missing: null });
      if (answer === null) return null;
      // The panel answers an empty list for a folder that is not there.
      const data = json(answer)?.data;
      return Array.isArray(data) ? data.map(toEntry) : null;
    },

    async open(path) {
      const answer = await download(path, { minutes: TRANSFER_MINUTES });
      return answer?.body ?? null;
    },

    async read(path, limit) {
      const answer = await download(path);
      return answer && bytes(answer, limit);
    },

    async put(path, content) {
      const isSmall = (content.size ?? content.length) <= LARGEST_WRITE;
      await (isSmall ? writeSmall(path, content) : upload(path, content));
    },

    async mkdir(path) {
      const { folder, name } = split(path);
      await ask('/files/create-folder', { method: 'POST', body: { root: folder, name }, again: true });
    },

    async remove(path) {
      const { folder, name } = split(path);
      await ask('/files/delete', { method: 'POST', body: { root: folder, files: [name] }, again: true });
    },

    async move(from, to) {
      const names = { from: fromRoot(from).slice(1), to: fromRoot(to).slice(1) };
      await ask('/files/rename', { method: 'PUT', body: { root: '/', files: [names] } });
    },
  };
}

/** The panel's own way to write a path: it starts with a / for the server's folder. */
function fromRoot(path) {
  return '/' + parts(path).join('/');
}

function inAddress(path) {
  return encodeURIComponent(fromRoot(path));
}

function split(path) {
  const full = fromRoot(path);
  return { folder: posix.dirname(full), name: posix.basename(full) };
}

function toEntry({ attributes: file }) {
  return {
    name: String(file.name),
    folder: file.is_file === false,
    size: Number.isSafeInteger(file.size) ? file.size : null,
    modified: Date.parse(file.modified_at) || null,
  };
}
