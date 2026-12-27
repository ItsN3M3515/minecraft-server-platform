// Backups, restoring and replacing the world, on every kind of host.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { tar } from '../server/data/tar-write.mjs';
import { describeEveryHost } from './any-host.mjs';
import { makeWorld } from './fake-world.mjs';

const REGION_SIZE = 1_500_000;
const TAR_BLOCK = 512;
const TAR_END = 2 * TAR_BLOCK;

describeEveryHost(openServer => {
  let server, good, refused;
  before(async () => {
    server = await openServer();
    ({ good, refused } = server);
    await server.start();
  });
  after(() => server.close());

  const snapshots = async () => (await good('backups')).snapshots;
  const uploadWorld = async archive =>
    (await server.transfer({ op: 'world-upload', name: 'w.tar', size: archive.length }, archive)).answer;

  test('a backup of a running server pauses autosave and saves first', async () => {
    await good('backup-now', { label: 'Keep me' });
    const log = readFileSync(server.file('logs/latest.log'), 'utf8');
    const saved = log.indexOf('Saved the game');
    assert.ok(log.indexOf('disabled') < saved && saved < log.lastIndexOf('now enabled'));
  });

  test('without a confirmed save there is no backup, and autosave comes back on', async t => {
    if (!server.game) return t.skip('the server runs in another process');
    const { heard } = server.game;
    server.game.isSilentAboutSaving = true;
    const before = (await snapshots()).length;
    await refused('SAVE_TIMEOUT', 'backup-now');

    const heardBefore = heard.length;
    const interrupted = server.ask('backup-now');
    while (!heard.slice(heardBefore).includes('save-off')) await wait(10);
    await server.data.close();
    assert.equal(heard.at(-1), 'save-on', 'the website closed during a backup');
    assert.equal((await interrupted).error, 'SAVE_TIMEOUT');

    server.game.isSilentAboutSaving = false;
    assert.equal(heard.at(-1), 'save-on');
    assert.equal((await snapshots()).length, before);
  });

  test('restoring brings the world back exactly', async () => {
    await server.stop();
    const { id } = (await snapshots()).find(snapshot => snapshot.label === 'Keep me');
    assert.match(id, /^[0-9a-f]{8}$/);
    writeFileSync(server.file('world/region/r.0.0.mca'), 'broken');
    writeFileSync(server.file('world/region/extra.mca'), 'extra');

    const difference = await good('backup-diff', { id });
    assert.deepEqual(difference.modsAdded, []);
    assert.equal(difference.world.now, 'world');

    await good('backup-restore', { id });
    assert.equal(readFileSync(server.file('world/region/r.0.0.mca')).length, REGION_SIZE);
    assert.equal(existsSync(server.file('world/region/extra.mca')), false);
    assert.equal(readdirSync(server.file('world/region')).length, 2);
    const leftovers = readdirSync(path.join(server.home, 'backups')).filter(name => /work|part/.test(name));
    assert.deepEqual(leftovers, []);
    assert.equal((await snapshots()).some(snapshot => snapshot.kind === 'before-restore'), true);
  });

  test('old backups make room, a labelled one stays', async () => {
    for (let count = 0; count < 4; count++) await good('backup-now');
    const left = await snapshots();
    assert.equal(left.filter(snapshot => !snapshot.keep).length, 3);
    assert.equal(left.some(snapshot => snapshot.label === 'Keep me'), true);
  });

  test('a damaged world upload changes nothing', async () => {
    const wayOut = await archiveOf({ '../outside.txt': Buffer.from('x') });
    // Cut off between two files: every file so far is whole, but the block of zeros at the end is missing.
    const cutOff = (await theirWorld()).subarray(0, -TAR_END);
    for (const archive of [wayOut, cutOff]) {
      assert.equal((await uploadWorld(archive)).error, 'BAD_ARCHIVE');
      assert.ok(existsSync(server.file('world/level.dat')));
    }
  });

  test('a good world upload replaces the world', async () => {
    const answer = await uploadWorld(await theirWorld());
    assert.equal(answer.ok, true, answer.error);
    assert.equal((await good('leaderboard')).facts.worldDays, 99);
    assert.equal(readFileSync(server.file('world/region/r.mca'), 'utf8'), 'theirs');
  });

  test('the world is downloaded as one archive', async () => {
    const { answer, file } = await server.transfer({ op: 'world-download' });
    assert.match(answer.name, /^world-.*\.tar$/);
    assert.equal(file.length % TAR_BLOCK, 0);
  });

  test('a world that cannot be backed up is moved aside, never removed', async () => {
    rmSync(server.file('world/level.dat'));
    writeFileSync(server.file('world/region/r.mca'), 'only copy');

    const answer = await uploadWorld(await theirWorld());
    assert.equal(answer.ok, true, answer.error);
    assert.equal(readFileSync(server.file(`${answer.kept}/region/r.mca`), 'utf8'), 'only copy');
    assert.equal(readFileSync(server.file('world/region/r.mca'), 'utf8'), 'theirs');
  });
});

/** An archive of somebody else's world, 99 days old. */
async function theirWorld() {
  const folder = mkdtempSync(path.join(tmpdir(), 'up-'));
  try {
    makeWorld(folder, 'Their World', 99);
    return await archiveOf({
      'Their World/level.dat': readFileSync(path.join(folder, 'Their World/level.dat')),
      'Their World/region/r.mca': Buffer.from('theirs'),
    });
  } finally {
    rmSync(folder, { recursive: true });
  }
}

async function archiveOf(files) {
  const entries = Object.entries(files).map(([name, content]) => ({ name, size: content.length, open: () => [content] }));
  const parts = [];
  for await (const part of tar(entries)) parts.push(part);
  return Buffer.concat(parts);
}
