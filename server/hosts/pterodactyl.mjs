import { posix } from 'node:path';
import { apiAddress, bytes, call, json, parts, request, wholeLog } from './http.mjs';
import { ping } from './ping.mjs';

// The client API that hosts running a Pterodactyl panel offer their customers.
const STATES = { running: 'online', starting: 'starting', stopping: 'stopping', offline: 'offline' };

export function pterodactyl({ panel, key, server, address }) {
  if (!/^[A-Za-z0-9-]{8,36}$/.test(server ?? '') || !key || !panel) throw new Error('pterodactyl needs "panel", "server" and "key"');
  const root = `${apiAddress(panel)}/api/client/servers/${server}`, headers = { Accept: 'Application/vnd.pterodactyl.v1+json' };
  const ask = (path, options) => call(root + path, { key, headers, ...options });
  const full = path => '/' + parts(path).join('/'), at = path => encodeURIComponent(full(path));
  const split = path => { const p = full(path); return [posix.dirname(p), posix.basename(p)]; };
  let limits = null;
  // Files come and go through an address that is signed for one use. It never gets the key.
  const signed = async path => {
    const url = URL.parse(json(await ask(path, { missing: '{}' }))?.attributes?.url);
    return url && (url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname)) ? url : null;
  };
  const files = {
    async entries(path) {
      const answer = await ask(`/files/list?directory=${at(path)}`, { missing: null });
      const data = answer === null ? null : json(answer)?.data;
      // The panel answers an empty list for a folder that is not there.
      return Array.isArray(data) ? data.map(({ attributes: a }) => ({ name: String(a.name), folder: a.is_file === false, size: Number.isSafeInteger(a.size) ? a.size : null, modified: Date.parse(a.modified_at) || null })) : null;
    },
    async open(path) { const url = await signed(`/files/download?file=${at(path)}`); return url && ((await request(url, { minutes: 60, missing: null }))?.body ?? null); },
    async read(path, limit) { const url = await signed(`/files/download?file=${at(path)}`), got = url && await request(url, { missing: null }); return got && bytes(got, limit); },
    async put(path, content) {
      const [folder, name] = split(path);
      if ((content.size ?? content.length) <= 1_000_000) return void await bytes(await request(`${root}/files/write?file=${at(path)}`, { key, method: 'POST', body: content, headers: { ...headers, 'Content-Type': 'text/plain' }, again: true }));
      const url = await signed('/files/upload'), form = new FormData();
      url.searchParams.set('directory', folder);
      form.append('files', content instanceof Blob ? content : new Blob([content]), name);
      await bytes(await request(url, { method: 'POST', body: form, minutes: 60 }));
    },
    async mkdir(path) { const [folder, name] = split(path); await ask('/files/create-folder', { method: 'POST', body: { root: folder, name }, again: true }); },
    async remove(path) { const [folder, name] = split(path); await ask('/files/delete', { method: 'POST', body: { root: folder, files: [name] }, again: true }); },
    async move(from, to) { await ask('/files/rename', { method: 'PUT', body: { root: '/', files: [{ from: full(from).slice(1), to: full(to).slice(1) }] } }); },
  };
  return {
    name: 'Pterodactyl', every: 10000, files,
    async status() {
      const now = json(await ask('/resources'))?.attributes, state = STATES[now?.current_state] ?? 'unknown';
      // The API has no player count. The game's own server-list answer does.
      const seen = state === 'online' && address ? await ping(address) : null;
      return { state, players: seen?.players ?? null };
    },
    async power(signal) { await ask('/power', { method: 'POST', body: { signal } }); },
    async command(command) { await ask('/command', { method: 'POST', body: { command } }); },
    async log() { return wholeLog(String(await files.read('logs/latest.log', 32_000_000) ?? '')); },
    async memory() {
      const used = json(await ask('/resources'))?.attributes?.resources?.memory_bytes;
      limits ??= json(await ask(''))?.attributes?.limits ?? {};
      return { used: used / 2 ** 30, max: limits.memory > 0 ? limits.memory / 1024 : null };
    },
  };
}
