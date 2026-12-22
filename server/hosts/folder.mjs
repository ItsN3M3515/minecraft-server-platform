import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Refused } from './errors.mjs';
import { parts, windowsTrick } from './http.mjs';

const absent = value => error => { if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return value; throw error; };

/** The files of a server on this machine, never outside its folder. Links inside it are not followed. */
export function folderFiles(folder, { windows = process.platform === 'win32' } = {}) {
  if (!path.isAbsolute(folder ?? '')) throw new Error('"folder" must be a full path');
  async function inside(name) {
    let full = folder;
    for (const part of parts(name)) {
      if (windows && windowsTrick(part)) throw new Refused('PATH_DENIED', 400);
      full = path.join(full, part);
      if ((await lstat(full).catch(absent(null)))?.isSymbolicLink()) throw new Refused('PATH_DENIED', 400);
    }
    return full;
  }
  const files = {
    async entries(name) {
      const full = await inside(name), list = await readdir(full, { withFileTypes: true }).catch(absent(null));
      if (!list) return null;
      const out = [];
      for (const e of list) {
        if (!e.isFile() && !e.isDirectory() || e.name.endsWith('.panel-tmp')) continue;
        const info = await lstat(path.join(full, e.name)).catch(absent(null));
        if (info) out.push({ name: e.name, folder: e.isDirectory(), size: e.isDirectory() ? null : info.size, modified: info.mtimeMs });
      }
      return out;
    },
    async open(name) {
      const full = await inside(name), info = await lstat(full).catch(absent(null));
      return info?.isFile() ? createReadStream(full) : null;
    },
    async read(name, limit = 8_000_000) {
      const file = await open(await inside(name)).catch(absent(null));
      if (!file) return null;
      try {
        const info = await file.stat();
        if (!info.isFile()) return null;
        if (info.size > limit) throw new Refused('FILE_TOO_LARGE', 502);
        return await file.readFile();
      } finally { await file.close(); }
    },
    async put(name, content) {
      const full = await inside(name), temporary = `${full}.${randomBytes(6).toString('hex')}.panel-tmp`;
      const out = await open(temporary, 'wx', 0o640);
      try {
        try { if (content instanceof Blob) for await (const part of content.stream()) await out.write(part); else await out.writeFile(content); await out.sync(); } finally { await out.close(); }
        await rename(temporary, full);
      } catch (error) { await rm(temporary, { force: true }); throw error; }
    },
    async mkdir(name) { await mkdir(await inside(name), { recursive: true, mode: 0o750 }); },
    async remove(name) { if (!parts(name).length) throw new Refused('PATH_DENIED'); await rm(await inside(name), { recursive: true, force: true }); },
    async move(from, to) { await rename(await inside(from), await inside(to)); },
  };
  return {
    files,
    /** A server that is starting does not answer yet, but it writes its log. */
    async quiet() {
      const info = await lstat(await inside('logs/latest.log')).catch(absent(null));
      return !info || Date.now() - info.mtimeMs > 60000;
    },
    async log() {
      const file = await open(await inside('logs/latest.log')).catch(absent(null));
      if (!file) return { id: '0', start: 0, data: Buffer.alloc(0) };
      try {
        const info = await file.stat(), length = Math.min(info.size, 262144), start = info.size - length;
        const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, start);
        return { id: String(info.ino).slice(0, 20), start, data: buffer.subarray(0, bytesRead) };
      } finally { await file.close(); }
    },
  };
}
