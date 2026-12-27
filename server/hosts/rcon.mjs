// Any server you can reach over RCON. RCON has no encryption: use it on this machine, a VPN or an SSH tunnel.
import net from 'node:net';
import { Refused } from './errors.mjs';
import { folderFiles } from './folder.mjs';
import { ping, splitAddress } from './ping.mjs';

const GAME_PORT = 25565;
const RCON_PORT = 25575;
const MOST_LINES = 400;

/** Values of the RCON protocol. The ids are our own: the answer to a packet carries the same one. */
const SIGN_IN = { id: 1, type: 3 };
const COMMAND = { id: 2, type: 2 };
const SIGN_IN_ANSWER = 2;
const SMALLEST_PACKET = 10;
const LARGEST_PACKET = 8192;

/** address: where the players connect. rcon: where RCON listens. folder: the server's files, when they are on this machine. */
export function rcon({ address, rcon: rconAddress, password, folder }) {
  if (!address || !rconAddress || !password) throw new Error('rcon needs "address", "rcon" and "password"');
  splitAddress(address, GAME_PORT);
  splitAddress(rconAddress, RCON_PORT);
  const ask = command => send(rconAddress, password, command);

  // Without the server's folder, the console shows what was said through here.
  const lines = [];
  function remember(text) {
    lines.push(...String(text).split('\n').filter(Boolean));
    lines.splice(0, lines.length - MOST_LINES);
  }

  return {
    name: 'RCON',
    ...(folder ? withFolder(folder) : { files: null, log: async () => null, lines: () => [...lines] }),
    cannot: ['server.start', 'server.restart'],
    status: () => ping(address),
    async power(signal) {
      if (signal !== 'stop') throw new Refused('NOT_SUPPORTED');
      await ask('stop');
    },
    async command(command) {
      const colours = /\u00a7./g;
      const reply = (await ask(command)).replace(colours, '');
      remember(`> ${command}`);
      remember(reply);
      return reply;
    },
    /** A command that the console does not show. */
    quiet: ask,
  };
}

function withFolder(folder) {
  const own = folderFiles(folder);
  return { ...own, settled: own.quiet };
}

/** Signs in, sends one command and answers with the reply. */
export function send(address, password, command, patience = 8000) {
  const [host, port] = splitAddress(address, RCON_PORT);
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    let data = Buffer.alloc(0);
    let isSignedIn = false;
    let isDone = false;

    const timer = setTimeout(fail, patience, 'HOST_UNREACHABLE');
    function finish() {
      isDone = true;
      clearTimeout(timer);
      socket.destroy();
    }
    function fail(code) {
      finish();
      reject(new Refused(code, 502));
    }

    function handle({ id, type, text }) {
      if (isSignedIn) {
        if (id !== COMMAND.id) return;
        finish();
        resolve(text);
        return;
      }
      if (type !== SIGN_IN_ANSWER) return;
      if (id !== SIGN_IN.id) return fail('HOST_KEY_REFUSED');
      isSignedIn = true;
      socket.write(packet(COMMAND, command));
    }

    socket.on('error', () => fail('HOST_UNREACHABLE'));
    socket.on('close', () => fail('HOST_UNREACHABLE'));
    socket.on('connect', () => socket.write(packet(SIGN_IN, password)));
    socket.on('data', part => {
      data = Buffer.concat([data, part]);
      while (!isDone && data.length >= 4) {
        const size = data.readInt32LE(0);
        if (size < SMALLEST_PACKET || size > LARGEST_PACKET) return fail('HOST_ANSWER_UNREADABLE');
        if (data.length < 4 + size) return;
        const received = readPacket(data, size);
        data = data.subarray(4 + size);
        handle(received);
      }
    });
  });
}

// A packet: size, id and type of 4 bytes each, the text, and two zero bytes. The size does not count itself.

function packet({ id, type }, text) {
  const body = Buffer.from(text);
  const out = Buffer.alloc(14 + body.length);
  out.writeInt32LE(10 + body.length, 0);
  out.writeInt32LE(id, 4);
  out.writeInt32LE(type, 8);
  body.copy(out, 12);
  return out;
}

function readPacket(data, size) {
  return {
    id: data.readInt32LE(4),
    type: data.readInt32LE(8),
    text: data.toString('utf8', 12, 2 + size),
  };
}
