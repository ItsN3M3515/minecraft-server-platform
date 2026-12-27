// A server at exaroton. Its API: https://developers.exaroton.com/
import { posix } from 'node:path';
import { Refused } from './errors.mjs';
import { apiAddress, bytes, call, json, request } from './http.mjs';
import { filePath } from './paths.mjs';
import { wholeLog } from './whole-log.mjs';

/** 0 offline, 1 online, 3 stopping, 5 saving, 7 crashed; the others are steps of a start. */
const STATES = {
  0: 'offline',
  1: 'online',
  2: 'starting',
  3: 'stopping',
  4: 'starting',
  5: 'stopping',
  6: 'starting',
  7: 'offline',
  8: 'starting',
  9: 'starting',
  10: 'starting',
};
const LARGEST_COPY = 2 ** 30;
const TRANSFER_MINUTES = 60;

export function exaroton({ key, server, api = 'https://api.exaroton.com/v1' }) {
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(server ?? '') || !key) throw new Error('exaroton needs "server" and "key"');
  const root = `${apiAddress(api)}/servers/${server}`;
  let software = null;

  async function ask(path, options = {}) {
    const answer = await call(root + path, { key, ...options });
    if (options.missing !== undefined && answer === options.missing) return null;
    const body = json(answer);
    if (body?.success !== true) throw new Refused('HOST_REFUSED', 502);
    return body.data;
  }

  return {
    name: 'exaroton',
    every: 10000,
    files: serverFiles({ root, key, ask }),
    about: () => software,
    async status() {
      const found = await ask('');
      software = softwareIn(found) ?? software;
      const state = STATES[found?.status] ?? 'unknown';
      return { state, players: state === 'online' ? playersIn(found) : null };
    },
    async power(signal) {
      await ask(`/${signal}/`, { again: false });   // the API uses GET for these: never repeat one
    },
    async command(command) {
      await ask('/command/', { method: 'POST', body: { command } });
    },
    async log() {
      const log = await ask('/logs/', { missing: null });
      return wholeLog(log?.content ?? '');
    },
  };
}

function softwareIn(found) {
  if (!found?.software?.name) return null;
  const version = /^[\w.-]{1,24}/.exec(found.software.version ?? '');
  return { loader: String(found.software.name).slice(0, 24), version: version?.[0] ?? null };
}

function playersIn({ players }) {
  const isCounted = Number.isSafeInteger(players?.count) && players.count >= 0;
  if (!isCounted) return null;
  return {
    online: players.count,
    max: Number.isSafeInteger(players.max) ? players.max : null,
    names: Array.isArray(players.list) ? players.list : [],
  };
}

function serverFiles({ root, key, ask }) {
  const infoOf = path => ask(`/files/info/${path ? filePath(path) + '/' : ''}`, { missing: null });
  const content = (path, options) => request(`${root}/files/data/${filePath(path)}/`, { key, ...options });

  const files = {
    slowMove: true,

    async entries(path) {
      const found = await infoOf(path);
      if (!found?.isDirectory) return null;
      const children = Array.isArray(found.children) ? found.children : [];
      return children.map(toEntry);
    },

    async open(path) {
      const answer = await content(path, { missing: null, minutes: TRANSFER_MINUTES });
      return answer?.body ?? null;
    },

    async read(path, limit) {
      const answer = await content(path, { missing: null });
      return answer && bytes(answer, limit);
    },

    async put(path, body) {
      const headers = { 'Content-Type': 'application/octet-stream' };
      await bytes(await content(path, { method: 'PUT', body, headers, minutes: TRANSFER_MINUTES, again: true }));
    },

    async mkdir(path) {
      const headers = { 'Content-Type': 'inode/directory' };
      await bytes(await content(path, { method: 'PUT', body: '', headers, again: true }));
    },

    async remove(path) {
      const answer = await content(path, { method: 'DELETE', missing: null, again: true });
      if (answer) await bytes(answer);
    },

    // The API has no rename: copy, compare, and only then delete the old one.
    async move(from, to) {
      const found = await infoOf(from);
      if (!found) throw new Refused('NOT_FOUND');
      if (found.isDirectory === true) await copyFolder(from, to);
      else await copyFile(from, to);
      await files.remove(from);
    },
  };

  async function copyFolder(from, to) {
    await files.mkdir(to);
    for (const entry of await files.entries(from) ?? []) {
      const copy = entry.folder ? copyFolder : copyFile;
      await copy(posix.join(from, entry.name), posix.join(to, entry.name));
    }
  }

  async function copyFile(from, to) {
    const data = await files.read(from, LARGEST_COPY);
    if (!data) throw new Refused('NOT_FOUND');
    await files.put(to, data);
    const copied = await infoOf(to);
    if (copied?.size !== data.length) throw new Refused('HOST_REFUSED', 502);
  }

  return files;
}

function toEntry(file) {
  return {
    name: String(file.name),
    folder: file.isDirectory === true,
    size: Number.isSafeInteger(file.size) ? file.size : null,
    modified: null,
  };
}
