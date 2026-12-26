// Reads .zip and .tar, writes .tar. Only plain files and folders ever leave an archive.
import { open, mkdir, statfs } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { createGunzip, createInflateRaw } from 'node:zlib';
import { Readable } from 'node:stream';
import { Refused } from '../hosts/errors.mjs';
import { windowsTrick } from '../hosts/http.mjs';

const RESERVE = 1 << 30;
const bad = () => new Refused('BAD_ARCHIVE');

/** The parts of a name inside an archive, or a refusal when it points outside. */
export function safeName(name, windows = process.platform === 'win32') {
  const list = name.replaceAll('\\', '/').split('/').filter(p => p && p !== '.');
  if (/^[/\\]|^[A-Za-z]:|\0/.test(name) || list.includes('..') || windows && list.some(windowsTrick)) throw bad();
  return list;
}

// ---- tar ----
const octal = (value, size) => Buffer.from(value.toString(8).padStart(size - 1, '0') + '\0');
const padding = size => Buffer.alloc((512 - size % 512) % 512);
function header(name, size, type, time) {
  const h = Buffer.alloc(512);
  h.write(name, 0, 100, 'utf8');
  octal(type === '5' ? 0o755 : 0o644, 8).copy(h, 100); octal(0, 8).copy(h, 108); octal(0, 8).copy(h, 116);
  if (size < 8 ** 11) octal(size, 12).copy(h, 124); else { h[124] = 0x80; h.writeBigUInt64BE(BigInt(size), 128); }
  octal(Math.max(0, Math.floor(time / 1000)), 12).copy(h, 136);
  h.fill(32, 148, 156); h.write(type, 156); h.write('ustar\x0000', 257, 'latin1');
  let sum = 0; for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  return h;
}
function record(key, value) {
  const rest = ` ${key}=${value}\n`; let n = Buffer.byteLength(rest);
  while (String(n).length + Buffer.byteLength(rest) !== n) n = String(n).length + Buffer.byteLength(rest);
  return n + rest;
}
/** items: async list of { name, folder, size, time, open() }. The size must be right: a file that changed meanwhile stops it. */
export async function* tar(items) {
  for await (const item of items) {
    const name = item.folder ? item.name + '/' : item.name;
    if (Buffer.byteLength(name) > 100) { const long = Buffer.from(record('path', name)); yield header('PaxHeader', long.length, 'x', 0); yield long; yield padding(long.length); }
    yield header(name, item.folder ? 0 : item.size, item.folder ? '5' : '0', item.time ?? Date.now());
    if (item.folder) continue;
    let sent = 0;
    for await (const part of await item.open()) { sent += part.length; if (sent > item.size) break; yield part; }
    if (sent !== item.size) throw new Refused('BACKUP_FAILED');
    yield padding(item.size);
  }
  yield Buffer.alloc(1024);
}

function reader(source) {
  const it = source[Symbol.asyncIterator](); let have = Buffer.alloc(0);
  const more = async () => { const { value, done } = await it.next(); if (done) return false; have = have.length ? Buffer.concat([have, value]) : Buffer.from(value); return true; };
  return {
    async exact(n) { while (have.length < n) if (!await more()) { if (!have.length) return null; throw bad(); } const out = have.subarray(0, n); have = have.subarray(n); return out; },
    async *chunks(n) { while (n > 0) { if (!have.length && !await more()) throw bad(); const out = have.subarray(0, n); have = have.subarray(out.length); n -= out.length; if (out.length) yield out; } },
  };
}
const field = (h, a, n) => { const s = h.toString('utf8', a, a + n), end = s.indexOf('\0'); return end < 0 ? s : s.slice(0, end); };
function number(h, a, n) {
  if (h[a] & 0x80) { const v = h.readBigUInt64BE(a + n - 8); if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw bad(); return Number(v); }
  const v = field(h, a, n).trim(); if (!/^[0-7]*$/.test(v)) throw bad(); return parseInt(v || '0', 8);
}
/** Yields { name, folder, size, chunks }. Links and devices are refused. */
export async function* untar(source) {
  const r = reader(source); let long = null, size = null;
  for (let h; (h = await r.exact(512));) {
    if (h.every(b => b === 0)) return;
    let sum = 256; for (let i = 0; i < 512; i++) if (i < 148 || i > 155) sum += h[i];
    if (number(h, 148, 8) !== sum) throw bad();
    const type = String.fromCharCode(h[156]), n = size ?? number(h, 124, 12);
    if ('xLg'.includes(type)) {
      if (n > 1 << 20) throw bad();
      const body = Buffer.from(await r.exact(n) ?? ''); await r.exact(padding(n).length);
      if (type === 'L') long = body.toString().replace(/\0.*$/s, '');
      if (type === 'x') for (let at = 0; at < body.length;) {
        const space = body.indexOf(32, at), length = Number(body.toString('latin1', at, space)); if (!(length > 0) || space < 0) throw bad();
        const [, key, value] = /^([^=]+)=(.*)\n$/s.exec(body.toString('utf8', space + 1, at + length)) ?? []; at += length;
        if (key === 'path') long = value; if (key === 'size') size = Number(value);
      }
      continue;
    }
    const prefix = field(h, 257, 5) === 'ustar' && h[262] === 0 ? field(h, 345, 155) : '', name = long ?? (prefix ? prefix + '/' : '') + field(h, 0, 100);
    long = size = null;
    if (!['0', '\0', '5'].includes(type)) throw bad();
    const folder = type === '5' || name.endsWith('/'); let left = !folder && n;
    yield { name, folder, size: n, async *chunks() { for await (const part of r.chunks(left)) { left -= part.length; yield part; } } };
    if (left) for await (const _ of r.chunks(left)) { /* passed over */ }
    await r.exact(padding(folder ? 0 : n).length);
  }
  throw bad();   // it ended without its block of zeros: the rest is missing
}

