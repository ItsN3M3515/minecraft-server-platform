import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { Refused } from '../hosts/errors.mjs';
import { readNbt } from './nbt.mjs';

export const KEEP = '.panel-backups';
export const HIDDEN = '(hidden)';
export const SECRET_KEYS = ['rcon.password', 'management-server-secret', 'management-server-tls-keystore-password'];
export const NAME = /^[A-Za-z0-9_]{3,16}$/, JAR = /^[A-Za-z0-9._+-]{1,120}\.jar$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const join = (...list) => list.filter(Boolean).join('/');
export const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').replace('.', '-').slice(0, 19);
/** Not every host tells when a file changed, so its content is its version. */
export const version = data => BigInt('0x' + createHash('sha256').update(data).digest('hex').slice(0, 16)).toString();
export const redact = text => text.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, '(address hidden)').replace(/\[\/[0-9a-fA-F:%.]+\]/g, '[/hidden]');
/** Minecraft writes : = # ! and \ behind a backslash. A line break stays the two characters \n, as it is typed in the form. */
const unescape = value => value.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (whole, code) => {
  const char = code.length > 1 ? String.fromCharCode(parseInt(code.slice(1), 16)) : code;
  return 'nrtf'.includes(code) || char < ' ' ? whole : char;
});
const escape = value => value.replace(/\\(?![nrtf])/g, '\\\\');
export function readProperties(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const at = line.indexOf('=');
    if (at < 0 || /^\s*#/.test(line)) continue;
    const key = line.slice(0, at).trim();
    if (key !== '__proto__') out[key] = SECRET_KEYS.includes(key) && line.slice(at + 1) ? HIDDEN : unescape(line.slice(at + 1));
  }
  return out;
}
export function setProperties(text, values) {
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${escape(value)}`, old = new RegExp(`^${key.replace(/[.]/g, '\\.')}=.*$`, 'm');
    text = old.test(text) ? text.replace(old, () => line) : `${text.replace(/\n+$/, '')}\n${line}\n`;
  }
  return text;
}
export function levelOf(properties) {
  const name = properties['level-name'] ?? 'world';
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(name) || /^\.+$/.test(name)) throw new Refused('PATH_DENIED');
  return name;
}

/** What every page needs from the host. */
export function tools({ host, lock, log }) {
  const { files } = host;
  let seen = null, seenAt = 0;
  const x = {
    host, files, lock, log,
    async state(fresh = true) {
      if (fresh || Date.now() - seenAt > 5000) { seen = (await host.status()).state; seenAt = Date.now(); }
      return seen;
    },
    running: async () => await x.state(false).catch(() => 'unknown') !== 'offline',
    /** Files of a world only change when the server is surely off. */
    async mustBeOff(code = 'SERVER_RUNNING') {
      const state = await x.state();
      if (state === 'unknown') throw new Refused('STATUS_UNKNOWN');
      if (state !== 'offline') throw new Refused(code);
      if (host.settled && !await host.settled()) throw new Refused('JUST_STOPPED');
    },
    async text(path, limit) { const data = await files.read(path, limit); return data === null ? null : data.toString('utf8'); },
    /** strict: refuse a damaged file, because a new list would replace what is in it. */
    async list(path, strict = false) {
      const text = await x.text(path);
      if (text === null) return [];
      try { const v = JSON.parse(text); if (Array.isArray(v)) return v.filter(e => e && typeof e === 'object'); } catch { /* below */ }
      if (strict) throw new Refused('FILE_DAMAGED');
      return [];
    },
    async properties() {
      const text = await x.text('server.properties');
      if (text === null) throw new Refused('SETTINGS_UNAVAILABLE');
      return readProperties(text);
    },
    level: async () => levelOf(await x.properties()),
    async nbt(path) { const raw = await files.read(path, 8 << 20).catch(() => null); try { return raw && readNbt(raw); } catch { return null; } },
    async exists(path) { const at = path.lastIndexOf('/'); return (await files.entries(path.slice(0, Math.max(0, at))) ?? []).find(e => e.name === path.slice(at + 1)) ?? null; },
    async folder(path) { let at = ''; for (const part of path.split('/')) { at = join(at, part); if (!(await x.exists(at))) await files.mkdir(at); } },
    /** Moves something out of the way into .panel-backups; answers where it is now. */
    async keep(path, label) {
      const target = join(KEEP, `${label}-${stamp()}`, path);
      await x.folder(target.slice(0, target.lastIndexOf('/')));
      await files.move(path, target);
      return target;
    },
    async keepCopy(path, data) {
      const target = `${KEEP}/${path.replaceAll('/', '__')}.${stamp()}`;
      await x.folder(KEEP); await files.put(target, data);
      return target;
    },
    /** Sends a command and waits until the server itself confirms it. A chat line never counts. */
    async confirmed(command, words, seconds = 20) {
      const before = await host.log(), reply = await host.command(command);
      if (typeof reply === 'string' && words.test(reply.trim())) return true;
      if (!before) return false;
      const line = new RegExp(`^\\[[^\\]]+\\](?: \\[[^\\]]+\\])*: (?:${words.source.replace(/^\^|\$$/g, '')})$`);
      for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
        await wait(host.every > 5000 ? 1500 : 250);
        const now = await host.log(), from = now.id === before.id ? before.start + before.data.length - now.start : 0;
        if (now.data.subarray(Math.max(0, from)).toString('utf8').split(/\r?\n/).some(l => line.test(l.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')))) return true;
      }
      return false;
    },
    async *walk(path, skip = () => false) {
      for (const e of await files.entries(path) ?? []) {
        const name = join(path, e.name);
        if (skip(name, e)) continue;
        yield { ...e, name };
        if (e.folder) yield* x.walk(name, skip);
      }
    },
  };
  return x;
}
