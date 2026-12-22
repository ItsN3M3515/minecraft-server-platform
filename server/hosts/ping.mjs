import net from 'node:net';

function varint(value) {
  const out = [];
  value >>>= 0;
  do { out.push((value & 127) | (value > 127 ? 128 : 0)); value >>>= 7; } while (value);
  return Buffer.from(out);
}
function readVarint(buffer, at) {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    if (at + i >= buffer.length) return null;
    value |= (buffer[at + i] & 127) << (7 * i);
    if (buffer[at + i] < 128) return [value >>> 0, at + i + 1];
  }
  throw new Error('bad length');
}
const packet = (...parts) => { const body = Buffer.concat(parts); return Buffer.concat([varint(body.length), body]); };

export function split(address, port) {
  const match = /^(\[[0-9a-fA-F:]+\]|[^:[\]\s]+)(?::(\d{1,5}))?$/.exec(address ?? '');
  if (!match || Number(match[2] ?? port) > 65535) throw new Error('An address is name:port');
  return [match[1].replace(/[[\]]/g, ''), Number(match[2] ?? port)];
}

/** The question the game's server list asks. Players stay null when the server hides or garbles them. */
export function ping(address, wait = 4000) {
  const [host, port] = split(address, 25565);
  return new Promise(resolve => {
    const socket = net.connect({ host, port });
    let data = Buffer.alloc(0);
    const end = result => { clearTimeout(timer); socket.destroy(); resolve(result); };
    const timer = setTimeout(end, wait, { state: 'unknown', players: null });
    // Only a refused connection proves that nothing listens. Any other failure is unknown.
    socket.on('error', error => end({ state: error.code === 'ECONNREFUSED' ? 'offline' : 'unknown', players: null }));
    socket.on('close', () => end({ state: 'unknown', players: null }));
    socket.on('connect', () => {
      const name = Buffer.from(host), at = Buffer.alloc(2);
      at.writeUInt16BE(port);
      socket.write(Buffer.concat([packet(varint(0), varint(-1), varint(name.length), name, at, varint(1)), packet(varint(0))]));
    });
    socket.on('data', part => {
      data = Buffer.concat([data, part]);
      try {
        if (data.length > 300_000) throw new Error('too large');
        const length = readVarint(data, 0);
        if (!length || data.length < length[1] + length[0]) return;
        const id = readVarint(data, length[1]), size = readVarint(data, id[1]);
        const p = JSON.parse(data.subarray(size[1], size[1] + size[0]).toString()).players;
        const counted = Number.isSafeInteger(p?.online) && p.online >= 0;
        end({ state: 'online', players: counted ? { online: p.online, max: Number.isSafeInteger(p.max) ? p.max : null, names: (Array.isArray(p.sample) ? p.sample : []).map(s => String(s?.name)) } : null });
      } catch { end({ state: 'unknown', players: null }); }
    });
  });
}
