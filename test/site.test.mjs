// The whole program: settings, login, pages and the three actions, over real HTTP.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { passwordKey } from '../site/public/account.js';
import { check } from '../server/config.mjs';
import { save } from '../server/private-files.mjs';
import { startDemo } from '../server/demo.mjs';
import { dataRoutes } from '../site/entrance/data-routes.mjs';
import { createHostData } from '../site/entrance/demo-data.mjs';
import { startReal } from '../server/start.mjs';
import { Game, exarotonApi, makeServer } from './fake.mjs';

const root = path.join(import.meta.dirname, '..'), login = { username: 'Owner', password: 'a long password' };
let home, game, api, app, cookies = {}, csrf, base;
const run = (command, input, env) => new Promise(ok => {
  const child = spawn(process.execPath, ['server/main.mjs', command], { cwd: root, env: { ...process.env, PANEL_HOME: home, ...env } }); let out = '';
  child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { out += d; }); child.on('close', code => ok({ code, out })); child.stdin.end(input);
});
async function ask(url, body, headers = {}) {
  const r = await fetch(base + url, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { origin: base, 'sec-fetch-site': 'same-origin', cookie: Object.entries(cookies).map(c => c.join('=')).join('; '), ...(body ? { 'content-type': 'application/json' } : {}), ...(csrf ? { 'x-csrf': csrf } : {}), ...headers } });
  for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(c); cookies[k] = v; }
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* a page */ }
  return { status: r.status, text, json, headers: r.headers };
}
const until = async (what, good) => { for (let i = 0; i < 150; i++) { const { json } = await ask('/api/state'); if (good(json)) return json; await wait(40); } assert.fail(`never ${what}: ${JSON.stringify((await ask('/api/state')).json.action)}`); };
/** The answers for an address and for everything it links to with "./" or "../". */
async function linkedFiles(address, found = new Map()) {
  if (found.has(address)) return found;
  const answer = await ask(address);
  found.set(address, answer);

  const mayLink = /\/$|\.(js|css)$/.test(address);
  const links = mayLink ? answer.text.matchAll(/["'](\.{1,2}\/[^"'?\s]+\.[a-z0-9]+)["']/gi) : [];
  for (const [, link] of links) await linkedFiles(new URL(link, base + address).pathname, found);
  return found;
}
/** Sends the address exactly as written; fetch() would tidy it first. */
const statusOf = address => new Promise((resolve, reject) => {
  const request = http.get({ port: app.port, host: '127.0.0.1', path: address }, answer => { answer.resume(); resolve(answer.statusCode); });
  request.on('error', reject);
});
const act = (kind, more = {}) => ask('/api/action', { id: crypto.randomUUID(), kind, ...more });

before(async () => {
  home = mkdtempSync(path.join(tmpdir(), 'home-')); const folder = mkdtempSync(path.join(tmpdir(), 'mc-')); makeServer(folder);
  game = new Game(folder); api = await exarotonApi(game, { key: 'a-very-secret-key' });
});
after(async () => { await app?.close(); await api.close(); rmSync(home, { recursive: true }); rmSync(game.folder, { recursive: true }); });

