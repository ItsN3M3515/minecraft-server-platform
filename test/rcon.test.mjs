// A server on another computer, reached only through RCON, with and without its folder.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { connect } from '../server/config.mjs';
import { createData } from '../server/data/index.mjs';
import { createLock } from '../server/lock.mjs';
import { Game, close, listen, pingServer, rconServer } from './fake-game.mjs';
import { makeServer } from './fake-world.mjs';

let game, servers, options;

before(async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'mc-'));
  makeServer(folder);
  game = new Game(folder);
  game.state = 'online';

  const ping = pingServer(game);
  const rcon = rconServer(game, 'pw');
  servers = [ping, rcon];
  options = {
    host: 'rcon',
    address: `127.0.0.1:${await listen(ping)}`,
    rcon: `127.0.0.1:${await listen(rcon)}`,
    password: 'pw',
  };
});

after(async () => {
  for (const server of servers) await close(server);
  rmSync(game.folder, { recursive: true });
});

const withoutFiles = () => createData({ host: connect(options), lock: createLock(), folder: '/nowhere' });

test('without files the console shows what was said', async () => {
  const data = withoutFiles();
  const sent = await data.execute({ op: 'command', text: 'list' });
  assert.match(sent.reply, /Did list from \(address hidden\)/);
  assert.match((await data.execute({ op: 'console' })).lines.join(), /> list/);
});

test('without files the rest is refused and hidden', async () => {
  const data = withoutFiles();
  assert.equal((await data.execute({ op: 'files', path: '' })).error, 'FILES_UNAVAILABLE');
  assert.ok(data.cannot.includes('server.start') && data.cannot.includes('files.read'));

  const download = data.stream({ op: 'download', path: 'a.txt' });
  assert.equal(await new Promise(resolve => download.on('close', resolve)), 1);
  assert.equal(JSON.parse(download.stdout.read()).error, 'FILES_UNAVAILABLE');
});

test('the speed of the server is worked out from its reply', async () => {
  const { metrics } = await withoutFiles().readStatus();
  assert.deepEqual(metrics, { tps: 16.7, tick: 60, heap: null, heapMax: null });
});

test('with the folder, rules are confirmed by the reply', async () => {
  const host = connect({ ...options, folder: game.folder });
  const data = createData({ host, lock: createLock(), folder: path.join(game.folder, 'b') });
  const answer = await data.execute({ op: 'gamerule', name: 'random_tick_speed', value: 5 });
  assert.equal(answer.confirmed, true);
  assert.ok(!data.cannot.includes('files.read'));
});
