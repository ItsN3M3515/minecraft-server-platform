// The same questions to every kind of host: what works on one must work on all.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, symlinkSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { connect } from '../server/config.mjs';
import { createData } from '../server/data/index.mjs';
import { readProperties, setProperties } from '../server/data/properties.mjs';
import { createLock } from '../server/lock.mjs';
import { playerBoard } from '../server/data/boards.mjs';
import { safeName } from '../server/data/archive-rules.mjs';
import { tar } from '../server/data/tar-write.mjs';
import { folderFiles } from '../server/hosts/folder.mjs';
import { ANNA, Game, close, exarotonApi, listen, makeServer, makeWorld, pingServer, pterodactylApi, rconServer } from './fake.mjs';

const freePort = async () => { const s = pingServer({ players: [] }), p = await listen(s); await close(s); return p; };
const makers = {
  async local(folder) {
    const port = await freePort();
    return { options: { host: 'local', folder, run: [process.execPath, path.join(import.meta.dirname, 'fake.mjs'), 'run', String(port)], address: `127.0.0.1:${port}` }, close() {} };
  },
  async exaroton(folder) { const game = new Game(folder), api = await exarotonApi(game); return { game, options: { host: 'exaroton', ...api.options }, close: api.close }; },
  async pterodactyl(folder) { const game = new Game(folder), api = await pterodactylApi(game); return { game, options: { host: 'pterodactyl', ...api.options }, close: api.close }; },
};

