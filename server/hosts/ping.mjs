// The question that the game's own server list asks: is the server up, and who plays?
import net from 'node:net';

const USUAL_PORT = 25565;
const LARGEST_ANSWER = 300_000;
const NOBODY_KNOWS = { state: 'unknown', players: null };
/** Values of the game's protocol. */
const HELLO = 0;
const ANY_VERSION = -1;
const ASK_STATUS = 1;

/** Players stay null when the server hides or garbles them. */
export function ping(address, patience = 4000) {
  const [host, port] = splitAddress(address, USUAL_PORT);
  return new Promise(resolve => {
    const socket = net.connect({ host, port });
    let data = Buffer.alloc(0);
    const timer = setTimeout(end, patience, NOBODY_KNOWS);
    function end(result) {
      clearTimeout(timer);
      socket.destroy();
      resolve(result);
    }

    // Only a refused connection proves that nothing listens. Any other failure is unknown.
    socket.on('error', error => end({ state: error.code === 'ECONNREFUSED' ? 'offline' : 'unknown', players: null }));
    socket.on('close', () => end(NOBODY_KNOWS));
    socket.on('connect', () => socket.write(question(host, port)));
    socket.on('data', part => {
      data = Buffer.concat([data, part]);
      try {
        const answer = readAnswer(data);
        if (answer !== undefined) end({ state: 'online', players: playersIn(answer) });
      } catch {
        end(NOBODY_KNOWS);
      }
    });
  });
}

/** "name:port" as [name, port]. An IPv6 address stands in [ ]. */
export function splitAddress(address, usualPort) {
  const match = /^(\[[0-9a-fA-F:]+\]|[^:[\]\s]+)(?::(\d{1,5}))?$/.exec(address ?? '');
  const port = Number(match?.[2] ?? usualPort);
  if (!match || port > 65535) throw new Error('An address is name:port');
  return [match[1].replace(/[[\]]/g, ''), port];
}

function question(host, port) {
  const name = Buffer.from(host);
  const portBytes = Buffer.alloc(2);
  portBytes.writeUInt16BE(port);
  const hello = packet(varint(HELLO), varint(ANY_VERSION), varint(name.length), name, portBytes, varint(ASK_STATUS));
  return Buffer.concat([hello, packet(varint(0))]);
}

function packet(...fields) {
  const body = Buffer.concat(fields);
  return Buffer.concat([varint(body.length), body]);
}

/** The answer's JSON, or undefined while a part of it is still on its way. */
function readAnswer(data) {
  if (data.length > LARGEST_ANSWER) throw new Error('too large');
  const length = readVarint(data, 0);
  if (!length || data.length < length.end + length.value) return undefined;

  const id = readVarint(data, length.end);
  const size = readVarint(data, id.end);
  return JSON.parse(data.subarray(size.end, size.end + size.value).toString());
}

function playersIn({ players }) {
  const isCounted = Number.isSafeInteger(players?.online) && players.online >= 0;
  if (!isCounted) return null;
  const sample = Array.isArray(players.sample) ? players.sample : [];
  return {
    online: players.online,
    max: Number.isSafeInteger(players.max) ? players.max : null,
    names: sample.map(player => String(player?.name)),
  };
}

// The game writes numbers with 7 bits in each byte; the highest bit says that more follows.

function varint(number) {
  const out = [];
  let rest = number >>> 0;
  do {
    const hasMore = rest > 127;
    out.push((rest & 127) | (hasMore ? 128 : 0));
    rest >>>= 7;
  } while (rest);
  return Buffer.from(out);
}

/** { value, end }, or null when the number is not complete. */
function readVarint(buffer, start) {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    if (start + i >= buffer.length) return null;
    const byte = buffer[start + i];
    value |= (byte & 127) << (7 * i);
    if (byte < 128) return { value: value >>> 0, end: start + i + 1 };
  }
  throw new Error('bad length');
}
