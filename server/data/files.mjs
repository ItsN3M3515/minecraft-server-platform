import { isUtf8 } from 'node:buffer';
import { gunzipSync } from 'node:zlib';
import { Refused } from '../hosts/errors.mjs';
import { HIDDEN, KEEP, SECRET_KEYS, join, redact, version } from './common.mjs';

const MAX_TEXT = 524288;
const TEXT = /\.(properties|json5?|toml|txt|ya?ml|conf|cfg|ini|mcmeta|hocon|md|mcfunction|snbt|csv|xml|js|sh|lang|list)$/;
// Logs show addresses hidden, so they are never saved back or downloaded raw.
const REDACTED = ['logs', 'crash-reports'];
// Windows and macOS open LOGS and logs as the same folder, so names are compared without capitals.
const first = path => path.split('/')[0].toLowerCase();
/** A deleted folder keeps its old place inside .panel-backups/deleted-…, and stays as private as it was. */
const redacted = path => REDACTED.includes(first(first(path) === KEEP ? path.split('/').slice(2).join('/') : path));
const clean = path => path.split('/').filter(Boolean).join('/');
/** server.properties and its copies hold the RCON password. */
const secret = path => path.split('/').at(-1).toLowerCase().includes('server.properties');
/** Java also reads "key = value" and "key: value". */
const hidden = new RegExp(`^([ \\t\\f]*(${SECRET_KEYS.map(k => k.replaceAll('.', '\\.')).join('|')})[ \\t\\f]*[=:][ \\t\\f]*)(.+)$`, 'gm');
const editable = path => TEXT.test(path) && !redacted(path) && first(path) !== KEEP;
export const downloadable = path => !secret(path) && !redacted(path);

export function filePages(x) {
  const guard = async (...paths) => {
    const level = (await x.level()).toLowerCase();
    if (paths.some(p => first(p) === level)) await x.mustBeOff('WORLD_IN_USE');
    return level;
  };
  return {
    clean, guard,
    async files({ path }) {
      path = clean(path);
      const found = await x.files.entries(path);
      if (!found) throw new Refused('NOT_A_FOLDER');
      const entries = found.map(e => ({ name: e.name, folder: e.folder, size: e.folder ? null : e.size, modified: e.modified ? new Date(e.modified).toISOString() : null, viewable: !e.folder, editable: !e.folder && editable(join(path, e.name)) }))
        .sort((a, b) => b.folder - a.folder || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      return { path, entries: entries.slice(0, 600), truncated: entries.length > 600, ...(path ? {} : { level: await x.level().catch(() => null) }) };
    },
    async read({ path }) {
      path = clean(path);
      const entry = path && await x.exists(path);
      if (!entry || entry.folder) throw new Refused('NOT_A_FILE');
      const about = { path, size: entry.size, downloadable: downloadable(path) }, packed = path.endsWith('.gz');
      if (entry.size > (packed ? 8 << 20 : MAX_TEXT)) return { ...about, tooLarge: true };
      let data = await x.files.read(path, 8 << 20);
      if (!data) throw new Refused('NOT_FOUND');
      const mtime = version(data);
      if (packed) try { data = gunzipSync(data, { maxOutputLength: 64 << 20 }); } catch { return { ...about, binary: true }; }
      if (data.subarray(0, 8192).includes(0)) return { ...about, binary: true };
      let content = data.subarray(0, MAX_TEXT).toString('utf8');
      if (secret(path)) content = content.replace(hidden, (_, start) => start + HIDDEN);
      if (redacted(path)) content = redact(content);
      return { ...about, content, mtime, truncated: data.length > MAX_TEXT, editable: !packed && data.length <= MAX_TEXT && isUtf8(data) && !redacted(path) && first(path) !== KEEP };
    },
    async write({ path, content, mtime }) {
      path = clean(path);
      await guard(path);
      if (redacted(path) || first(path) === KEEP || path.endsWith('.gz') || content.includes('\0')) throw new Refused('EDIT_DENIED');
      const old = await x.files.read(path, MAX_TEXT);
      // Another encoding is shown with replacement marks; saving would keep those instead of the letters.
      if (!old || !isUtf8(old)) throw new Refused('EDIT_DENIED');
      if (version(old) !== mtime) throw new Refused('FILE_CHANGED');
      if (secret(path)) {
        // Hidden secrets keep their stored value.
        const stored = new Map([...old.toString('utf8').matchAll(hidden)].map(m => [m[2], m[3]]));
        content = content.replace(hidden, (line, start, key, value) => value.trim() === HIDDEN ? start + (stored.get(key) ?? '') : line);
      }
      if (path.endsWith('.json')) try { JSON.parse(content); } catch { throw new Refused('INVALID_JSON'); }
      const backup = await x.keepCopy(path, old), data = Buffer.from(content);
      await x.files.put(path, data);
      return { saved: true, mtime: version(data), backup };
    },
    async file({ action, path, name }) {
      path = clean(path);
      const parent = action === 'mkdir' ? path : path.split('/').slice(0, -1).join('/'), target = name ? join(parent, name) : '';
      if (action !== 'mkdir' && !path || target && first(target) === KEEP && first(path) !== KEEP) throw new Refused('PATH_DENIED');
      const level = await guard(path, target);
      if (action !== 'mkdir' && [KEEP, level].includes(path.toLowerCase())) throw new Refused('PATH_DENIED');
      if (action === 'mkdir') {
        if (!await x.files.entries(path)) throw new Refused('NOT_A_FOLDER');
        if (await x.exists(target)) throw new Refused('NAME_TAKEN');
        await x.files.mkdir(target);
        return { path: target };
      }
      if (!await x.exists(path)) throw new Refused('NOT_FOUND');
      if (action === 'rename') {
        // What a file hides goes by its name, so a new name must not uncover it.
        if (secret(path) && !secret(target) || redacted(path) && !redacted(target)) throw new Refused('PATH_DENIED');
        if (await x.exists(target)) throw new Refused('NAME_TAKEN');
        await x.files.move(path, target);
        return { path: target };
      }
      // Deleting inside .panel-backups frees the space for good.
      if (first(path) === KEEP) { await x.files.remove(path); return { deleted: true, kept: null }; }
      return { deleted: true, kept: await x.keep(path, 'deleted') };
    },
    async upload({ path, name }, content) {
      path = clean(path);
      const target = join(path, name);
      if (first(target) === KEEP) throw new Refused('PATH_DENIED');
      const level = await guard(target);
      if (target.toLowerCase() === level) throw new Refused('PATH_DENIED');
      if (!await x.files.entries(path)) throw new Refused('NOT_A_FOLDER');
      const old = await x.exists(target);
      if (old?.folder) throw new Refused('NAME_TAKEN');
      const kept = old ? await x.keep(target, 'replaced') : null;
      try { await x.files.put(target, content); } catch (error) { if (kept) await x.files.move(kept, target).catch(() => {}); throw error; }
      return { path: target, kept };
    },
  };
}
