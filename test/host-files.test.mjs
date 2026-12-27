// The files page on every kind of host: reading, saving, secrets, names, uploads and downloads.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { connect } from '../server/config.mjs';
import { safeName } from '../server/data/archive-rules.mjs';
import { folderFiles } from '../server/hosts/folder.mjs';
import { describeEveryHost } from './any-host.mjs';
import { makeServer } from './fake-world.mjs';

describeEveryHost(openServer => {
  let server, good, refused;
  before(async () => {
    server = await openServer();
    ({ good, refused } = server);
  });
  after(() => server.close());

  test('a folder is listed with its folders first', async () => {
    const root = await good('files', { path: '' });
    assert.equal(root.level, 'world');
    assert.ok(root.entries[0].folder);
    await refused('NOT_A_FILE', 'read', { path: 'nothing.txt' });
  });

  test('a way out of the server folder is refused', async () => {
    assert.equal((await server.ask('read', { path: '../../etc/passwd' })).ok, false);
  });

  test('settings are saved without showing or losing the password', async () => {
    const seen = await good('read', { path: 'server.properties' });
    assert.doesNotMatch(seen.content, /very-secret/);
    assert.equal(seen.downloadable, false);
    assert.match(seen.mtime, /^\d{1,20}$/);

    const content = seen.content.replace('Hello', 'Hi there');
    await good('write', { path: 'server.properties', content, mtime: seen.mtime });
    const saved = readFileSync(server.file('server.properties'), 'utf8');
    assert.match(saved, /motd=Hi there/);
    assert.match(saved, /rcon\.password=very-secret/);
    await refused('FILE_CHANGED', 'write', { path: 'server.properties', content: 'x', mtime: seen.mtime });
  });

  test('the copy that saving keeps hides the password too', async () => {
    const { entries } = await good('files', { path: '.panel-backups' });
    const copy = await good('read', { path: `.panel-backups/${entries[0].name}` });
    assert.doesNotMatch(copy.content, /very-secret/);
    assert.equal(copy.downloadable, false);
  });

  test('damaged JSON is not saved', async () => {
    const { mtime } = await good('read', { path: 'config/example.json' });
    await refused('INVALID_JSON', 'write', { path: 'config/example.json', content: '{', mtime });
  });

  test('a password written another way stays hidden too', async () => {
    const name = 'config/copy of server.properties';
    const text = 'motd=A\n rcon.password = first-secret\nmanagement-server-secret: second-secret\n';
    writeFileSync(server.file(name), text);

    const seen = await good('read', { path: name });
    assert.doesNotMatch(seen.content, /secret$/m);
    await good('write', { path: name, content: seen.content.replace('motd=A', 'motd=B'), mtime: seen.mtime });
    assert.equal(readFileSync(server.file(name), 'utf8'), text.replace('motd=A', 'motd=B'));
  });

  test('text in another encoding is shown, never saved back damaged', async () => {
    const name = 'config/old.properties';
    const content = Buffer.from('say=\u00a1Se\u00f1or!\n', 'latin1');
    writeFileSync(server.file(name), content);

    const seen = await good('read', { path: name });
    assert.match(seen.content, /^say=/);
    assert.equal(seen.editable, false);
    await refused('EDIT_DENIED', 'write', { path: name, content: seen.content, mtime: seen.mtime });
    assert.ok(readFileSync(server.file(name)).equals(content));
  });

  test('settings in another encoding are not saved back damaged', async () => {
    const settings = server.file('server.properties');
    const original = readFileSync(settings);
    const otherEncoding = Buffer.concat([original, Buffer.from('resource-pack-prompt=S\u00ed\n', 'latin1')]);
    writeFileSync(settings, otherEncoding);

    const { mtime } = await good('settings');
    await refused('EDIT_DENIED', 'settings-save', { values: { 'max-players': '30' }, mtime });
    assert.ok(readFileSync(settings).equals(otherEncoding));
    writeFileSync(settings, original);
  });

  test('a new name uncovers nothing', async () => {
    await refused('PATH_DENIED', 'file', { action: 'rename', path: 'server.properties', name: 'a.txt' });
    await refused('PATH_DENIED', 'file', { action: 'rename', path: 'logs', name: 'old' });
  });

  test('a deleted report stays hidden in the kept copy', async () => {
    await good('file', { action: 'mkdir', path: '', name: 'crash-reports' });
    writeFileSync(server.file('crash-reports/a.txt'), 'from 203.0.113.9');

    const { kept } = await good('file', { action: 'delete', path: 'crash-reports' });
    const seen = await good('read', { path: `${kept}/a.txt` });
    assert.doesNotMatch(seen.content, /203\.0/);
    assert.equal(seen.downloadable, false);
    await refused('PATH_DENIED', 'file', { action: 'rename', path: kept, name: 'x' });
  });

  test('folders are made and renamed, and a taken name is refused', async () => {
    await good('file', { action: 'mkdir', path: 'config', name: 'new one' });
    await refused('NAME_TAKEN', 'file', { action: 'mkdir', path: 'config', name: 'new one' });
    const renamed = await good('file', { action: 'rename', path: 'config/new one', name: 'second' });
    assert.equal(renamed.path, 'config/second');
  });

  test('deleting keeps a copy, and the world is never deleted', async () => {
    const { kept } = await good('file', { action: 'delete', path: 'config/example.json' });
    assert.equal(readFileSync(server.file(kept), 'utf8'), '{"a":1}');
    assert.equal(existsSync(server.file('config/example.json')), false);
    for (const name of ['world', 'WORLD']) await refused('PATH_DENIED', 'file', { action: 'delete', path: name });
  });

  test('a large file comes back exactly as it was uploaded', async () => {
    const content = Buffer.alloc(1_200_000, 'abc');
    const upload = { op: 'upload', path: 'config', name: 'big.bin', size: content.length };
    assert.equal((await server.transfer(upload, content)).answer.path, 'config/big.bin');

    const download = await server.transfer({ op: 'download', path: 'config/big.bin' });
    assert.equal(download.answer.size, content.length);
    assert.ok(download.file.equals(content));
    assert.equal(download.code, 0);
  });

  test('an upload that stops early leaves no file', async () => {
    const upload = { op: 'upload', path: 'config', name: 'short.bin', size: 100 };
    assert.equal((await server.transfer(upload, 'only this')).answer.error, 'UPLOAD_INCOMPLETE');
    assert.equal(existsSync(server.file('config/short.bin')), false);
  });

  test('a file with secrets is not downloaded', async () => {
    const { answer } = await server.transfer({ op: 'download', path: 'server.properties' });
    assert.equal(answer.error, 'DOWNLOAD_DENIED');
  });
});

test('links inside a server folder lead nowhere', async t => {
  const folder = mkdtempSync(path.join(tmpdir(), 'mc-'));
  t.after(() => rmSync(folder, { recursive: true }));
  makeServer(folder);
  symlinkSync('/etc', path.join(folder, 'config/etc'));

  const { files } = connect({ host: 'local', folder, run: ['true'] });
  await assert.rejects(files.read('config/etc/hostname'), { code: 'PATH_DENIED' });
  assert.equal((await files.entries('config')).some(entry => entry.name === 'etc'), false);
});

test('names that mean something else on Windows never leave the folder', async () => {
  const { files } = folderFiles(tmpdir(), { windows: true });
  const names = ['a\\..\\..\\x', '..\\x', 'C:', 'server.properties::$DATA', 'logs.', 'logs ', 'SERVER~1.PRO'];
  for (const name of names) {
    await assert.rejects(files.read(name), { code: 'PATH_DENIED' }, name);
    await assert.rejects(files.put(name, 'x'), { code: 'PATH_DENIED' }, name);
    assert.throws(() => safeName(name, true), { code: 'BAD_ARCHIVE' }, name);
  }
});