for (const [kind, make] of Object.entries(makers)) describe(kind, () => {
  let folder, home, side, host, data, lock;
  const ask = (op, more = {}) => data.execute({ op, ...more });
  const good = async (op, more) => { const a = await ask(op, more); assert.equal(a.ok, true, `${op}: ${a.error}`); return a; };
  const refused = async (code, op, more) => assert.equal((await ask(op, more)).error, code);
  const state = async wanted => { for (let i = 0; i < 100; i++) { if ((await host.status()).state === wanted) return; await wait(50); } assert.fail(`never ${wanted}`); };
  const old = () => { const f = path.join(folder, 'logs/latest.log'), t = Date.now() / 1000 - 600; utimesSync(f, t, t); };
  const send = (request, content) => new Promise(ok => {
    const child = data.stream(request), out = [];
    child.stdout.on('data', d => out.push(d)); child.on('close', code => ok({ code, out: Buffer.concat(out) }));
    child.stdin.end(content);
  });
  before(async () => {
    folder = mkdtempSync(path.join(tmpdir(), 'mc-')); home = mkdtempSync(path.join(tmpdir(), 'home-'));
    makeServer(folder); old(); side = await make(folder); host = connect(side.options); lock = createLock();
    data = createData({ host, lock, folder: path.join(home, 'backups'), keep: 3, patience: 2, log: (...a) => { side.logged = a; }, skins: async p => p });
  });
  after(async () => { await host.close?.(); await side.close(); for (const f of [folder, home]) rmSync(f, { recursive: true, force: true }); });

  test('pages read the server while it is off', async () => {
    await data.learn(); assert.deepEqual(data.about(), { world: 'World', loader: 'Fabric' });
    const p = await good('players'); assert.equal(p.people[0].stats.deaths, 4); assert.equal(p.people[0].lastSeen, '2026-11-30 10:00:00 +0000'); assert.equal(p.running, false);
    const b = await good('leaderboard'); assert.equal(b.players[0].name, 'Anna'); assert.equal(b.players[0].diamonds, 5); assert.equal(b.players[0].dragonKills, 0); assert.equal(b.facts.worldDays, 3); assert.deepEqual(b.facts.topKiller, { mob: 'creeper', count: 3 });
    assert.deepEqual((await good('gamerules')).rules, [{ name: 'keep_inventory', type: 'bool', value: false }, { name: 'random_tick_speed', type: 'int', value: 3 }]);
    assert.equal((await good('mods')).mods[0].file, 'example-1.0.jar');
    assert.equal((await good('updates')).auto, false); await refused('UPDATER_MISSING', 'update-now', { set: 'x' });
  });
  test('files: list, read, write, secrets stay hidden', async () => {
    const root = await good('files', { path: '' }); assert.equal(root.level, 'world'); assert.ok(root.entries[0].folder);
    await refused('NOT_A_FILE', 'read', { path: 'nothing.txt' });
    const s = await good('read', { path: 'server.properties' }); assert.doesNotMatch(s.content, /very-secret/); assert.equal(s.downloadable, false); assert.match(s.mtime, /^\d{1,20}$/);
    await good('write', { path: 'server.properties', content: s.content.replace('Hello', 'Hi there'), mtime: s.mtime });
    const now = readFileSync(path.join(folder, 'server.properties'), 'utf8'); assert.match(now, /motd=Hi there/); assert.match(now, /rcon\.password=very-secret/);
    await refused('FILE_CHANGED', 'write', { path: 'server.properties', content: 'x', mtime: s.mtime });
    const j = await good('read', { path: 'config/example.json' }); await refused('INVALID_JSON', 'write', { path: 'config/example.json', content: '{', mtime: j.mtime });
    const list = await good('files', { path: '.panel-backups' }), copy = await good('read', { path: `.panel-backups/${list.entries[0].name}` }); assert.doesNotMatch(copy.content, /very-secret/); assert.equal(copy.downloadable, false);
    assert.equal((await ask('read', { path: '../../etc/passwd' })).ok, false);
  });
  test('files: a password written another way stays hidden too', async () => {
    const at = path.join(folder, 'config/copy of server.properties'), text = 'motd=A\n rcon.password = first-secret\nmanagement-server-secret: second-secret\n'; writeFileSync(at, text);
    const seen = await good('read', { path: 'config/copy of server.properties' }); assert.doesNotMatch(seen.content, /secret$/m);
    await good('write', { path: 'config/copy of server.properties', content: seen.content.replace('motd=A', 'motd=B'), mtime: seen.mtime }); assert.equal(readFileSync(at, 'utf8'), text.replace('motd=A', 'motd=B'));
  });
  test('files: text in another encoding is shown, never saved back damaged', async () => {
    const raw = Buffer.from('say=\u00a1Se\u00f1or!\n', 'latin1'), at = path.join(folder, 'config/old.properties'); writeFileSync(at, raw);
    const seen = await good('read', { path: 'config/old.properties' }); assert.match(seen.content, /^say=/); assert.equal(seen.editable, false);
    await refused('EDIT_DENIED', 'write', { path: 'config/old.properties', content: seen.content, mtime: seen.mtime }); assert.ok(readFileSync(at).equals(raw));
    const settings = path.join(folder, 'server.properties'), had = readFileSync(settings), odd = Buffer.concat([had, Buffer.from('resource-pack-prompt=S\u00ed\n', 'latin1')]);
    writeFileSync(settings, odd); await refused('EDIT_DENIED', 'settings-save', { values: { 'max-players': '30' }, mtime: (await good('settings')).mtime }); assert.ok(readFileSync(settings).equals(odd));
    writeFileSync(settings, had);
  });
  test('files: a new name or a deletion uncovers nothing', async () => {
    await refused('PATH_DENIED', 'file', { action: 'rename', path: 'server.properties', name: 'a.txt' });
    await refused('PATH_DENIED', 'file', { action: 'rename', path: 'logs', name: 'old' });
    await good('file', { action: 'mkdir', path: '', name: 'crash-reports' }); writeFileSync(path.join(folder, 'crash-reports/a.txt'), 'from 203.0.113.9');
    const { kept } = await good('file', { action: 'delete', path: 'crash-reports' }), seen = await good('read', { path: `${kept}/a.txt` });
    assert.doesNotMatch(seen.content, /203\.0/); assert.equal(seen.downloadable, false);
    await refused('PATH_DENIED', 'file', { action: 'rename', path: kept, name: 'x' });
    await refused('PATH_DENIED', 'file', { action: 'delete', path: 'WORLD' });
  });
  test('files: folder, rename, delete keeps a copy', async () => {
    await good('file', { action: 'mkdir', path: 'config', name: 'new one' }); await refused('NAME_TAKEN', 'file', { action: 'mkdir', path: 'config', name: 'new one' });
    assert.equal((await good('file', { action: 'rename', path: 'config/new one', name: 'second' })).path, 'config/second');
    const gone = await good('file', { action: 'delete', path: 'config/example.json' }); assert.equal(readFileSync(path.join(folder, gone.kept), 'utf8'), '{"a":1}'); assert.equal(existsSync(path.join(folder, 'config/example.json')), false);
    await refused('PATH_DENIED', 'file', { action: 'delete', path: 'world' });
  });
  test('settings, worlds and mods while off', async () => {
    const s = await good('settings'); assert.equal(s.properties['rcon.password'], '(hidden)');
    await refused('INVALID_SETTING', 'settings-save', { values: { 'max-players': '9999' }, mtime: s.mtime });
    await good('settings-save', { values: { 'max-players': '30' }, mtime: s.mtime }); assert.equal((await good('settings')).properties['max-players'], '30');
    await good('world-create', { name: 'second', title: 'Second', seed: '42', gamemode: 'creative', difficulty: 'hard', hardcore: 'false' });
    await good('world-switch', { name: 'second' }); let p = (await good('settings')).properties; assert.equal(p['level-name'], 'second'); assert.equal(p['level-seed'], '42'); assert.equal(p.gamemode, 'creative');
    await good('world-switch', { name: 'world' }); p = (await good('settings')).properties; assert.equal(p.gamemode, 'survival'); assert.equal(p['level-seed'], '');
    await good('mod-toggle', { file: 'example-1.0.jar', enabled: false }); assert.ok(existsSync(path.join(folder, 'mods/disabled/example-1.0.jar')));
    assert.equal((await good('backups')).snapshots[0].kind, 'before-mods');
  });
  test('upload and download', async () => {
    const big = Buffer.alloc(1_200_000, 'abc'), up = await send({ op: 'upload', path: 'config', name: 'big.bin', size: big.length }, big); assert.equal(JSON.parse(up.out).path, 'config/big.bin');
    const down = await send({ op: 'download', path: 'config/big.bin' }), end = down.out.indexOf(10); assert.equal(JSON.parse(down.out.subarray(0, end)).size, big.length); assert.ok(down.out.subarray(end + 1).equals(big)); assert.equal(down.code, 0);
    const short = await send({ op: 'upload', path: 'config', name: 'short.bin', size: 100 }, 'only this'); assert.equal(JSON.parse(short.out).error, 'UPLOAD_INCOMPLETE'); assert.equal(existsSync(path.join(folder, 'config/short.bin')), false);
    assert.equal(JSON.parse((await send({ op: 'download', path: 'server.properties' })).out).error, 'DOWNLOAD_DENIED');
  });
  test('running: console, commands, rules, backup with autosave paused', async () => {
    await host.power('start'); await state('online');
    const first = await good('console', {}); assert.match(first.lines.join('\n'), /Done/); assert.match(first.cursor, /^\d{1,20}-\d{1,20}$/);
    await good('command', { text: '/list' }); await wait(80);
    const next = await good('console', { since: first.cursor }); assert.equal(next.reset, false); assert.equal(next.lines.length, 1); assert.match(next.lines[0], /Did list from \(address hidden\)/);
    await refused('USE_SERVER_CONTROLS', 'command', { text: '/minecraft:stop' });
    assert.equal((await good('gamerule', { name: 'keep_inventory', value: true })).confirmed, true); await refused('INVALID_GAMERULE', 'gamerule', { name: 'keep_inventory', value: 4 });
    await refused('WORLD_IN_USE', 'file', { action: 'delete', path: 'world/region' }); await refused('SERVER_RUNNING', 'world-switch', { name: 'second' });
    assert.equal((await good('player', { action: 'allow', name: 'Anna' })).via, 'console');
    await good('backup-now', { label: 'Keep me' });
    const log = readFileSync(path.join(folder, 'logs/latest.log'), 'utf8'); assert.ok(log.indexOf('disabled') < log.indexOf('Saved the game') && log.indexOf('Saved the game') < log.lastIndexOf('now enabled'));
    await refused('SERVER_RUNNING', 'backup-restore', { id: 'ab' });
    if (side.game) {   // the save is never confirmed: no backup, and autosave comes back on
      side.game.mute = true; const had = (await good('backups')).snapshots.length;
      await refused('SAVE_TIMEOUT', 'backup-now', {});
      const from = side.game.heard.length, busy = ask('backup-now', {}); while (!side.game.heard.slice(from).includes('save-off')) await wait(10);
      await data.close(); assert.equal(side.game.heard.at(-1), 'save-on', 'the website closed during a backup'); assert.equal((await busy).error, 'SAVE_TIMEOUT'); side.game.mute = false;
      assert.equal(side.game.heard.at(-1), 'save-on'); assert.equal((await good('backups')).snapshots.length, had);
    }
  });
  test('two big things never overlap', async () => {
    await lock.hold('test', async () => { await refused('ACTION_IN_PROGRESS', 'backup-now', {}); });
    assert.equal(lock.busy, false);
  });
  test('restore brings the world back, exactly', async () => {
    await host.power('stop'); await state('offline'); old();
    const { snapshots } = await good('backups'), mine = snapshots.find(s => s.label === 'Keep me'); assert.match(mine.id, /^[0-9a-f]{8}$/);
    writeFileSync(path.join(folder, 'world/region/r.0.0.mca'), 'broken'); writeFileSync(path.join(folder, 'world/region/extra.mca'), 'extra');
    const diff = await good('backup-diff', { id: mine.id }); assert.deepEqual(diff.modsAdded, []); assert.equal(diff.world.now, 'world');
    await good('backup-restore', { id: mine.id });
    assert.equal(readFileSync(path.join(folder, 'world/region/r.0.0.mca')).length, 1_500_000); assert.equal(existsSync(path.join(folder, 'world/region/extra.mca')), false);
    assert.equal(readdirSync(path.join(folder, 'world/region')).length, 2);
    assert.deepEqual(readdirSync(path.join(home, 'backups')).filter(n => /work|part/.test(n)), []);
    assert.equal((await good('backups')).snapshots.some(s => s.kind === 'before-restore'), true);
    for (let i = 0; i < 4; i++) await good('backup-now', {});
    const left = (await good('backups')).snapshots; assert.equal(left.filter(s => !s.keep).length, 3); assert.equal(left.some(s => s.label === 'Keep me'), true);
  });
  test('world upload: a good one replaces, a bad one changes nothing', async () => {
    const other = mkdtempSync(path.join(tmpdir(), 'up-'));
    try {
      makeWorld(other, 'Their World', 99);
      const parts = [], names = [['Their World/level.dat', readFileSync(path.join(other, 'Their World/level.dat'))], ['Their World/region/r.mca', Buffer.from('theirs')]];
      for await (const c of tar(names.map(([name, b]) => ({ name, size: b.length, open: () => [b] })))) parts.push(c);
      const evil = []; for await (const c of tar([{ name: '../outside.txt', size: 1, open: () => [Buffer.from('x')] }])) evil.push(c);
      const bad = await send({ op: 'world-upload', name: 'w.tar', size: Buffer.concat(evil).length }, Buffer.concat(evil)); assert.equal(JSON.parse(bad.out).error, 'BAD_ARCHIVE'); assert.ok(existsSync(path.join(folder, 'world/level.dat')));
      // Cut off between two files: every file so far is whole, but the block of zeros at the end is missing.
      const cut = Buffer.concat(parts).subarray(0, -1024), short = await send({ op: 'world-upload', name: 'w.tar', size: cut.length }, cut); assert.equal(JSON.parse(short.out).error, 'BAD_ARCHIVE'); assert.ok(existsSync(path.join(folder, 'world/level.dat')));
      const body = Buffer.concat(parts), up = await send({ op: 'world-upload', name: 'w.tar', size: body.length }, body); assert.equal(JSON.parse(up.out).ok, true, String(up.out));
      assert.equal((await good('leaderboard')).facts.worldDays, 99); assert.equal(readFileSync(path.join(folder, 'world/region/r.mca'), 'utf8'), 'theirs');
      const down = await send({ op: 'world-download' }); assert.match(JSON.parse(down.out.subarray(0, down.out.indexOf(10))).name, /^world-.*\.tar$/); assert.equal((down.out.length - down.out.indexOf(10) - 1) % 512, 0);
      // A world folder without level.dat cannot be backed up, so it is moved aside, never removed.
      rmSync(path.join(folder, 'world/level.dat')); writeFileSync(path.join(folder, 'world/region/r.mca'), 'only copy');
      const again = JSON.parse((await send({ op: 'world-upload', name: 'w.tar', size: body.length }, body)).out); assert.equal(again.ok, true, again.error);
      assert.equal(readFileSync(path.join(folder, again.kept, 'region/r.mca'), 'utf8'), 'only copy'); assert.equal(readFileSync(path.join(folder, 'world/region/r.mca'), 'utf8'), 'theirs');
    } finally { rmSync(other, { recursive: true }); }
  });
});

