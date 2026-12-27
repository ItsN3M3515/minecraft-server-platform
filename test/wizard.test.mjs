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
import { Game, close, listen, pingServer, rconServer } from './fake-game.mjs';
import { exarotonApi, pterodactylApi } from './fake-hosts.mjs';
import { makeServer } from './fake-world.mjs';

const GIBIBYTE = 2 ** 30;
const RCON = { host: 'rcon', address: '127.0.0.1:1', rcon: '127.0.0.1:2' };

const folders = [];
const apps = [];
after(async () => {
  for (const app of apps) await app.close().catch(() => {});
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
});

function newFolder(name, files = {}) {
  const folder = mkdtempSync(path.join(tmpdir(), name));
  folders.push(folder);
  return putFiles(folder, files);
}

function putFiles(folder, files) {
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(folder, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return folder;
}

/** Checks which question an error belongs to. */
const about = field => error => {
  assert.equal(error.field, field, error.message);
  return true;
};

// ---- Who may use it

/** A browser that opened the link. */
async function visit(link) {
  const base = new URL(link).origin;
  const first = await fetch(link, { redirect: 'manual' });
  const cookie = first.headers.get('set-cookie')?.split(';')[0] ?? '';

  async function ask(address, body, headers = {}) {
    const forSending = body ? { origin: base, 'content-type': 'application/json' } : {};
    const response = await fetch(base + address, {
      method: body ? 'POST' : 'GET',
      headers: { cookie, ...forSending, ...headers },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('json');
    return { status: response.status, text, json: isJson ? JSON.parse(text) : null };
  }
  return { base, first, cookie, ask };
}

async function openWizard(t) {
  const wizard = await startWizard({ home: newFolder('home-'), port: 0 });
  t.after(() => wizard.close());
  return { wizard, base: new URL(wizard.address).origin };
}

test('without the link the setup answers nobody', async t => {
  const { base } = await openWizard(t);
  for (const address of ['/', '/setup/state', '/setup/found', '/?ticket=', '/?ticket=0000']) {
    assert.equal((await fetch(base + address)).status, 403, address);
  }
});

test('the link lets one browser in, once', async t => {
  const { wizard } = await openWizard(t);
  const { first, ask } = await visit(wizard.address);
  assert.equal(first.status, 303);
  assert.match(first.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.equal((await fetch(wizard.address)).status, 403, 'the link works once');
  assert.equal((await ask('/')).status, 200);
  assert.equal((await ask('/setup/state')).json.owned, false);
});

test('another website cannot use the setup', async t => {
  const { wizard } = await openWizard(t);
  const { cookie, ask } = await visit(wizard.address);
  for (const headers of [{ origin: 'https://evil.example' }, { origin: 'null' }, { 'content-type': 'text/plain' }]) {
    assert.equal((await ask('/setup/save', { host: 'local' }, headers)).status, 403);
  }

  // A name on the internet that points at this computer brings another Host.
  const headers = { host: `evil.example:${wizard.port}`, cookie };
  assert.equal(await statusOf({ host: '127.0.0.1', port: wizard.port, path: '/', headers }), 421);
});

test('the setup serves its own page files and no others', async t => {
  const { wizard, base } = await openWizard(t);
  const { ask } = await visit(wizard.address);
  const pageFiles = [
    '/setup.js', '/setup.css', '/styles.css', '/fonts/Monocraft.ttf', '/icon.svg', '/art/dirt.png', '/art/stone.png',
  ];
  for (const file of pageFiles) assert.equal((await fetch(base + file)).status, 200, file);
  assert.equal((await ask('/../config.mjs')).status, 404);
});

function statusOf(request) {
  return new Promise(resolve => {
    http.get(request, response => {
      response.resume();
      resolve(response.statusCode);
    });
  });
}

// ---- What it finds

const FORGE = 'libraries/net/minecraftforge/forge';

test('servers on this computer are found by name', async () => {
  const home = newFolder('user-', {
    'Desktop/My server/server.properties': '',
    'games/forge/server.properties': '',
    'node_modules/x/server.properties': '',
    'photos/a.txt': '',
  });
  const found = await findServers([home]);
  assert.deepEqual(found.map(server => server.name).sort(), ['My server', 'forge']);
  assert.equal(await inspect(path.join(home, 'photos')), null);
});

test('a Fabric server is started with its own file', async () => {
  const folder = newFolder('user-', {
    'server.properties': 'server-port=25570\n',
    'server.jar': 'x',
    'fabric-server-launch.jar': 'x',
    'eula.txt': 'eula=true\n',
  });
  const { run, address, eula } = await inspect(folder, { memory: 2 });
  assert.deepEqual([run, address, eula], [
    ['java', '-Xmx2G', '-jar', 'fabric-server-launch.jar', 'nogui'],
    '127.0.0.1:25570',
    true,
  ]);
});

test('a Forge server is started with the newest version for this system', async () => {
  const folder = newFolder('user-', {
    'server.properties': '',
    'user_jvm_args.txt': '',
    'forge-1.20-installer.jar': 'x',
    [`${FORGE}/1.20.1-47.2.0/unix_args.txt`]: 'x',
    [`${FORGE}/1.20.1-47.10.0/unix_args.txt`]: 'x',
    [`${FORGE}/1.20.1-47.10.0/win_args.txt`]: 'x',
  });
  const { run, eula } = await inspect(folder, { memory: 2, windows: false });
  assert.deepEqual(run, ['java', '-Xmx2G', '@user_jvm_args.txt', `@${FORGE}/1.20.1-47.10.0/unix_args.txt`, 'nogui']);
  assert.equal(eula, false);
  assert.match((await inspect(folder, { windows: true })).run[3], /win_args/);
});

test('the suggested memory leaves some for the computer', () => {
  assert.equal(usualMemory(8 * GIBIBYTE), 4);
  assert.equal(usualMemory(4 * GIBIBYTE), 2);
  assert.ok(memoryChoices(8 * GIBIBYTE).at(-1) <= 6);
});

// ---- What it refuses

const refuses = (answers, field, saved) => assert.rejects(serverFrom(answers, saved), about(field));

test('a wrong answer names its question', async () => {
  const folder = newFolder('mc server ', { 'server.properties': '' });
  await refuses({}, 'host');
  await refuses({ host: 'local', folder: 'server' }, 'folder');
  await refuses({ host: 'local', folder: newFolder('empty-') }, 'folder');
  await refuses({ host: 'local', folder }, 'run');
  await refuses({ host: 'pterodactyl', panel: 'http://panel.example', key: 'k', server: 'abcd1234' }, 'panel');
  await refuses({ host: 'exaroton', server: 'srv1' }, 'key');
});

test('the EULA is accepted only by the person', async () => {
  const folder = newFolder('mc server ', { 'server.properties': '' });
  const eula = path.join(folder, 'eula.txt');
  await refuses({ host: 'local', folder, run: 'x' }, 'eula');
  assert.equal(existsSync(eula), false, 'nobody agreed yet');

  await serverFrom({ host: 'local', folder, run: 'x', eula: true });
  assert.match(readFileSync(eula, 'utf8'), /eula=true/);
});

test('a folder and a command may have spaces and quotes', async () => {
  const folder = newFolder('mc server ', { 'server.properties': '' });
  const run = '"/opt/my java/java" -jar "a b.jar"';
  const server = await serverFrom({ host: 'local', folder: `"${folder}"`, run, eula: true });
  assert.deepEqual([server.folder, server.run], [folder, ['/opt/my java/java', '-jar', 'a b.jar']]);
  assert.deepEqual(words('"C:\\My server\\java.exe" -jar x.jar'), ['C:\\My server\\java.exe', '-jar', 'x.jar']);
});

test('a saved key never goes to another address than the one it was given for', async () => {
  const saved = { host: 'pterodactyl', panel: 'https://a.example', key: 'saved', server: 'abcd1234' };
  const samePanel = await serverFrom({ host: 'pterodactyl', panel: 'https://a.example/', server: 'abcd1234' }, saved);
  assert.equal(samePanel.key, 'saved');

  await refuses({ host: 'pterodactyl', panel: 'https://b.example', server: 'abcd1234' }, 'key', saved);
  await refuses({ host: 'exaroton', server: 'srv1' }, 'key', saved);
  await refuses({ ...RCON, rcon: '10.0.0.9:2' }, 'password', { host: 'rcon', rcon: RCON.rcon, password: 'saved' });
});

// ---- Trying the answers

function pretendGame() {
  const folder = newFolder('mc-');
  makeServer(folder);
  return new Game(folder);
}

test('exaroton lists its servers, and a wrong key or server is noticed', async t => {
  const api = await exarotonApi(pretendGame());
  t.after(api.close);
  const options = { host: 'exaroton', ...api.options };
  assert.deepEqual(await serversOf(options), [{ id: 'srv1', name: 'Exa', address: 'exa.exaroton.me' }]);
  await assert.rejects(tryServer({ ...options, key: 'no' }), about('key'));
  await assert.rejects(tryServer({ ...options, server: 'other' }), about('server'));
});

test('a rented server is listed with the address that players use', async t => {
  const api = await pterodactylApi(pretendGame());
  t.after(api.close);
  const options = { host: 'pterodactyl', ...api.options };
  const listed = (await serversOf(options)).map(server => [server.id, server.address]);
  assert.deepEqual(listed, [['ffff0000', ''], ['abcd1234', 'play.example.com:25570']]);
  assert.equal((await tryServer(options)).state, 'offline');
});

test('a wrong RCON password is noticed', async t => {
  const game = pretendGame();
  game.state = 'online';
  const rcon = rconServer(game, 'right');
  const ping = pingServer(game);
  t.after(() => Promise.all([close(rcon), close(ping)]));

  const options = {
    host: 'rcon',
    rcon: `127.0.0.1:${await listen(rcon)}`,
    address: `127.0.0.1:${await listen(ping)}`,
  };
  await assert.rejects(tryServer({ ...options, password: 'wrong' }), about('password'));
  assert.equal((await tryServer({ ...options, password: 'right' })).state, 'online');
});

// ---- From the first page to the website

/** Runs the start file's work; the "browser" only writes down which pages it was asked to open. */
function startProgram(home) {
  const opened = [];
  const options = { home, say: () => {}, open: address => opened.push(address), onApp: app => apps.push(app) };
  return {
    go: more => go({ ...options, ...more }),
    async openedPage() {
      for (let tries = 0; tries < 200 && !opened.length; tries++) await new Promise(resolve => setTimeout(resolve, 20));
      return opened.shift();
    },
  };
}

test('from the first page to the website', async () => {
  const home = newFolder('home-');
  const folder = newFolder('mc-', { 'server.properties': '' });
  const answers = {
    host: 'local',
    folder,
    run: 'java-that-is-not-there',
    eula: true,
    name: 'Mine',
    address: '127.0.0.1:1',
    username: 'Owner',
    password2: 'a long password',
  };

  const program = startProgram(home);
  const running = program.go();
  const { ask, base } = await visit(await program.openedPage());
  for (const wrong of [{ username: 'a.b' }, { password2: 'short' }, { origin: 'http://x.example' }]) {
    const [field] = Object.keys(wrong);
    assert.equal((await ask('/setup/save', { ...answers, ...wrong })).json.field, field);
  }
  assert.equal(existsSync(path.join(home, 'config.json')), false);

  assert.equal((await ask('/setup/save', answers)).json.saved, true);
  const app = await running;
  assert.equal(app.here, `${base}/`, 'the website takes over the address');
  const state = await (await fetch(`${base}/api/state`)).json();
  assert.equal(typeof state.server.state, 'string');
  assert.equal((await fetch(`${base}/setup/state`)).status, 404, 'the setup is gone');

  // Opened twice: the browser shows the one that runs.
  assert.equal(await program.go(), null);
  assert.equal(await program.openedPage(), `${base}/`);
  await assert.rejects(program.go({ again: true }), /Close its window/);
  await app.close();

  await changeSettings(home);
});

/** The second visit: the saved password is kept without ever being shown. */
async function changeSettings(home) {
  await save(path.join(home, 'config.json'), { ...await load(home), server: { ...RCON, password: 'very-secret' } });
  const program = startProgram(home);
  const running = program.go({ again: true });
  const { ask } = await visit(await program.openedPage());

  const state = await ask('/setup/state');
  assert.equal(state.json.owned, true);
  assert.equal(state.json.settings.saved, true);
  assert.doesNotMatch(state.text, /very-secret/);

  const answers = { ...RCON, password: '', name: 'New name', join: 'play.example.com' };
  assert.equal((await ask('/setup/save', answers)).json.saved, true);
  await (await running).close();
  const { name, join, server } = await load(home);
  assert.deepEqual([name, join, server.password], ['New name', 'play.example.com', 'very-secret']);
}

test('no settings yet is not the same as damaged settings, on Windows too', async t => {
  const home = newFolder('home-');
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  t.after(() => Object.defineProperty(process, 'platform', platform));

  const systems = platform.value === 'win32' ? ['win32'] : ['win32', 'linux'];
  for (const value of systems) {
    Object.defineProperty(process, 'platform', { ...platform, value });
    await assert.rejects(load(path.join(home, 'nothing')), { code: 'ENOENT' });
  }
  writeFileSync(path.join(home, 'config.json'), '{"key":"secr', { mode: 0o600 });
  await assert.rejects(load(home), /not valid JSON/);
});
