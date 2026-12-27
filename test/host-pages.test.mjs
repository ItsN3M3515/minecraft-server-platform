// What the pages read and change on every kind of host, while the server is off and while it runs.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { describeEveryHost } from './any-host.mjs';

describeEveryHost(openServer => {
  let server, good, refused;
  before(async () => {
    server = await openServer();
    ({ good, refused } = server);
  });
  after(() => server.close());

  test('the world and the software are recognised', async () => {
    await server.data.learn();
    assert.deepEqual(server.data.about(), { world: 'World', loader: 'Fabric' });
  });

  test('players and their statistics are read while the server is off', async () => {
    const { people, running } = await good('players');
    assert.equal(people[0].stats.deaths, 4);
    assert.equal(people[0].lastSeen, '2026-11-30 10:00:00 +0000');
    assert.equal(running, false);
  });

  test('the leaderboard is read while the server is off', async () => {
    const { players, facts } = await good('leaderboard');
    assert.equal(players[0].name, 'Anna');
    assert.equal(players[0].diamonds, 5);
    assert.equal(players[0].dragonKills, 0);
    assert.equal(facts.worldDays, 3);
    assert.deepEqual(facts.topKiller, { mob: 'creeper', count: 3 });
  });

  test('rules, mods and updates are read while the server is off', async () => {
    assert.deepEqual((await good('gamerules')).rules, [
      { name: 'keep_inventory', type: 'bool', value: false },
      { name: 'random_tick_speed', type: 'int', value: 3 },
    ]);
    assert.equal((await good('mods')).mods[0].file, 'example-1.0.jar');
    assert.equal((await good('updates')).auto, false);
    await refused('UPDATER_MISSING', 'update-now', { set: 'x' });
  });

  test('settings are checked and saved, and the password stays hidden', async () => {
    const { properties, mtime } = await good('settings');
    assert.equal(properties['rcon.password'], '(hidden)');
    await refused('INVALID_SETTING', 'settings-save', { values: { 'max-players': '9999' }, mtime });

    await good('settings-save', { values: { 'max-players': '30' }, mtime });
    assert.equal((await good('settings')).properties['max-players'], '30');
  });

  test('switching worlds brings the settings of each world along', async () => {
    await good('world-create', {
      name: 'second',
      title: 'Second',
      seed: '42',
      gamemode: 'creative',
      difficulty: 'hard',
      hardcore: 'false',
    });

    await good('world-switch', { name: 'second' });
    const second = (await good('settings')).properties;
    assert.equal(second['level-name'], 'second');
    assert.equal(second['level-seed'], '42');
    assert.equal(second.gamemode, 'creative');

    await good('world-switch', { name: 'world' });
    const first = (await good('settings')).properties;
    assert.equal(first.gamemode, 'survival');
    assert.equal(first['level-seed'], '');
  });

  test('a mod that is turned off is moved aside, after a backup', async () => {
    await good('mod-toggle', { file: 'example-1.0.jar', enabled: false });
    assert.ok(existsSync(server.file('mods/disabled/example-1.0.jar')));
    assert.equal((await good('backups')).snapshots[0].kind, 'before-mods');
  });

  test('the running console gives only the new lines, without addresses', async () => {
    await server.start();
    const first = await good('console');
    assert.match(first.lines.join('\n'), /Done/);
    assert.match(first.cursor, /^\d{1,20}-\d{1,20}$/);

    await good('command', { text: '/list' });
    await wait(80);
    const next = await good('console', { since: first.cursor });
    assert.equal(next.reset, false);
    assert.equal(next.lines.length, 1);
    assert.match(next.lines[0], /Did list from \(address hidden\)/);
  });

  test('a running server takes rules and players through the console', async () => {
    await refused('USE_SERVER_CONTROLS', 'command', { text: '/minecraft:stop' });
    assert.equal((await good('gamerule', { name: 'keep_inventory', value: true })).confirmed, true);
    await refused('INVALID_GAMERULE', 'gamerule', { name: 'keep_inventory', value: 4 });
    assert.equal((await good('player', { action: 'allow', name: 'Anna' })).via, 'console');
  });

  test('the world of a running server cannot be deleted, switched or restored', async () => {
    await refused('WORLD_IN_USE', 'file', { action: 'delete', path: 'world/region' });
    await refused('SERVER_RUNNING', 'world-switch', { name: 'second' });
    await refused('SERVER_RUNNING', 'backup-restore', { id: 'ab' });
  });

  test('two big things never overlap', async () => {
    await server.lock.hold('test', () => refused('ACTION_IN_PROGRESS', 'backup-now'));
    assert.equal(server.lock.busy, false);
  });
});