describe('rcon', () => {
  let game, servers, options;
  before(async () => { const folder = mkdtempSync(path.join(tmpdir(), 'mc-')); makeServer(folder); game = new Game(folder); game.state = 'online'; const a = pingServer(game), b = rconServer(game, 'pw'); servers = [a, b]; options = { host: 'rcon', address: `127.0.0.1:${await listen(a)}`, rcon: `127.0.0.1:${await listen(b)}`, password: 'pw' }; });
  after(async () => { for (const s of servers) await close(s); rmSync(game.folder, { recursive: true }); });
  test('without files: the console shows what was said, the rest is refused and hidden', async () => {
    const data = createData({ host: connect(options), lock: createLock(), folder: '/nowhere' });
    const sent = await data.execute({ op: 'command', text: 'list' }); assert.match(sent.reply, /Did list from \(address hidden\)/);
    assert.match((await data.execute({ op: 'console' })).lines.join(), /> list/); assert.equal((await data.execute({ op: 'files', path: '' })).error, 'FILES_UNAVAILABLE');
    assert.ok(data.cannot.includes('server.start') && data.cannot.includes('files.read'));
    const download = data.stream({ op: 'download', path: 'a.txt' });
    assert.equal(await new Promise(done => download.on('close', done)), 1);
    assert.equal(JSON.parse(download.stdout.read()).error, 'FILES_UNAVAILABLE');
    assert.deepEqual((await data.readStatus()).metrics, { tps: 16.7, tick: 60, heap: null, heapMax: null });
  });
  test('with the folder: rules are confirmed by the reply', async () => {
    const data = createData({ host: connect({ ...options, folder: game.folder }), lock: createLock(), folder: path.join(game.folder, 'b') });
    assert.equal((await data.execute({ op: 'gamerule', name: 'random_tick_speed', value: 5 })).confirmed, true); assert.ok(!data.cannot.includes('files.read'));
  });
});