// ---- zip ----
/** source: { size, read(at, length) }. */
export async function zipEntries(source) {
  const tail = Math.min(source.size, 65557), end = await source.read(source.size - tail, tail), at = end.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (at < 0) throw bad();
  let count = end.readUInt16LE(at + 10), length = end.readUInt32LE(at + 12), start = end.readUInt32LE(at + 16);
  if (count === 0xffff || length === 0xffffffff || start === 0xffffffff) {
    const where = end.lastIndexOf(Buffer.from([0x50, 0x4b, 6, 7])); if (where < 0) throw bad();
    const big = await source.read(Number(end.readBigUInt64LE(where + 8)), 56); if (big.readUInt32LE(0) !== 0x06064b50) throw bad();
    count = Number(big.readBigUInt64LE(32)); length = Number(big.readBigUInt64LE(40)); start = Number(big.readBigUInt64LE(48));
  }
  if (count > 2_000_000 || length > 512 << 20) throw bad();
  const list = await source.read(start, length), out = [];
  for (let p = 0, i = 0; i < count; i++) {
    if (p + 46 > list.length || list.readUInt32LE(p) !== 0x02014b50) throw bad();
    const names = list.readUInt16LE(p + 28), extra = list.readUInt16LE(p + 30), note = list.readUInt16LE(p + 32), name = list.toString('utf8', p + 46, p + 46 + names);
    const e = { name, method: list.readUInt16LE(p + 10), packed: list.readUInt32LE(p + 20), size: list.readUInt32LE(p + 24), offset: list.readUInt32LE(p + 42), folder: name.endsWith('/'),
      hidden: Boolean(list.readUInt16LE(p + 8) & 1), link: (list.readUInt32LE(p + 38) >>> 28) === 0xa };
    for (let q = p + 46 + names, stop = q + extra; q + 4 <= stop; q += 4 + list.readUInt16LE(q + 2)) if (list.readUInt16LE(q) === 1) {
      let f = q + 4; for (const key of ['size', 'packed', 'offset']) if (e[key] === 0xffffffff) { e[key] = Number(list.readBigUInt64LE(f)); f += 8; }
    }
    out.push(e); p += 46 + names + extra + note;
  }
  return out;
}
export async function* zipChunks(source, e) {
  if (e.hidden || e.link || ![0, 8].includes(e.method)) throw bad();
  const head = await source.read(e.offset, 30); if (head.length < 30 || head.readUInt32LE(0) !== 0x04034b50) throw bad();
  const start = e.offset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
  const raw = Readable.from((async function* () { for (let at = 0; at < e.packed; at += 1 << 20) yield await source.read(start + at, Math.min(1 << 20, e.packed - at)); })());
  let n = 0;
  const flow = e.method ? raw.on('error', error => out.destroy(error)).pipe(createInflateRaw()) : raw; const out = flow;
  try { for await (const part of flow) { if ((n += part.length) > e.size) throw bad(); yield part; } } catch { throw bad(); } finally { raw.destroy(); }
  if (n !== e.size) throw bad();
}
export const fromBuffer = b => ({ size: b.length, read: async (at, n) => b.subarray(at, at + n) });
export async function fromFile(file) {
  const handle = await open(file);
  return { size: (await handle.stat()).size, close: () => handle.close(), async read(at, n) { const b = Buffer.alloc(n), { bytesRead } = await handle.read(b, 0, n, at); if (bytesRead !== n) throw bad(); return b; } };
}
/** One small file out of a zip, or null. */
export async function zipText(source, name, limit = 1 << 20) {
  const e = (await zipEntries(source)).find(x => x.name === name);
  if (!e || e.size > limit) return null;
  const parts = []; for await (const part of zipChunks(source, e)) parts.push(part);
  return Buffer.concat(parts).toString('utf8');
}

// ---- unpacking to this computer's disk ----
export async function requireSpace(folder, size) {
  const { bavail, bsize } = await statfs(folder);
  if (bavail * bsize < size + RESERVE) throw new Refused('DISK_FULL');
}
/** wanted(name): false leaves a file out. */
export async function unpack(file, kind, folder, wanted = () => true) {
  async function place(name, isFolder, chunks, size) {
    const list = safeName(name); if (!list.length || !wanted(list.join('/'))) return;
    const target = path.join(folder, ...list);
    if (isFolder) return void await mkdir(target, { recursive: true });
    await requireSpace(folder, size);
    await mkdir(path.dirname(target), { recursive: true });
    const out = await open(target, 'wx', 0o600).catch(() => { throw bad(); });
    try { for await (const part of chunks()) await out.write(part); } finally { await out.close(); }
  }
  if (kind === '.zip') {
    const source = await fromFile(file);
    try {
      const list = await zipEntries(source);
      await requireSpace(folder, list.reduce((n, e) => n + e.size, 0));
      for (const e of list) await place(e.name, e.folder, () => zipChunks(source, e), e.size);
    } finally { await source.close(); }
    return;
  }
  const raw = createReadStream(file), flow = kind === '.tar' ? raw : raw.on('error', error => flow.destroy(error)).pipe(createGunzip());
  try { for await (const e of untar(flow)) await place(e.name, e.folder, e.chunks, e.size); }
  catch (error) { throw error instanceof Refused ? error : bad(); } finally { raw.destroy(); }
}
