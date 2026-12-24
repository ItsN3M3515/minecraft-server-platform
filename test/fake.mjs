// A pretend Minecraft server and pretend hosts, so every connection is tested without a real one.
import { appendFileSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { gzipSync } from 'node:zlib';

// ---- Minecraft's data format, written ----
const str = s => { const b = Buffer.from(s), n = Buffer.alloc(2); n.writeUInt16BE(b.length); return Buffer.concat([n, b]); };
const tags = o => Buffer.concat([...Object.entries(o).map(([k, v]) => {
  const n = Buffer.alloc(4);
  if (typeof v === 'boolean') return Buffer.concat([Buffer.from([1]), str(k), Buffer.from([Number(v)])]);
  if (typeof v === 'number') { n.writeInt32BE(v); return Buffer.concat([Buffer.from([3]), str(k), n]); }
  if (typeof v === 'string') return Buffer.concat([Buffer.from([8]), str(k), str(v)]);
  return Buffer.concat([Buffer.from([10]), str(k), tags(v)]);
}), Buffer.from([0])]);
export const nbt = o => gzipSync(Buffer.concat([Buffer.from([10]), str(''), tags(o)]));

export const ANNA = '11111111-2222-3333-4444-555555555555';
export function makeWorld(folder, level, days = 3) {
  const at = (...p) => path.join(folder, level, ...p);
  for (const d of ['data/minecraft', 'stats', 'region']) mkdirSync(at(d), { recursive: true });
  writeFileSync(at('level.dat'), nbt({ Data: { Time: days * 24000, Version: { Name: '1.21.4' } } }));
  writeFileSync(at('data/minecraft/game_rules.dat'), nbt({ data: { 'minecraft:keep_inventory': false, 'minecraft:random_tick_speed': 3 } }));
  writeFileSync(at('stats', `${ANNA}.json`), JSON.stringify({ stats: { 'minecraft:custom': { 'minecraft:deaths': 4, 'minecraft:play_time': 144000, 'minecraft:jump': 9 }, 'minecraft:mined': { 'minecraft:diamond_ore': 5 }, 'minecraft:killed_by': { 'minecraft:creeper': 3 } } }));
  writeFileSync(at('region', 'r.0.0.mca'), Buffer.alloc(1_500_000, 7));
  writeFileSync(at('region', 'a file with quite a long name so that the archive needs the longer way of writing names down.mca'), 'long');
  writeFileSync(at('session.lock'), 'x');
}
export function makeServer(folder) {
  for (const d of ['logs', 'mods', '.fabric', 'config']) mkdirSync(path.join(folder, d), { recursive: true });
  makeWorld(folder, 'world');
  const put = (n, v) => writeFileSync(path.join(folder, n), typeof v === 'string' ? v : JSON.stringify(v));
  put('server.properties', '#Minecraft server properties\nlevel-name=world\nmotd=Hello\nmax-players=20\nwhite-list=false\nrcon.password=very-secret\ndifficulty=easy\ngamemode=survival\nhardcore=false\nlevel-seed=\n');
  put('usercache.json', [{ name: 'Anna', uuid: ANNA, expiresOn: '2026-12-31 10:00:00 +0000' }]);
  put('whitelist.json', []); put('ops.json', []); put('banned-players.json', []); put('banned-ips.json', []);
  put('mods/example-1.0.jar', 'not a real jar'); put('config/example.json', '{"a":1}'); put('logs/latest.log', '');
}

/** What the game itself does: state, commands, log. */
export class Game {
  state = 'offline'; players = []; heard = [];
  constructor(folder, { fast = 60 } = {}) { this.folder = folder; this.fast = fast; }
  say(text) { appendFileSync(path.join(this.folder, 'logs/latest.log'), `[12:00:00] [Server thread/INFO]: ${text}\n`); return text; }
  start() { this.state = 'starting'; writeFileSync(path.join(this.folder, 'logs/latest.log'), ''); this.say('Starting minecraft server version 1.21.4'); setTimeout(() => { this.state = 'online'; this.say('Done (1.0s)! For help, type "help"'); }, this.fast); }
  stop() { this.state = 'stopping'; this.say('Stopping the server'); setTimeout(() => { this.state = 'offline'; this.onStop?.(); }, this.fast); }
  command(line) {
    this.heard.push(line);
    const rule = /^gamerule minecraft:(\w+) (\S+)$/.exec(line);
    if (line === 'stop') { this.stop(); return 'Stopping the server'; }
    if (line === 'save-all flush') return this.mute ? '' : this.say('Saved the game');
    if (line === 'save-off') return this.say('Automatic saving is now disabled');
    if (line === 'save-on') return this.say('Automatic saving is now enabled');
    if (rule) return this.say(`Game rule minecraft:${rule[1]} is now set to: ${rule[2]}`);
    if (line === 'tick query') return 'Average time per tick: 60.0ms (Target: 50.0ms)';
    return this.say(`Did ${line} from 10.1.2.3:4567`);
  }
}

const vi = n => { const o = []; do { o.push((n & 127) | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return Buffer.from(o); };
const listen = (server, port = 0) => new Promise(ok => server.listen(port, '127.0.0.1', () => ok(server.address().port)));
const close = server => new Promise(ok => { server.closeAllConnections?.(); server.close(ok); });
/** The answer for the game's server list; nothing listens while the server is off. */
export function pingServer(game) {
  return net.createServer(socket => { socket.on('error', () => {}); socket.once('data', () => {
    const text = Buffer.from(JSON.stringify({ players: { online: game.players.length, max: 20, sample: game.players.map(name => ({ name })) } })), body = Buffer.concat([vi(0), vi(text.length), text]);
    socket.end(Buffer.concat([vi(body.length), body]));
  }); });
}
export function rconServer(game, password) {
  return net.createServer(socket => {
    let data = Buffer.alloc(0); socket.on('error', () => {});
    const reply = (id, type, text) => { const b = Buffer.from(text), o = Buffer.alloc(14 + b.length); o.writeInt32LE(10 + b.length); o.writeInt32LE(id, 4); o.writeInt32LE(type, 8); b.copy(o, 12); socket.write(o); };
    socket.on('data', part => {
      for (data = Buffer.concat([data, part]); data.length >= 4 && data.length >= 4 + data.readInt32LE(0);) {
        const n = data.readInt32LE(0), id = data.readInt32LE(4), type = data.readInt32LE(8), text = data.toString('utf8', 12, 2 + n); data = data.subarray(4 + n);
        if (type === 3) reply(text === password ? id : -1, 2, ''); else reply(id, 0, type === 2 && text ? game.command(text) : '');
      }
    });
  });
}

const body = req => new Promise(ok => { const p = []; req.on('data', c => p.push(c)).on('end', () => ok(Buffer.concat(p))); });
const inside = (folder, name) => { const full = path.join(folder, decodeURIComponent(name)); if (full !== folder && !full.startsWith(folder + path.sep)) throw new Error('outside'); return full; };
/** Behaves like https://developers.exaroton.com/ describes. */
export async function exarotonApi(game, { key = 'k', server = 'srv1' } = {}) {
  const S = { offline: 0, online: 1, starting: 2, stopping: 3 }, seen = { limited: 0 };
  const info = (full, name) => { const s = statSync(full); return { path: name, name: path.basename(full), isDirectory: s.isDirectory(), size: s.isDirectory() ? 0 : s.size, children: s.isDirectory() ? readdirSync(full).map(n => { const c = statSync(path.join(full, n)); return { name: n, isDirectory: c.isDirectory(), size: c.isDirectory() ? 0 : c.size }; }) : null }; };
  const api = http.createServer(async (req, res) => {
    const data = await body(req), ok = d => res.end(JSON.stringify({ success: true, error: null, data: d })), no = code => { res.writeHead(code).end('{"success":false,"error":"no"}'); };
    if (req.headers.authorization !== `Bearer ${key}`) return no(403);
    // Every 40th reading is refused, to test that it is asked again. The website never repeats a
    // start or stop, so refusing one of those would fail a test by chance.
    const isPowerRequest = /\/(start|stop)\/$/.test(req.url);
    const isReading = req.method === 'GET' && !isPowerRequest;
    if (isReading && ++seen.limited % 40 === 0) { res.writeHead(429, { 'Retry-After': '0.01' }).end(); return; }
    if (req.url === '/v1/servers/') return ok([{ id: server, name: 'Exa', address: 'exa.exaroton.me' }]);
    const p = req.url.replace(`/v1/servers/${server}`, '');
    if (p === '') return ok({ status: S[game.state], players: { max: 20, count: game.players.length, list: game.players }, software: { name: 'Fabric', version: '1.21.4' } });
    if (p === '/start/') { game.start(); return ok(null); } if (p === '/stop/') { game.stop(); return ok(null); }
    if (p === '/command/') { game.command(JSON.parse(data).command); return ok(null); }
    if (p === '/logs/') return ok({ content: readFileSync(path.join(game.folder, 'logs/latest.log'), 'utf8') });
    const [, kind, name] = /^\/files\/(info|data)\/(.*?)\/?$/.exec(p) ?? []; if (!kind) return no(404);
    const full = inside(game.folder, name);
    if (kind === 'info') return existsSync(full) ? ok(info(full, name)) : no(404);
    if (req.method === 'PUT') { if (req.headers['content-type'] === 'inode/directory') mkdirSync(full, { recursive: true }); else { mkdirSync(path.dirname(full), { recursive: true }); writeFileSync(full, data); } return ok(null); }
    if (!existsSync(full)) return no(404);
    if (req.method === 'DELETE') { rmSync(full, { recursive: true }); return ok(null); }
    res.end(readFileSync(full));
  });
  const port = await listen(api);
  return { options: { key, server, api: `http://127.0.0.1:${port}/v1` }, close: () => close(api) };
}
/** Behaves like the client API of a Pterodactyl panel. */
export async function pterodactylApi(game, { key = 'k', server = 'abcd1234' } = {}) {
  const S = { offline: 'offline', online: 'running', starting: 'starting', stopping: 'stopping' };
  let port;
  const api = http.createServer(async (req, res) => {
    const data = await body(req), url = new URL(req.url, 'http://x'), ok = d => res.end(d === undefined ? '' : JSON.stringify(d));
    if (url.pathname === '/signed-download') { if (req.headers.authorization) return res.writeHead(400).end(); const f = inside(game.folder, url.searchParams.get('f')); return existsSync(f) ? res.end(readFileSync(f)) : res.writeHead(404).end(); }
    if (url.pathname === '/signed-upload') {
      const form = await new Response(data, { headers: { 'content-type': req.headers['content-type'] } }).formData(), f = form.get('files');
      writeFileSync(inside(game.folder, path.join(url.searchParams.get('directory'), f.name)), Buffer.from(await f.arrayBuffer())); return ok();
    }
    if (req.headers.authorization !== `Bearer ${key}`) return res.writeHead(401).end();
    // Two pages, as a panel answers for an account with many servers.
    if (url.pathname === '/api/client') { const n = Number(url.searchParams.get('page')); return ok({ data: [{ attributes: n === 1 ? { identifier: 'ffff0000', name: 'Other', relationships: { allocations: { data: [] } } } : { identifier: server, name: 'Mine', relationships: { allocations: { data: [{ attributes: { ip: '10.0.0.1', ip_alias: null, port: 1, is_default: false } }, { attributes: { ip: '10.0.0.2', ip_alias: 'play.example.com', port: 25570, is_default: true } }] } } } }], meta: { pagination: { total_pages: 2 } } }); }
    const p = url.pathname.replace(`/api/client/servers/${server}`, ''), file = url.searchParams.get('file'), json = () => JSON.parse(data), at = (...n) => inside(game.folder, path.join(...n));
    if (p === '') return ok({ attributes: { limits: { memory: 4096 } } });
    if (p === '/resources') return ok({ attributes: { current_state: S[game.state], resources: { memory_bytes: 2 ** 31 } } });
    if (p === '/power') { game[json().signal](); return ok(); }
    if (p === '/command') { if (game.state !== 'online') return res.writeHead(502).end(); game.command(json().command); return ok(); }
    if (p === '/files/list') { const d = at(url.searchParams.get('directory')); return ok({ data: existsSync(d) && statSync(d).isDirectory() ? readdirSync(d).map(name => { const s = statSync(path.join(d, name)); return { attributes: { name, size: s.size, is_file: s.isFile(), modified_at: s.mtime.toISOString() } }; }) : [] }); }
    if (p === '/files/download') return ok({ attributes: { url: `http://127.0.0.1:${port}/signed-download?f=${encodeURIComponent(file)}` } });
    if (p === '/files/upload') return ok({ attributes: { url: `http://127.0.0.1:${port}/signed-upload` } });
    if (p === '/files/write') { mkdirSync(path.dirname(at(file)), { recursive: true }); writeFileSync(at(file), data); return ok(); }
    if (p === '/files/create-folder') { mkdirSync(at(json().root, json().name), { recursive: true }); return ok(); }
    if (p === '/files/delete') { for (const f of json().files) rmSync(at(json().root, f), { recursive: true, force: true }); return ok(); }
    if (p === '/files/rename') { for (const f of json().files) { const to = at(json().root, f.to); if (existsSync(to)) return res.writeHead(400).end(); renameSync(at(json().root, f.from), to); } return ok(); }
    res.writeHead(404).end();
  });
  port = await listen(api);
  return { options: { panel: `http://127.0.0.1:${port}`, key, server }, close: () => close(api) };
}
export { listen, close, cpSync };

// Started as a program, it is a server on this computer: commands on stdin, a port for the server list.
if (process.argv[2] === 'run') {
  const game = new Game(process.cwd()), server = pingServer(game);
  game.start(); setTimeout(() => server.listen(Number(process.argv[3]), '127.0.0.1'), 60);
  game.onStop = () => process.exit(0);
  createInterface({ input: process.stdin }).on('line', line => game.command(line));
}
