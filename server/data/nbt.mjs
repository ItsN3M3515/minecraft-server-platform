// Reads NBT, Minecraft's own data format.
import { gunzipSync } from 'node:zlib';

const GZIP = 0x1f;
const LARGEST = 16 << 20;
const DEEPEST = 64;
const LONGEST_LIST = 1_000_000;

const END = 0;
const BYTE = 1;
const SHORT = 2;
const INT = 3;
const LONG = 4;
const FLOAT = 5;
const DOUBLE = 6;
const BYTE_ARRAY = 7;
const STRING = 8;
const LIST = 9;
const COMPOUND = 10;
const INT_ARRAY = 11;
const LONG_ARRAY = 12;

/** A byte keeps its own kind, because Minecraft writes yes and no this way. */
export class Byte {
  constructor(value) { this.value = value; }
}

/** Numbers too large for JavaScript and long arrays come back as null. */
export function readNbt(raw) {
  const input = dataReader(raw[0] === GZIP ? gunzipSync(raw, { maxOutputLength: LARGEST }) : raw);
  const kind = input.kind();
  input.string();   // the name of the whole, always empty in practice
  return readValue(input, kind, 0);
}

const damaged = () => new Error('Damaged data');

function dataReader(data) {
  let at = 0;

  /** Moves past this many bytes; answers where they start. */
  function take(size) {
    if (size < 0 || at + size > data.length) throw damaged();
    at += size;
    return at - size;
  }

  return {
    take,
    kind: () => data[take(1)],
    byte: () => data.readInt8(take(1)),
    short: () => data.readInt16BE(take(2)),
    int: () => data.readInt32BE(take(4)),
    long: () => data.readBigInt64BE(take(8)),
    float: () => data.readFloatBE(take(4)),
    double: () => data.readDoubleBE(take(8)),
    string() {
      const length = data.readUInt16BE(take(2));
      const start = take(length);
      return data.toString('utf8', start, start + length);
    },
  };
}

function readValue(input, kind, depth) {
  if (depth > DEEPEST) throw damaged();
  switch (kind) {
    case BYTE: return new Byte(input.byte());
    case SHORT: return input.short();
    case INT: return input.int();
    case LONG: return safeNumber(input.long());
    case FLOAT: return input.float();
    case DOUBLE: return input.double();
    case STRING: return input.string();
    case LIST: return readList(input, depth);
    case COMPOUND: return readCompound(input, depth);
    case BYTE_ARRAY: return skipArray(input, 1);
    case INT_ARRAY: return skipArray(input, 4);
    case LONG_ARRAY: return skipArray(input, 8);
    default: throw damaged();
  }
}

function safeNumber(large) {
  const number = Number(large);
  return Number.isSafeInteger(number) ? number : null;
}

function readList(input, depth) {
  const kind = input.kind();
  const length = readLength(input);
  const hasNoKind = kind === END && length > 0;
  if (length > LONGEST_LIST || hasNoKind) throw damaged();
  return Array.from({ length }, () => readValue(input, kind, depth + 1));
}

function readLength(input) {
  return Math.max(0, input.int());
}

function readCompound(input, depth) {
  const compound = Object.create(null);
  for (let kind; (kind = input.kind()) !== END;) {
    const name = input.string();
    compound[name] = readValue(input, kind, depth + 1);
  }
  return compound;
}

function skipArray(input, itemSize) {
  input.take(readLength(input) * itemSize);
  return null;
}