test('links inside a server folder lead nowhere', async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'mc-'));
  try {
    makeServer(folder); symlinkSync('/etc', path.join(folder, 'config/etc'));
    const host = connect({ host: 'local', folder, run: ['true'] });
    await assert.rejects(host.files.read('config/etc/hostname'), { code: 'PATH_DENIED' }); assert.equal((await host.files.entries('config')).some(e => e.name === 'etc'), false);
  } finally { rmSync(folder, { recursive: true }); }
});

test('hours played are counted on worlds from before 1.17 too', () => {
  assert.equal(playerBoard({ 'minecraft:custom': { 'minecraft:play_one_minute': 144000 } }).board.playHours, 2);
  assert.equal(playerBoard({ 'minecraft:custom': { 'minecraft:play_time': 72000, 'minecraft:play_one_minute': 144000 } }).board.playHours, 1);
});

test('the description of the server does not collect backslashes', () => {
  // Minecraft writes the file again at every start, with a backslash before : = # ! and \.
  const stored = 'motd=Hi\\: friends\\! \\u00A7a1\\\\2\\nSecond line\nlevel-seed=a\\\\b\n', shown = 'Hi: friends! \u00a7a1\\2\\nSecond line';
  assert.deepEqual({ ...readProperties(stored) }, { motd: shown, 'level-seed': 'a\\b' });
  const saved = setProperties(stored, { motd: `${shown}!`, 'level-seed': 'a\\b' });
  assert.match(saved, /^motd=Hi: friends! \u00a7a1\\\\2\\nSecond line!$/m); assert.deepEqual({ ...readProperties(saved) }, { motd: `${shown}!`, 'level-seed': 'a\\b' });
});

test('names that mean something else on Windows never leave the folder', async () => {
  const { files } = folderFiles(tmpdir(), { windows: true });
  for (const name of ['a\\..\\..\\x', '..\\x', 'C:', 'server.properties::$DATA', 'logs.', 'logs ', 'SERVER~1.PRO']) {
    await assert.rejects(files.read(name), { code: 'PATH_DENIED' }, name); await assert.rejects(files.put(name, 'x'), { code: 'PATH_DENIED' }, name);
    assert.throws(() => safeName(name, true), { code: 'BAD_ARCHIVE' }, name);
  }
});
