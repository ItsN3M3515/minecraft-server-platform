// The whole program over real HTTP: setup, settings, login, pages and the three actions.
// The tests build on each other: one website, used in the order a person would.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { passwordKey } from '../site/public/account.js';
import { check } from '../server/config.mjs';
import { save } from '../server/private-files.mjs';
import { startReal } from '../server/start.mjs';
import { Game } from './fake-game.mjs';
import { exarotonApi } from './fake-hosts.mjs';
import { makeServer } from './fake-world.mjs';

const ROOT = path.join(import.meta.dirname, '..');
const OWNER = { username: 'Owner', password: 'a long password' };
const NEW_PASSWORD = 'another long one';
const HAS_FILE_MODES = process.platform !== 'win32';
const OPEN_TO_OTHERS = 0o077;
const SERVER = '/api/servers/survival';

let home, game, api, app, base, csrf;
let cookies = {};

before(async () => {
  home = mkdtempSync(path.join(tmpdir(), 'home-'));
  const folder = mkdtempSync(path.join(tmpdir(), 'mc-'));
  makeServer(folder);
  game = new Game(folder);
  api = await exarotonApi(game, { key: 'a-very-secret-key' });
});

after(async () => {
  await app?.close();
  await api.close();
  for (const folder of [home, game.folder]) rmSync(folder, { recursive: true });
});

// ---- Before the website runs

test('without settings the program says what to run', async () => {
  const { code, output } = await runProgram('start', []);
  assert.equal(code, 1);
  assert.match(output, /npm run setup/);
});

test('setup asks, checks and saves; keys never appear on the screen', async () => {
  // The pretend host cannot be exaroton.com, so the setup is tried with the kind that takes an address.
  const { code, output } = await runProgram('setup', [
    'My server', '4', '127.0.0.1:1', '127.0.0.1:2', 'rcon-secret', '-',
    OWNER.username, 'short', OWNER.password, OWNER.password,
  ]);
  assert.equal(code, 0, output);
  assert.match(output, /At least 12/);
  assert.match(output, /Owner created/);
  assert.doesNotMatch(output, /rcon-secret|a long password/);

  if (HAS_FILE_MODES) {
    for (const name of ['config.json', 'keys.json', 'site.db']) {
      assert.equal(statSync(path.join(home, name)).mode & OPEN_TO_OTHERS, 0, name);
    }
  }
  const server = { host: 'exaroton', ...api.options };
  await save(path.join(home, 'config.json'), { name: 'My server', port: 0, join: 'play.example.com', server });
});

test('settings that others can read are refused', { skip: !HAS_FILE_MODES }, async () => {
  const settings = path.join(home, 'config.json');
  chmodSync(settings, 0o644);
  await assert.rejects(startReal({ home }), /others can read/);
  chmodSync(settings, 0o600);
});

test('settings that open the site to the network or name no real host are refused', () => {
  const good = { name: 'x', server: { host: 'local' } };
  const mistakes = [{ listen: '0.0.0.0' }, { origin: 'http://a.example' }, { server: { host: 'demo' } }, { server: {} }];
  for (const mistake of mistakes) assert.throws(() => check({ ...good, ...mistake }));
});

test('what a cut-off backup left behind is gone after the next start', async () => {
  const backups = path.join(home, 'backups');
  const names = ['work-a1B2c3/world/level.dat', '0123456789abcdef.tar.gz.part', '0123456789abcdef.tar.gz', 'mine.txt'];
  mkdirSync(path.join(backups, 'work-a1B2c3/world'), { recursive: true });
  for (const name of names) writeFileSync(path.join(backups, name), 'x');

  await (await startWebsite()).close();
  assert.deepEqual(readdirSync(backups).sort(), ['0123456789abcdef.tar.gz', 'mine.txt']);
});

// ---- Visitors

test('visitors see the site and nothing private', async () => {
  app = await startWebsite();
  base = `http://127.0.0.1:${app.port}`;
  const page = await ask('/');
  assert.equal(page.status, 200);
  assert.match(page.text, /My server/);
  assert.match(page.headers.get('content-security-policy'), /default-src/);

  const state = await waitForState('offline', ({ server }) => server.state === 'stopped');
  assert.equal(state.me, null);
  assert.equal(state.address, undefined);
  for (const address of [`${SERVER}/files?path=`, `${SERVER}/console`, '/api/activity']) {
    assert.equal((await ask(address)).status, 401, address);
  }
  assert.equal((await ask('/api/host', {})).status, 404);
  for (const address of ['/../private/config.json', '/keys.json']) assert.equal((await ask(address)).status, 404);
});

test('visitors cannot start the server', async () => {
  assert.notEqual((await act('start')).status, 200);
  assert.equal(game.state, 'offline');
});

test("someone else's page that points at this computer is refused", async () => {
  assert.equal(await statusOf('/', { host: 'evil.example' }), 421);
});

test('every file that the pages link to is served, also from subfolders', async () => {
  const found = await linkedFiles('/');
  assert.ok(found.has('/app.js') && found.has('/fonts/Monocraft.ttf') && found.has('/art/stone.png'));
  for (const [file, answer] of found) assert.equal(answer.status, 200, file);
});

