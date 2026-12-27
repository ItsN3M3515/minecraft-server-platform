// Reads .zip archives. A source is { size, read(at, length) }.
import { open } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { createInflateRaw } from 'node:zlib';
import { badArchive } from './archive-rules.mjs';

const END = Buffer.from([0x50, 0x4b, 5, 6]);
const LARGE_END_PLACE = Buffer.from([0x50, 0x4b, 6, 7]);
const LARGE_END = 0x06064b50;
const LIST_ENTRY = 0x02014b50;
const FILE_HEADER = 0x04034b50;
/** The end mark is 22 bytes, with a comment of at most 65,535 after it. */
const LONGEST_END = 65557;

/** A number that did not fit is written as all ones; the real one is elsewhere. */
const ELSEWHERE_16 = 0xffff;
const ELSEWHERE_32 = 0xffffffff;
const LARGE_NUMBERS = 1;

const STORED = 0;
const DEFLATED = 8;
const SYMBOLIC_LINK = 0xa;

const MOST_ENTRIES = 2_000_000;
const LONGEST_LIST = 512 << 20;
const PART = 1 << 20;

export function fromBuffer(data) {
  return { size: data.length, read: async (at, length) => data.subarray(at, at + length) };
}

export async function fromFile(file) {
  const handle = await open(file);
  return {
    size: (await handle.stat()).size,
    close: () => handle.close(),
    async read(at, length) {
      const data = Buffer.alloc(length);
      const { bytesRead } = await handle.read(data, 0, length, at);
      if (bytesRead !== length) throw badArchive();
      return data;
    },
  };
}

/** One small file out of a zip, or null. */
export async function zipText(source, name, limit = 1 << 20) {
  const entry = (await zipEntries(source)).find(each => each.name === name);
  if (!entry || entry.size > limit) return null;

  const parts = [];
  for await (const part of zipChunks(source, entry)) parts.push(part);
  return Buffer.concat(parts).toString('utf8');
}

export async function zipEntries(source) {
  const { count, length, start } = await findList(source);
  if (count > MOST_ENTRIES || length > LONGEST_LIST) throw badArchive();

  const list = await source.read(start, length);
  const entries = [];
  let at = 0;
  for (let number = 0; number < count; number++) {
    const { entry, next } = readEntry(list, at);
    entries.push(entry);
    at = next;
  }
  return entries;
}

async function findList(source) {
  const tailLength = Math.min(source.size, LONGEST_END);
  const tail = await source.read(source.size - tailLength, tailLength);
  const at = tail.lastIndexOf(END);
  if (at < 0) throw badArchive();

  const count = tail.readUInt16LE(at + 10);
  const length = tail.readUInt32LE(at + 12);
  const start = tail.readUInt32LE(at + 16);
  const isElsewhere = count === ELSEWHERE_16 || length === ELSEWHERE_32 || start === ELSEWHERE_32;
  return isElsewhere ? findLargeList(source, tail) : { count, length, start };
}

async function findLargeList(source, tail) {
  const at = tail.lastIndexOf(LARGE_END_PLACE);
  if (at < 0) throw badArchive();

  const end = await source.read(Number(tail.readBigUInt64LE(at + 8)), 56);
  if (end.readUInt32LE(0) !== LARGE_END) throw badArchive();
  return {
    count: Number(end.readBigUInt64LE(32)),
    length: Number(end.readBigUInt64LE(40)),
    start: Number(end.readBigUInt64LE(48)),
  };
}

function readEntry(list, at) {
  if (at + 46 > list.length || list.readUInt32LE(at) !== LIST_ENTRY) throw badArchive();
  const nameLength = list.readUInt16LE(at + 28);
  const extraLength = list.readUInt16LE(at + 30);
  const commentLength = list.readUInt16LE(at + 32);
  const extraStart = at + 46 + nameLength;
  const extraEnd = extraStart + extraLength;

  const name = list.toString('utf8', at + 46, extraStart);
  const entry = {
    name,
    method: list.readUInt16LE(at + 10),
    packed: list.readUInt32LE(at + 20),
    size: list.readUInt32LE(at + 24),
    offset: list.readUInt32LE(at + 42),
    folder: name.endsWith('/'),
    hidden: Boolean(list.readUInt16LE(at + 8) & 1),
    link: (list.readUInt32LE(at + 38) >>> 28) === SYMBOLIC_LINK,
  };
  readLargeNumbers(list, extraStart, extraEnd, entry);
  return { entry, next: extraEnd + commentLength };
}

function readLargeNumbers(list, start, end, entry) {
  let at = start;
  while (at + 4 <= end) {
    const kind = list.readUInt16LE(at);
    if (kind === LARGE_NUMBERS) takeLargeNumbers(list, at + 4, entry);
    at += 4 + list.readUInt16LE(at + 2);
  }
}

/** Only the numbers that did not fit are there, always in this order. */
function takeLargeNumbers(list, start, entry) {
  let at = start;
  for (const key of ['size', 'packed', 'offset']) {
    if (entry[key] !== ELSEWHERE_32) continue;
    entry[key] = Number(list.readBigUInt64LE(at));
    at += 8;
  }
}

export async function* zipChunks(source, entry) {
  const isReadable = [STORED, DEFLATED].includes(entry.method);
  if (entry.hidden || entry.link || !isReadable) throw badArchive();

  const packed = Readable.from(packedParts(source, await contentStart(source, entry), entry.packed));
  const content = entry.method === DEFLATED ? inflated(packed) : packed;
  let sent = 0;
  try {
    for await (const part of content) {
      sent += part.length;
      if (sent > entry.size) throw badArchive();
      yield part;
    }
  } catch {
    throw badArchive();
  } finally {
    packed.destroy();
  }
  if (sent !== entry.size) throw badArchive();
}

async function contentStart(source, entry) {
  const header = await source.read(entry.offset, 30);
  if (header.length < 30 || header.readUInt32LE(0) !== FILE_HEADER) throw badArchive();
  const nameLength = header.readUInt16LE(26);
  const extraLength = header.readUInt16LE(28);
  return entry.offset + 30 + nameLength + extraLength;
}

async function* packedParts(source, start, size) {
  for (let at = 0; at < size; at += PART) {
    yield await source.read(start + at, Math.min(PART, size - at));
  }
}

function inflated(packed) {
  const inflate = createInflateRaw();
  packed.on('error', error => inflate.destroy(error));
  return packed.pipe(inflate);
}
