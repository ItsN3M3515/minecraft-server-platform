// The setup in the browser: who may use it, what it finds, what it refuses, what it saves.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { serverFrom, words } from '../server/choices.mjs';
import { load } from '../server/config.mjs';
import { findServers, inspect, memoryChoices, usualMemory } from '../server/find.mjs';
import { go } from '../server/go.mjs';
import { serversOf } from '../server/hosted-servers.mjs';
import { save } from '../server/private-files.mjs';
import { tryServer } from '../server/try-server.mjs';
import { startWizard } from '../server/wizard.mjs';
import { Game, close, exarotonApi, listen, makeServer, pingServer, pterodactylApi, rconServer } from './fake.mjs';

const apps = [], trash = [], temp = name => { const d = mkdtempSync(path.join(tmpdir(), name)); trash.push(d); return d; };
after(async () => { for (const app of apps) await app.close().catch(() => {}); });
after(() => trash.forEach(d => rmSync(d, { recursive: true, force: true })));
const put = (folder, files) => { for (const [name, text] of Object.entries(files)) { mkdirSync(path.dirname(path.join(folder, name)), { recursive: true }); writeFileSync(path.join(folder, name), text); } return folder; };
const owner = { username: 'Owner', password2: 'a long password' };
/** A browser that opened the link. */
async function visit(link) {
  const base = new URL(link).origin, first = await fetch(link, { redirect: 'manual' }), cookie = first.headers.get('set-cookie')?.split(';')[0] ?? '';
  const ask = async (url, body, headers = {}) => { const r = await fetch(base + url, { method: body ? 'POST' : 'GET', headers: { cookie, ...(body ? { origin: base, 'content-type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) }); const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* a page */ } return { status: r.status, text, json }; };
  return { base, first, cookie, ask };
}

test('the setup answers one browser on this computer and nobody else', async () => {
  const wizard = await startWizard({ home: temp('home-'), port: 0 });
  try {
    const base = new URL(wizard.address).origin;
    for (const url of ['/', '/setup/state', '/setup/found', '/?ticket=', '/?ticket=0000']) assert.equal((await fetch(base + url)).status, 403, url);
    const { first, cookie, ask } = await visit(wizard.address);
    assert.equal(first.status, 303); assert.match(first.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
    assert.equal((await fetch(wizard.address)).status, 403, 'the link works once');
    assert.equal((await ask('/')).status, 200); assert.equal((await ask('/setup/state')).json.owned, false);
    for (const headers of [{ origin: 'https://evil.example' }, { origin: 'null' }, { 'content-type': 'text/plain' }]) assert.equal((await ask('/setup/save', { host: 'local' }, headers)).status, 403);
    // A name on the internet that points at this computer brings another Host.
    const status = await new Promise(ok => http.get({ host: '127.0.0.1', port: wizard.port, path: '/', headers: { host: `evil.example:${wizard.port}`, cookie } }, r => { r.resume(); ok(r.statusCode); }));
    assert.equal(status, 421);
    for (const file of ['/setup.js', '/setup.css', '/styles.css', '/fonts/Monocraft.ttf', '/icon.svg', '/art/dirt.png', '/art/stone.png']) assert.equal((await fetch(base + file)).status, 200, file);
    assert.equal((await ask('/../config.mjs')).status, 404);
  } finally { await wizard.close(); }
});

test('servers on this computer are found, with what starts them', async () => {
  const home = temp('user-');
  put(path.join(home, 'Desktop/My server'), { 'server.properties': 'server-port=25570\n', 'server.jar': 'x', 'fabric-server-launch.jar': 'x', 'eula.txt': 'eula=true\n' });
  put(path.join(home, 'games/forge'), { 'server.properties': '', 'user_jvm_args.txt': '', 'forge-1.20-installer.jar': 'x', 'libraries/net/minecraftforge/forge/1.20.1-47.2.0/unix_args.txt': 'x', 'libraries/net/minecraftforge/forge/1.20.1-47.10.0/unix_args.txt': 'x', 'libraries/net/minecraftforge/forge/1.20.1-47.10.0/win_args.txt': 'x' });
  put(path.join(home, 'node_modules/x'), { 'server.properties': '' }); put(path.join(home, 'photos'), { 'a.txt': '' });
  const found = await findServers([home]); assert.deepEqual(found.map(s => s.name).sort(), ['My server', 'forge']);
  const mine = await inspect(path.join(home, 'Desktop/My server'), { memory: 2 });
  assert.deepEqual([mine.run, mine.address, mine.eula], [['java', '-Xmx2G', '-jar', 'fabric-server-launch.jar', 'nogui'], '127.0.0.1:25570', true]);
  const forge = await inspect(path.join(home, 'games/forge'), { memory: 2, windows: false });
  assert.deepEqual(forge.run, ['java', '-Xmx2G', '@user_jvm_args.txt', '@libraries/net/minecraftforge/forge/1.20.1-47.10.0/unix_args.txt', 'nogui']); assert.equal(forge.eula, false);
  assert.match((await inspect(path.join(home, 'games/forge'), { windows: true })).run[3], /win_args/);
  assert.equal(await inspect(path.join(home, 'photos')), null);
  assert.equal(usualMemory(8 * 2 ** 30), 4); assert.equal(usualMemory(4 * 2 ** 30), 2); assert.ok(memoryChoices(8 * 2 ** 30).at(-1) <= 6);
});

test('answers become settings; what is wrong names its question', async () => {
  const wrong = async (answers, field, old) => assert.rejects(serverFrom(answers, old), e => { assert.equal(e.field, field, e.message); return true; });
  const folder = put(temp('mc server '), { 'server.properties': '' });
  await wrong({ host: 'local', folder: 'server' }, 'folder'); await wrong({ host: 'local', folder: temp('empty-') }, 'folder'); await wrong({ host: 'local', folder }, 'run');
  await wrong({ host: 'local', folder, run: 'x' }, 'eula'); assert.equal(existsSync(path.join(folder, 'eula.txt')), false, 'nobody agreed yet');
  const local = await serverFrom({ host: 'local', folder: `"${folder}"`, run: '"/opt/my java/java" -jar "a b.jar"', eula: true });
  assert.deepEqual([local.folder, local.run], [folder, ['/opt/my java/java', '-jar', 'a b.jar']]); assert.match(readFileSync(path.join(folder, 'eula.txt'), 'utf8'), /eula=true/);
  assert.deepEqual(words('"C:\\My server\\java.exe" -jar x.jar'), ['C:\\My server\\java.exe', '-jar', 'x.jar']);
  await wrong({ host: 'pterodactyl', panel: 'http://panel.example', key: 'k', server: 'abcd1234' }, 'panel'); await wrong({}, 'host'); await wrong({ host: 'exaroton', server: 'srv1' }, 'key');
  // A saved key never goes to another address than the one it was given for.
  const old = { host: 'pterodactyl', panel: 'https://a.example', key: 'saved', server: 'abcd1234' };
  assert.equal((await serverFrom({ host: 'pterodactyl', panel: 'https://a.example/', server: 'abcd1234' }, old)).key, 'saved');
  await wrong({ host: 'pterodactyl', panel: 'https://b.example', server: 'abcd1234' }, 'key', old); await wrong({ host: 'exaroton', server: 'srv1' }, 'key', old);
  await wrong({ host: 'rcon', address: '127.0.0.1:1', rcon: '10.0.0.9:2' }, 'password', { host: 'rcon', rcon: '127.0.0.1:2', password: 'saved' });
});

test('a key lists its servers; a wrong key or password is noticed', async () => {
  const folder = temp('mc-'); makeServer(folder); const game = new Game(folder), exa = await exarotonApi(game), ptero = await pterodactylApi(game);
  const rcon = rconServer(game, 'right'), seen = pingServer(game), at = { rcon: `127.0.0.1:${await listen(rcon)}`, address: `127.0.0.1:${await listen(seen)}` };
  try {
    assert.deepEqual(await serversOf({ host: 'exaroton', ...exa.options }), [{ id: 'srv1', name: 'Exa', address: 'exa.exaroton.me' }]);
    assert.deepEqual((await serversOf({ host: 'pterodactyl', ...ptero.options })).map(s => [s.id, s.address]), [['ffff0000', ''], ['abcd1234', 'play.example.com:25570']]);
    const field = name => e => { assert.equal(e.field, name, e.message); return true; };
    await assert.rejects(tryServer({ host: 'exaroton', ...exa.options, key: 'no' }), field('key'));
    await assert.rejects(tryServer({ host: 'exaroton', ...exa.options, server: 'other' }), field('server'));
    assert.equal((await tryServer({ host: 'pterodactyl', ...ptero.options })).state, 'offline');
    game.state = 'online';
    await assert.rejects(tryServer({ host: 'rcon', ...at, password: 'wrong' }), field('password'));
    assert.equal((await tryServer({ host: 'rcon', ...at, password: 'right' })).state, 'online');
  } finally { await Promise.all([exa.close(), ptero.close(), close(rcon), close(seen)]); }
});

test('from the first page to the website, and back to change the settings', async () => {
  const home = temp('home-'), folder = put(temp('mc-'), { 'server.properties': '' }), opened = [];
  const options = { home, say: () => {}, open: url => opened.push(url), onApp: app => apps.push(app) };
  const until = async () => { for (let i = 0; i < 200 && !opened.length; i++) await new Promise(ok => setTimeout(ok, 20)); return opened.shift(); };
  const answers = { host: 'local', folder, run: 'java-that-is-not-there', eula: true, name: 'Mine', address: '127.0.0.1:1', ...owner };
  let running = go(options), { ask, base } = await visit(await until());
  assert.equal((await ask('/setup/save', { ...answers, username: 'a.b' })).json.field, 'username'); assert.equal((await ask('/setup/save', { ...answers, password2: 'short' })).json.field, 'password2');
  assert.equal((await ask('/setup/save', { ...answers, origin: 'http://x.example' })).json.field, 'origin'); assert.equal(existsSync(path.join(home, 'config.json')), false);
  assert.equal((await ask('/setup/save', answers)).json.saved, true);
  let app = await running; assert.equal(app.here, base + '/', 'the website takes over the address'); assert.equal(typeof (await (await fetch(base + '/api/state')).json()).server.state, 'string');
  assert.equal((await fetch(base + '/setup/state')).status, 404, 'the setup is gone');
  // Opened twice: the browser shows the one that runs.
  assert.equal(await go(options), null); assert.equal(opened.shift(), base + '/'); await assert.rejects(go({ ...options, again: true }), /Close its window/);
  await app.close();
  await save(path.join(home, 'config.json'), { ...await load(home), server: { host: 'rcon', address: '127.0.0.1:1', rcon: '127.0.0.1:2', password: 'very-secret' } });
  running = go({ ...options, again: true }); ({ ask } = await visit(await until()));
  const state = await ask('/setup/state'); assert.equal(state.json.owned, true); assert.equal(state.json.settings.saved, true); assert.doesNotMatch(state.text, /very-secret/);
  assert.equal((await ask('/setup/save', { host: 'rcon', address: '127.0.0.1:1', rcon: '127.0.0.1:2', password: '', name: 'New name', join: 'play.example.com' })).json.saved, true);
  app = await running; await app.close();
  const now = await load(home); assert.deepEqual([now.name, now.join, now.server.password], ['New name', 'play.example.com', 'very-secret']);
});

test('no settings yet is not the same as damaged settings, on Windows too', async () => {
  const real = Object.getOwnPropertyDescriptor(process, 'platform'), home = temp('home-');
  try {
    for (const value of real.value === 'win32' ? ['win32'] : ['win32', 'linux']) { Object.defineProperty(process, 'platform', { ...real, value }); await assert.rejects(load(path.join(home, 'nothing')), { code: 'ENOENT' }); }
    writeFileSync(path.join(home, 'config.json'), '{"key":"secr', { mode: 0o600 }); await assert.rejects(load(home), /not valid JSON/);
  } finally { Object.defineProperty(process, 'platform', real); }
});