test('setup asks, checks and saves; keys never appear on the screen', async () => {
  const early = await run('start', ''); assert.equal(early.code, 1); assert.match(early.out, /npm run setup/);
  // The pretend host cannot be exaroton.com, so the wizard is tried with the kind that takes an address.
  const answers = ['My server', '4', '127.0.0.1:1', '127.0.0.1:2', 'rcon-secret', '-', login.username, 'short', login.password, login.password].join('\n') + '\n', done = await run('setup', answers);
  assert.equal(done.code, 0, done.out); assert.match(done.out, /At least 12/); assert.match(done.out, /Owner created/); assert.doesNotMatch(done.out, /rcon-secret|a long password/);
  if (process.platform !== 'win32') for (const f of ['config.json', 'keys.json', 'site.db']) assert.equal(statSync(path.join(home, f)).mode & 0o077, 0, f);
  await save(path.join(home, 'config.json'), { name: 'My server', port: 0, join: 'play.example.com', server: { host: 'exaroton', ...api.options } });
});
test('settings that others can read, or that open the site to the network, are refused', async () => {
  if (process.platform !== 'win32') { chmodSync(path.join(home, 'config.json'), 0o644); await assert.rejects(startReal({ home }), /others can read/); chmodSync(path.join(home, 'config.json'), 0o600); }
  const good = { name: 'x', server: { host: 'local' } }; for (const bad of [{ listen: '0.0.0.0' }, { origin: 'http://a.example' }, { server: { host: 'demo' } }, { server: {} }]) assert.throws(() => check({ ...good, ...bad }));
});
test('what a cut-off backup left behind is gone after the next start', async () => {
  const at = (...p) => path.join(home, 'backups', ...p); mkdirSync(at('work-a1B2c3/world'), { recursive: true });
  for (const name of ['work-a1B2c3/world/level.dat', '0123456789abcdef.tar.gz.part', '0123456789abcdef.tar.gz', 'mine.txt']) writeFileSync(at(name), 'x');
  await (await startReal({ home, step: 10, every: 200, log() {} })).close();
  assert.deepEqual(readdirSync(path.join(home, 'backups')).sort(), ['0123456789abcdef.tar.gz', 'mine.txt']);
});
test('visitors see the site and nothing private', async () => {
  app = await startReal({ home, step: 10, every: 200, log() {} }); base = `http://127.0.0.1:${app.port}`;
  const page = await ask('/'); assert.equal(page.status, 200); assert.match(page.text, /My server/); assert.match(page.headers.get('content-security-policy'), /default-src/);
  const s = await until('offline', j => j.server.state === 'stopped'); assert.equal(s.me, null); assert.equal(s.address, undefined);
  for (const url of ['/api/servers/survival/files?path=', '/api/servers/survival/console', '/api/activity']) assert.equal((await ask(url)).status, 401, url);
  assert.equal((await ask('/api/host', {})).status, 404); assert.equal((await ask('/../private/config.json')).status, 404); assert.equal((await ask('/keys.json')).status, 404);
  assert.notEqual((await act('start')).status, 200); assert.equal(game.state, 'offline');
  // A name that is not this machine's: someone else's page pointing here.
  assert.equal(await new Promise(ok => http.get({ port: app.port, host: '127.0.0.1', headers: { host: 'evil.example' } }, r => { r.resume(); ok(r.statusCode); })), 421);
});
test('every file that the pages link to is served, also from subfolders', async () => {
  const found = await linkedFiles('/');
  assert.ok(found.has('/app.js') && found.has('/fonts/Monocraft.ttf') && found.has('/art/stone.png'));
  for (const [file, answer] of found) assert.equal(answer.status, 200, file);
});
test('an address with a way out of the pages folder is not served', async () => {
  for (const outside of ['/art/../../src/worker.js', '/art/..%2f..%2fsrc/worker.js', '/art%2fstone.png', '/art\\..\\..\\src\\worker.js', '/art', '/art/']) {
    assert.equal(await statusOf(outside), 404, outside);
  }
});
test('the owner logs in; a wrong password does not', async () => {
  const wrong = await ask('/api/login', { username: login.username, key: await passwordKey(login.username, 'another password'), check: '' }); assert.notEqual(wrong.status, 200);
  const r = await ask('/api/login', { username: login.username, key: await passwordKey(login.username, login.password), check: '' }); assert.ok(r.status < 300, r.text);
  const { json } = await ask('/api/state'); csrf = json.me.csrf; assert.ok(json.me.permissions.includes('server.start')); assert.equal(json.address, 'play.example.com');
  assert.equal((await ask('/api/action', { id: crypto.randomUUID(), kind: 'start' }, { 'x-csrf': 'x' })).status, 403);
  assert.equal((await ask('/api/action', { id: crypto.randomUUID(), kind: 'start' }, { origin: 'http://evil.example' })).status, 403);
});
test('start, players, countdown stop and restart reach the server', async () => {
  assert.equal((await act('start')).status, 200); await until('online', j => j.server.state === 'online' && j.action.status === 'done');
  game.players = ['Anna']; await until('one player', j => j.server.players?.online === 1);
  const r = await act('restart', { countdown: true }); assert.equal(r.status, 200, r.text); await until('restarted', j => j.action.kind === 'restart' && j.action.status !== 'pending' && !j.action.active);
  assert.equal((await ask('/api/state')).json.action.status, 'done'); assert.deepEqual(game.heard.filter(c => c.startsWith('say')).length, 4);
  game.players = []; await until('empty', j => j.server.players?.online === 0);
  assert.equal((await act('stop')).status, 200); await until('stopped', j => j.server.state === 'stopped' && j.action.kind === 'stop' && j.action.status === 'done');
});
test('pages read and change the server through the website', async () => {
  const files = await ask('/api/servers/survival/files?path='); assert.equal(files.status, 200, files.text); assert.equal(files.json.level, 'world');
  const s = (await ask('/api/servers/survival/settings')).json, saved = await ask('/api/servers/survival/settings', { values: { motd: 'From the site' }, mtime: s.mtime });
  assert.equal(saved.status, 200, saved.text); assert.match(readFileSync(path.join(game.folder, 'server.properties'), 'utf8'), /motd=From the site/);
  const boards = (await ask('/api/boards')).json; assert.equal(boards.players[0].name, 'Anna');
  assert.equal(existsSync(path.join(game.folder, '.panel-backups')), true);
});
test('a second device waits until it is approved here', async () => {
  const first = cookies; cookies = {}; const r = await ask('/api/login', { username: login.username, key: await passwordKey(login.username, login.password), check: '' });
  assert.equal(r.status, 202); assert.equal(r.json.held, true); const done = await run('logins', '1\n'); assert.match(done.out, /Approved/, done.out);
  await ask('/api/login/held', {}); assert.ok((await ask('/api/state')).json.me); cookies = first;
});
test('a new password logs every device out', async () => {
  const done = await run('password', [login.username, 'another long one', 'another long one'].join('\n') + '\n'); assert.match(done.out, /Password changed/, done.out);
  assert.equal((await ask('/api/state')).json.me, null);
});
test('the demo starts and answers', async () => {
  const demo = await startDemo({ port: 0 }); try { assert.equal((await fetch(`http://127.0.0.1:${demo.port}/`)).status, 200); } finally { await demo.close(); }
});
test('the demo console sends every line once', async () => {
  const { execute } = createHostData({ minecraft: async () => 'running' }), first = await execute({ op: 'console' });
  assert.equal(first.reset, true); assert.ok(first.lines.length);
  const idle = await execute({ op: 'console', since: first.cursor }); assert.equal(idle.reset, false); assert.deepEqual(idle.lines, []);
  await execute({ op: 'command', text: 'list' });
  const next = await execute({ op: 'console', since: idle.cursor }); assert.equal(next.lines.length, 1); assert.match(next.lines[0], /list/);
  assert.equal((await execute({ op: 'console', since: '1-9999' })).reset, true);
});

test('the stall limit covers the upload, not the unpacking after it', async t => {
  const limits = []; let socket = null;
  const child = new EventEmitter(); child.stdin = new PassThrough(); child.stdout = new PassThrough();
  const received = new Promise(resolve => { child.stdin.on('data', () => { limits.push(socket.timeout); }); child.stdin.on('end', resolve); });
  child.stdout.on('end', () => setImmediate(() => child.emit('close', 0)));
  const server = http.createServer((req, res) => {
    socket = req.socket;
    dataRoutes({ req, res, url: new URL(req.url, 'http://localhost'), route: 'world/upload', data: { stream: () => child }, security: {}, mayWrite: () => null, mayDownload: () => null,
      send: (code, value) => { res.writeHead(code); res.end(JSON.stringify(value)); } });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const answer = new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: server.address().port, path: '/x?name=w.zip', method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': 9 } }, res => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject); req.end('123456789');
  });
  await received;
  assert.deepEqual(limits, [120000], 'a stalled upload still ends');
  assert.equal(socket.timeout, 0, 'a large world may take minutes to unpack');
  child.stdout.end('{"ok":true}\n');
  assert.equal(await answer, 200);
});
