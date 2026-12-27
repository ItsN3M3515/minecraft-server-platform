// A pretend Minecraft server: its state, commands, log, answer for the server list, and RCON.
import { appendFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline';

const LOG = 'logs/latest.log';
const TIME_TO_CHANGE_STATE = 60;

const RCON_LOGIN = 3;
const RCON_LOGIN_ANSWER = 2;
const RCON_COMMAND = 2;
const RCON_ANSWER = 0;
const RCON_REFUSED = -1;

export class Game {
  state = 'offline';
  players = [];
  heard = [];
  isSilentAboutSaving = false;

  constructor(folder) {
    this.folder = folder;
  }

  start() {
    this.state = 'starting';
    writeFileSync(path.join(this.folder, LOG), '');
    this.say('Starting minecraft server version 1.21.4');
    setTimeout(() => {
      this.state = 'online';
      this.say('Done (1.0s)! For help, type "help"');
    }, TIME_TO_CHANGE_STATE);
  }

  stop() {
    this.state = 'stopping';
    this.say('Stopping the server');
    setTimeout(() => {
      this.state = 'offline';
      this.onStop?.();
    }, TIME_TO_CHANGE_STATE);
  }

  command(line) {
    this.heard.push(line);
    if (line === 'stop') {
      this.stop();
      return 'Stopping the server';
    }
    if (line === 'save-all flush') return this.isSilentAboutSaving ? '' : this.say('Saved the game');
    if (line === 'save-off') return this.say('Automatic saving is now disabled');
    if (line === 'save-on') return this.say('Automatic saving is now enabled');
    if (line === 'tick query') return 'Average time per tick: 60.0ms (Target: 50.0ms)';

    const [, rule, value] = /^gamerule minecraft:(\w+) (\S+)$/.exec(line) ?? [];
    if (rule) return this.say(`Game rule minecraft:${rule} is now set to: ${value}`);
    return this.say(`Did ${line} from 10.1.2.3:4567`);
  }

  say(text) {
    appendFileSync(path.join(this.folder, LOG), `[12:00:00] [Server thread/INFO]: ${text}\n`);
    return text;
  }
}

export function listen(server) {
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

export function close(server) {
  return new Promise(resolve => {
    server.closeAllConnections?.();
    server.close(resolve);
  });
}

/** The answer for the game's server list. Nothing listens while the server is off. */
export function pingServer(game) {
  return net.createServer(socket => {
    socket.on('error', () => {});
    socket.once('data', () => {
      const sample = game.players.map(name => ({ name }));
      const status = Buffer.from(JSON.stringify({ players: { online: game.players.length, max: 20, sample } }));
      const packet = Buffer.concat([variableNumber(0), variableNumber(status.length), status]);
      socket.end(Buffer.concat([variableNumber(packet.length), packet]));
    });
  });
}

/** A number the way the game sends it: seven bits per byte, the top bit says that more follow. */
function variableNumber(number) {
  const bytes = [];
  let rest = number;
  while (rest > 127) {
    bytes.push((rest & 127) | 128);
    rest >>>= 7;
  }
  return Buffer.from([...bytes, rest]);
}

export function rconServer(game, password) {
  return net.createServer(socket => {
    let received = Buffer.alloc(0);
    socket.on('error', () => {});
    socket.on('data', part => {
      received = Buffer.concat([received, part]);
      while (hasWholeRconPacket(received)) {
        const { packet, rest } = takeRconPacket(received);
        received = rest;
        socket.write(rconReply(game, password, packet));
      }
    });
  });
}

function hasWholeRconPacket(data) {
  return data.length >= 4 && data.length >= 4 + data.readInt32LE(0);
}

function takeRconPacket(data) {
  const length = data.readInt32LE(0);
  const packet = { id: data.readInt32LE(4), type: data.readInt32LE(8), text: data.toString('utf8', 12, 2 + length) };
  return { packet, rest: data.subarray(4 + length) };
}

function rconReply(game, password, { id, type, text }) {
  if (type === RCON_LOGIN) return rconPacket(text === password ? id : RCON_REFUSED, RCON_LOGIN_ANSWER, '');
  const isCommand = type === RCON_COMMAND && text;
  return rconPacket(id, RCON_ANSWER, isCommand ? game.command(text) : '');
}

function rconPacket(id, type, text) {
  const content = Buffer.from(text);
  const packet = Buffer.alloc(14 + content.length);
  packet.writeInt32LE(10 + content.length);
  packet.writeInt32LE(id, 4);
  packet.writeInt32LE(type, 8);
  content.copy(packet, 12);
  return packet;
}

// "node fake-game.mjs run <port>" is a server on this computer: commands on stdin, a port for the server list.
if (process.argv[2] === 'run') {
  const port = Number(process.argv[3]);
  const game = new Game(process.cwd());
  const server = pingServer(game);
  game.onStop = () => process.exit(0);
  game.start();
  setTimeout(() => server.listen(port, '127.0.0.1'), TIME_TO_CHANGE_STATE);
  createInterface({ input: process.stdin }).on('line', line => game.command(line));
}
