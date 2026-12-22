import { gunzipSync } from 'node:zlib';

export class Byte { constructor(value) { this.value = value; } }

/** Reads Minecraft's own data format. Numbers too large for JavaScript and long arrays come back as null. */
export function readNbt(raw) {
  const data = raw[0] === 0x1f ? gunzipSync(raw, { maxOutputLength: 16 << 20 }) : raw;
  let at = 0;
  const take = n => { if (n < 0 || at + n > data.length) throw new Error('Damaged data'); at += n; return at - n; };
  const text = () => { const n = data.readUInt16BE(take(2)); return data.toString('utf8', take(n), at); };
  const count = () => Math.max(0, data.readInt32BE(take(4)));
  const skip = size => { take(count() * size); return null; };
  function value(kind, depth) {
    if (depth > 64) throw new Error('Damaged data');
    switch (kind) {
      case 1: return new Byte(data.readInt8(take(1)));
      case 2: return data.readInt16BE(take(2));
      case 3: return data.readInt32BE(take(4));
      case 4: { const n = Number(data.readBigInt64BE(take(8))); return Number.isSafeInteger(n) ? n : null; }
      case 5: return data.readFloatBE(take(4));
      case 6: return data.readDoubleBE(take(8));
      case 7: return skip(1);
      case 8: return text();
      case 9: { const inner = data[take(1)], n = count(); if (n > 1_000_000 || !inner && n) throw new Error('Damaged data'); return Array.from({ length: n }, () => value(inner, depth + 1)); }
      case 10: {
        const out = Object.create(null);
        for (let tag; (tag = data[take(1)]);) { const name = text(); out[name] = value(tag, depth + 1); }
        return out;
      }
      case 11: return skip(4);
      case 12: return skip(8);
      default: throw new Error('Damaged data');
    }
  }
  const kind = data[take(1)]; text();
  return value(kind, 0);
}
