import { posix } from 'node:path';
import { Refused } from './errors.mjs';
import { apiAddress, bytes, call, filePath, json, request, wholeLog } from './http.mjs';

// https://developers.exaroton.com/ : 0 offline, 1 online, 3 stopping, 5 saving, 7 crashed.
const STATES = { 0: 'offline', 1: 'online', 2: 'starting', 3: 'stopping', 4: 'starting', 5: 'stopping', 6: 'starting', 7: 'offline', 8: 'starting', 9: 'starting', 10: 'starting' };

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
  const info = path => ask(`/files/info/${path ? filePath(path) + '/' : ''}`, { missing: null });
  const data = path => `${root}/files/data/${filePath(path)}/`;
  const files = {
    slowMove: true,
    async entries(path) {
      const found = await info(path);
      if (!found?.isDirectory) return null;
      return (Array.isArray(found.children) ? found.children : []).map(f => ({ name: String(f.name), folder: f.isDirectory === true, size: Number.isSafeInteger(f.size) ? f.size : null, modified: null }));
    },
    async open(path) { return (await request(data(path), { key, missing: null, minutes: 60 }))?.body ?? null; },
    async read(path, limit) { const got = await request(data(path), { key, missing: null }); return got && bytes(got, limit); },
    async put(path, content) { await bytes(await request(data(path), { key, method: 'PUT', body: content, headers: { 'Content-Type': 'application/octet-stream' }, minutes: 60, again: true })); },
    async mkdir(path) { await bytes(await request(data(path), { key, method: 'PUT', body: '', headers: { 'Content-Type': 'inode/directory' }, again: true })); },
    async remove(path) { const got = await request(data(path), { key, method: 'DELETE', missing: null, again: true }); if (got) await bytes(got); },
    // The API has no rename: copy, compare, and only then delete the old one.
    async move(from, to) {
      const copy = async (a, b, folder) => {
        if (folder) { await files.mkdir(b); for (const e of await files.entries(a) ?? []) await copy(posix.join(a, e.name), posix.join(b, e.name), e.folder); return; }
        const content = await files.read(a, 2 ** 30);
        if (!content) throw new Refused('NOT_FOUND');
        await files.put(b, content);
        if ((await info(b))?.size !== content.length) throw new Refused('HOST_REFUSED', 502);
      };
      const what = await info(from);
      if (!what) throw new Refused('NOT_FOUND');
      await copy(from, to, what.isDirectory === true);
      await files.remove(from);
    },
  };
  return {
    name: 'exaroton', every: 10000, files, about: () => software,
    async status() {
      const found = await ask(''), state = STATES[found?.status] ?? 'unknown', p = found?.players;
      if (found?.software?.name) software = { loader: String(found.software.name).slice(0, 24), version: /^[\w.-]{1,24}/.exec(found.software.version ?? '')?.[0] ?? null };
      const counted = state === 'online' && Number.isSafeInteger(p?.count) && p.count >= 0;
      return { state, players: counted ? { online: p.count, max: Number.isSafeInteger(p.max) ? p.max : null, names: Array.isArray(p.list) ? p.list : [] } : null };
    },
    async power(signal) { await ask(`/${signal}/`, { again: false }); },   // the API uses GET for these: never repeat one
    async command(command) { await ask('/command/', { method: 'POST', body: { command } }); },
    async log() { return wholeLog((await ask('/logs/', { missing: null }))?.content ?? ''); },
  };
}
