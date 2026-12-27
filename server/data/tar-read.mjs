// Reads .tar archives. Only plain files and folders ever leave one.
import { badArchive } from './archive-rules.mjs';

const BLOCK = 512;
const LARGEST_NOTE = 1 << 20;
const FILES = ['0', '\0'];
const FOLDER = '5';
const LONG_NAME = 'L';
const MORE_ABOUT_THE_NEXT = 'x';
const MORE_ABOUT_ALL = 'g';
const NOTES = [LONG_NAME, MORE_ABOUT_THE_NEXT, MORE_ABOUT_ALL];

/** Yields { name, folder, size, chunks }. Links and devices are refused. */
export async function* untar(source) {
  const input = byteReader(source);
  let noted = {};   // a name or size too long for the header comes in a note before it

  for (let header; (header = await input.exact(BLOCK));) {
    if (header.every(byte => byte === 0)) return;
    if (numberAt(header, 148, 8) !== checksum(header)) throw badArchive();

    const type = String.fromCharCode(header[156]);
    const size = noted.size ?? numberAt(header, 124, 12);
    if (NOTES.includes(type)) {
      noted = { ...noted, ...await readNote(input, type, size) };
      continue;
    }

    const name = noted.name ?? nameIn(header);
    noted = {};
    if (type !== FOLDER && !FILES.includes(type)) throw badArchive();
    yield* entry(input, name, type === FOLDER || name.endsWith('/'), size);
  }
  throw badArchive();   // it ended without its block of zeros: the rest is missing
}

/** The empty bytes that fill the last block of a file. */
export function tarPadding(size) {
  return Buffer.alloc((BLOCK - size % BLOCK) % BLOCK);
}

function byteReader(source) {
  const parts = source[Symbol.asyncIterator]();
  let waiting = Buffer.alloc(0);

  async function more() {
    const { value, done } = await parts.next();
    if (done) return false;
    waiting = waiting.length ? Buffer.concat([waiting, value]) : Buffer.from(value);
    return true;
  }

  function cut(size) {
    const part = waiting.subarray(0, size);
    waiting = waiting.subarray(part.length);
    return part;
  }

  return {
    /** Exactly this many bytes, or null at the clean end of the archive. */
    async exact(size) {
      while (waiting.length < size) {
        if (await more()) continue;
        if (!waiting.length) return null;
        throw badArchive();
      }
      return cut(size);
    },

    async *chunks(size) {
      let left = size;
      while (left > 0) {
        if (!waiting.length && !await more()) throw badArchive();
        const part = cut(left);
        left -= part.length;
        if (part.length) yield part;
      }
    },
  };
}

function numberAt(header, start, length) {
  const isBinary = header[start] & 0x80;
  if (isBinary) {
    const value = header.readBigUInt64BE(start + length - 8);
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw badArchive();
    return Number(value);
  }
  const digits = textAt(header, start, length).trim();
  if (!/^[0-7]*$/.test(digits)) throw badArchive();
  return parseInt(digits || '0', 8);
}

function textAt(header, start, length) {
  const text = header.toString('utf8', start, start + length);
  const end = text.indexOf('\0');
  return end < 0 ? text : text.slice(0, end);
}

/** The checksum is counted as if its own eight places held spaces. */
function checksum(header) {
  let sum = 8 * 32;
  for (const [place, byte] of header.entries()) {
    const isChecksum = place >= 148 && place <= 155;
    if (!isChecksum) sum += byte;
  }
  return sum;
}

async function readNote(input, type, size) {
  if (size > LARGEST_NOTE) throw badArchive();
  const body = Buffer.from(await input.exact(size) ?? '');
  await input.exact(tarPadding(size).length);

  if (type === LONG_NAME) return { name: body.toString().replace(/\0.*$/s, '') };
  if (type === MORE_ABOUT_THE_NEXT) return readRecords(body);
  return {};
}

/** Records of the form "<length> key=value\n". */
function readRecords(body) {
  const found = {};
  for (let at = 0; at < body.length;) {
    const space = body.indexOf(' ', at);
    const length = Number(body.toString('latin1', at, space));
    if (space < 0 || !(length > 0)) throw badArchive();

    const [, key, value] = /^([^=]+)=(.*)\n$/s.exec(body.toString('utf8', space + 1, at + length)) ?? [];
    if (key === 'path') found.name = value;
    if (key === 'size') found.size = Number(value);
    at += length;
  }
  return found;
}

function nameIn(header) {
  const isUstar = textAt(header, 257, 5) === 'ustar' && header[262] === 0;
  const prefix = isUstar ? textAt(header, 345, 155) : '';
  const name = textAt(header, 0, 100);
  return prefix ? `${prefix}/${name}` : name;
}

async function* entry(input, name, folder, size) {
  let left = folder ? 0 : size;

  async function* chunks() {
    for await (const part of input.chunks(left)) {
      left -= part.length;
      yield part;
    }
  }

  yield { name, folder, size, chunks };
  for await (const _ of input.chunks(left)) { /* what nobody read is passed over */ }
  await input.exact(tarPadding(folder ? 0 : size).length);
}