test('an address with a way out of the pages folder is not served', async () => {
  const outside = [
    '/art/../../src/worker.js', '/art/..%2f..%2fsrc/worker.js', '/art%2fstone.png',
    '/art\\..\\..\\src\\worker.js', '/art', '/art/',
  ];
  for (const address of outside) assert.equal(await statusOf(address), 404, address);
});

// ---- The owner

test('a wrong password does not log in', async () => {
  assert.notEqual((await logIn('another password')).status, 200);
});

test('the owner logs in', async () => {
  const answer = await logIn(OWNER.password);
  assert.ok(answer.status < 300, answer.text);

  const { json } = await ask('/api/state');
  csrf = json.me.csrf;
  assert.ok(json.me.permissions.includes('server.start'));
  assert.equal(json.address, 'play.example.com');
});

test("another website cannot use the owner's login", async () => {
  assert.equal((await act('start', {}, { 'x-csrf': 'x' })).status, 403);
  assert.equal((await act('start', {}, { origin: 'http://evil.example' })).status, 403);
});

test('start, players, countdown restart and stop reach the server', async () => {
  assert.equal((await act('start')).status, 200);
  await waitForState('online', ({ server, action }) => server.state === 'online' && action.status === 'done');
  game.players = ['Anna'];
  await waitForState('one player', ({ server }) => server.players?.online === 1);

  const restart = await act('restart', { countdown: true });
  assert.equal(restart.status, 200, restart.text);
  await waitForState('restarted', ({ action }) =>
    action.kind === 'restart' && action.status !== 'pending' && !action.active);
  assert.equal((await ask('/api/state')).json.action.status, 'done');
  assert.equal(game.heard.filter(command => command.startsWith('say')).length, 4);

  game.players = [];
  await waitForState('empty', ({ server }) => server.players?.online === 0);
  assert.equal((await act('stop')).status, 200);
  await waitForState('stopped', ({ server, action }) =>
    server.state === 'stopped' && action.kind === 'stop' && action.status === 'done');
});

test('pages read and change the server through the website', async () => {
  const files = await ask(`${SERVER}/files?path=`);
  assert.equal(files.status, 200, files.text);
  assert.equal(files.json.level, 'world');

  const { mtime } = (await ask(`${SERVER}/settings`)).json;
  const saved = await ask(`${SERVER}/settings`, { values: { motd: 'From the site' }, mtime });
  assert.equal(saved.status, 200, saved.text);
  assert.match(readFileSync(path.join(game.folder, 'server.properties'), 'utf8'), /motd=From the site/);
  assert.equal(existsSync(path.join(game.folder, '.panel-backups')), true);

  assert.equal((await ask('/api/boards')).json.players[0].name, 'Anna');
});

test('a second device waits until it is approved here', async () => {
  const firstDevice = cookies;
  cookies = {};
  const login = await logIn(OWNER.password);
  assert.equal(login.status, 202);
  assert.equal(login.json.held, true);

  const { output } = await runProgram('logins', ['1']);
  assert.match(output, /Approved/, output);
  await ask('/api/login/held', {});
  assert.ok((await ask('/api/state')).json.me);
  cookies = firstDevice;
});

test('a new password logs every device out', async () => {
  const { output } = await runProgram('password', [OWNER.username, NEW_PASSWORD, NEW_PASSWORD]);
  assert.match(output, /Password changed/, output);
  assert.equal((await ask('/api/state')).json.me, null);
});

// ---- Running the program

/** Runs one command of the program, as in a terminal, and types the answers. */
function runProgram(command, answers) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, ['server/main.mjs', command], {
      cwd: ROOT,
      env: { ...process.env, PANEL_HOME: home },
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', part => { output += part; });
    child.on('close', code => resolve({ code, output }));
    child.stdin.end(answers.map(answer => `${answer}\n`).join(''));
  });
}

function startWebsite() {
  return startReal({ home, step: 10, every: 200, log() {} });
}

// ---- The browser

/** Asks the website what a browser would ask, and keeps the cookies. */
async function ask(address, body, headers = {}) {
  const response = await fetch(base + address, {
    method: body ? 'POST' : 'GET',
    body: body && JSON.stringify(body),
    headers: {
      origin: base,
      'sec-fetch-site': 'same-origin',
      cookie: Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join('; '),
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(csrf ? { 'x-csrf': csrf } : {}),
      ...headers,
    },
  });
  for (const cookie of response.headers.getSetCookie()) {
    const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie);
    cookies[name] = value;
  }
  const text = await response.text();
  const isJson = response.headers.get('content-type')?.includes('json');
  return { status: response.status, text, json: isJson ? JSON.parse(text) : null, headers: response.headers };
}

function act(kind, more = {}, headers = {}) {
  return ask('/api/action', { id: crypto.randomUUID(), kind, ...more }, headers);
}

async function logIn(password) {
  const key = await passwordKey(OWNER.username, password);
  return ask('/api/login', { username: OWNER.username, key, check: '' });
}

async function waitForState(name, isReached) {
  let json;
  for (let tries = 0; tries < 150; tries++) {
    ({ json } = await ask('/api/state'));
    if (isReached(json)) return json;
    await wait(40);
  }
  return assert.fail(`never ${name}: ${JSON.stringify(json.action)}`);
}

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
function statusOf(address, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = http.get({ port: app.port, host: '127.0.0.1', path: address, headers }, response => {
      response.resume();
      resolve(response.statusCode);
    });
    request.on('error', reject);
  });
}
