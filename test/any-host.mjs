// The same pretend server behind every kind of host, ready to be asked. What works on one must work on all.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { connect } from '../server/config.mjs';
import { createData } from '../server/data/index.mjs';
import { createLock } from '../server/lock.mjs';
import { Game, close, listen, pingServer } from './fake-game.mjs';
import { exarotonApi, pterodactylApi } from './fake-hosts.mjs';
import { makeServer } from './fake-world.mjs';

const HOSTS = { local: localHost, exaroton: exarotonHost, pterodactyl: pterodactylHost };

/** Runs the tests that `define` adds once for every kind of host. */
export function describeEveryHost(define) {
  for (const kind of Object.keys(HOSTS)) describe(kind, () => define(() => openServer(HOSTS[kind])));
}

async function openServer(openHost) {
  const folder = mkdtempSync(path.join(tmpdir(), 'mc-'));
  const home = mkdtempSync(path.join(tmpdir(), 'home-'));
  makeServer(folder);
  makeLogOld(folder);

  const { game, options, closeHost } = await openHost(folder);
  const host = connect(options);
  const lock = createLock();
  const data = createData({
    host,
    lock,
    folder: path.join(home, 'backups'),
    keep: 3,
    patience: 2,
    log: () => {},
    skins: async people => people,
  });

  const ask = (op, more = {}) => data.execute({ op, ...more });

  return {
    folder,
    home,
    game,
    host,
    lock,
    data,
    file: name => path.join(folder, name),
    ask,
    async good(op, more) {
      const answer = await ask(op, more);
      assert.equal(answer.ok, true, `${op}: ${answer.error}`);
      return answer;
    },
    async refused(code, op, more) {
      assert.equal((await ask(op, more)).error, code);
    },
    transfer: (request, content) => transfer(data, request, content),
    async start() {
      await host.power('start');
      await waitForState(host, 'online');
    },
    async stop() {
      await host.power('stop');
      await waitForState(host, 'offline');
      makeLogOld(folder);
    },
    async close() {
      await host.close?.();
      await closeHost();
      for (const name of [folder, home]) rmSync(name, { recursive: true, force: true });
    },
  };
}

async function localHost(folder) {
  const port = await freePort();
  const run = [process.execPath, path.join(import.meta.dirname, 'fake-game.mjs'), 'run', String(port)];
  return { options: { host: 'local', folder, run, address: `127.0.0.1:${port}` }, closeHost() {} };
}

async function freePort() {
  const server = pingServer({ players: [] });
  const port = await listen(server);
  await close(server);
  return port;
}

async function exarotonHost(folder) {
  const game = new Game(folder);
  const api = await exarotonApi(game);
  return { game, options: { host: 'exaroton', ...api.options }, closeHost: api.close };
}

async function pterodactylHost(folder) {
  const game = new Game(folder);
  const api = await pterodactylApi(game);
  return { game, options: { host: 'pterodactyl', ...api.options }, closeHost: api.close };
}

/** A log that was just written counts as a server that may still be running. */
function makeLogOld(folder) {
  const tenMinutesAgo = Date.now() / 1000 - 600;
  utimesSync(path.join(folder, 'logs/latest.log'), tenMinutesAgo, tenMinutesAgo);
}

async function waitForState(host, wanted) {
  for (let tries = 0; tries < 100; tries++) {
    if ((await host.status()).state === wanted) return;
    await wait(50);
  }
  assert.fail(`never ${wanted}`);
}

/** Uploads or downloads: the first line of the answer is JSON, what follows it is the file. */
function transfer(data, request, content) {
  return new Promise(resolve => {
    const child = data.stream(request);
    const parts = [];
    child.stdout.on('data', part => parts.push(part));
    child.on('close', code => {
      const received = Buffer.concat(parts);
      const lineEnd = received.indexOf('\n');
      const [line, file] = lineEnd < 0 ? [received, null] : [received.subarray(0, lineEnd), received.subarray(lineEnd + 1)];
      resolve({ code, answer: JSON.parse(line), file });
    });
    child.stdin.end(content);
  });
}
