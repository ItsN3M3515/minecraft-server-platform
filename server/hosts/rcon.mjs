import net from 'node:net';
import { Refused } from './errors.mjs';
import { folderFiles } from './folder.mjs';
import { ping, split } from './ping.mjs';

function packet(id, type, text) {
  const body = Buffer.from(text), out = Buffer.alloc(14 + body.length);
  out.writeInt32LE(10 + body.length, 0); out.writeInt32LE(id, 4); out.writeInt32LE(type, 8); body.copy(out, 12);
  return out;
}

export function send(address, password, command, wait = 8000) {
  const [host, port] = split(address, 25575);
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    let data = Buffer.alloc(0), signedIn = false;
    const end = (error, value) => { clearTimeout(timer); socket.destroy(); error ? reject(new Refused(error, 502)) : resolve(value); };
    const timer = setTimeout(end, wait, 'HOST_UNREACHABLE');
    socket.on('error', () => end('HOST_UNREACHABLE'));
    socket.on('close', () => end('HOST_UNREACHABLE'));
    socket.on('connect', () => socket.write(packet(1, 3, password)));
    socket.on('data', part => {
      data = Buffer.concat([data, part]);
      while (data.length >= 4) {
        const size = data.readInt32LE(0);
        if (size < 10 || size > 8192) return end('HOST_ANSWER_UNREADABLE');
        if (data.length < 4 + size) return;
        const id = data.readInt32LE(4), type = data.readInt32LE(8), text = data.toString('utf8', 12, 2 + size);
        data = data.subarray(4 + size);
        if (!signedIn) {
          if (type !== 2) continue;
          if (id !== 1) return end('HOST_KEY_REFUSED');
          signedIn = true;
          socket.write(packet(2, 2, command));
        } else if (id === 2) return end(null, text);
      }
    });
  });
}

/** Any server you can reach over RCON. RCON has no encryption: use it on this machine, a VPN or an SSH tunnel. */
export function rcon({ address, rcon: at, password, folder }) {
  if (!address || !at || !password) throw new Error('rcon needs "address", "rcon" and "password"');
  split(address, 25565); split(at, 25575);
  const lines = [];   // without the server's folder, the console shows what was said through here
  const say = text => { lines.push(...String(text).split('\n').filter(Boolean)); lines.splice(0, lines.length - 400); };
  const own = folder ? folderFiles(folder) : null;
  return {
    name: 'RCON', ...(own ? { ...own, settled: own.quiet } : { files: null, log: async () => null, lines: () => [...lines] }),
    cannot: ['server.start', 'server.restart'],
    status: () => ping(address),
    async power(signal) {
      if (signal !== 'stop') throw new Refused('NOT_SUPPORTED');
      await send(at, password, 'stop');
    },
    async command(command) {
      const reply = (await send(at, password, command)).replace(/\u00a7./g, '');
      say(`> ${command}`); say(reply);
      return reply;
    },
    quiet: command => send(at, password, command),
  };
}
