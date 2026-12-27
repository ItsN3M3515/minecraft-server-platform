// Writes .tar archives.
import { Refused } from '../hosts/errors.mjs';
import { tarPadding } from './tar-read.mjs';

const BLOCK = 512;
const LONGEST_NAME = 100;
/** A size from here on does not fit in the header's eleven octal digits. */
const TOO_LARGE_FOR_OCTAL = 8 ** 11;
const FILE = '0';
const FOLDER = '5';
const MORE_ABOUT_THE_NEXT = 'x';

/** items: async list of { name, folder, size, time, open() }. The size must be right: a file that changed meanwhile stops it. */
export async function* tar(items) {
  for await (const item of items) {
    const name = item.folder ? item.name + '/' : item.name;
    if (Buffer.byteLength(name) > LONGEST_NAME) yield* longName(name);

    const size = item.folder ? 0 : item.size;
    yield header(name, size, item.folder ? FOLDER : FILE, item.time ?? Date.now());
    if (!item.folder) yield* content(item);
  }
  yield Buffer.alloc(2 * BLOCK);
}

function* longName(name) {
  const text = Buffer.from(record('path', name));
  yield header('PaxHeader', text.length, MORE_ABOUT_THE_NEXT, 0);
  yield text;
  yield tarPadding(text.length);
}

/** "<length> key=value", where the length also counts its own digits. */
function record(key, value) {
  const rest = ` ${key}=${value}\n`;
  const restLength = Buffer.byteLength(rest);

  let length = restLength;
  while (String(length).length + restLength !== length) length = String(length).length + restLength;
  return length + rest;
}

function header(name, size, type, time) {
  const block = Buffer.alloc(BLOCK);
  block.write(name, 0, LONGEST_NAME, 'utf8');
  octal(type === FOLDER ? 0o755 : 0o644, 8).copy(block, 100);
  octal(0, 8).copy(block, 108);   // owner
  octal(0, 8).copy(block, 116);   // group
  writeSize(block, size);
  octal(Math.max(0, Math.floor(time / 1000)), 12).copy(block, 136);
  block.write(type, 156);
  block.write('ustar\x0000', 257, 'latin1');

  // The checksum is counted as if its own eight places held spaces.
  block.fill(' ', 148, 156);
  const sum = block.reduce((total, byte) => total + byte, 0);
  block.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  return block;
}

function octal(value, size) {
  return Buffer.from(value.toString(8).padStart(size - 1, '0') + '\0');
}

function writeSize(block, size) {
  if (size < TOO_LARGE_FOR_OCTAL) {
    octal(size, 12).copy(block, 124);
    return;
  }
  block[124] = 0x80;   // says that a plain binary number follows
  block.writeBigUInt64BE(BigInt(size), 128);
}

async function* content(item) {
  let sent = 0;
  for await (const part of await item.open()) {
    sent += part.length;
    if (sent > item.size) break;
    yield part;
  }
  if (sent !== item.size) throw new Refused('BACKUP_FAILED');
  yield tarPadding(item.size);
}
