// The files page: folders, editing, changes and uploads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openManage, settle } from './manage-page.mjs';

const ENTRIES = [
  { name: 'world', folder: true, modified: '2026-12-01T12:00:00Z' },
  { name: '.panel-backups', folder: true, modified: '2026-12-01T12:00:00Z' },
  { name: 'server.properties', size: 1500, modified: '2026-12-01T12:00:00Z' },
  { name: 'note & more.txt', size: 5, modified: 'bad' },
];
const FOLDER = { ok: true, path: '', level: 'world', entries: ENTRIES };
const FILE = { ok: true, path: 'config/a.json', content: 'old', editable: true, mtime: '7', size: 3 };
const answers = () => ({
  '/files': () => FOLDER,
  '/files/content': () => FILE,
  '/settings': () => ({ ok: true, running: false }),
});
const refused = error => () => ({ ok: false, error });

test('protected items have no buttons and secrets no download', async t => {
  const page = openManage(t, { answers: answers() });
  await page.open('files');
  assert.match(page.html(), /1\.5 KiB/);
  assert.doesNotMatch(page.html(), /data-delete="world"|data-rename="\.panel-backups"/);
  assert.match(page.html(), /data-delete="server\.properties"/);
  assert.doesNotMatch(page.html(), /Download server\.properties/);
  assert.match(page.html(), /files\/download\?path=note%20%26%20more\.txt" download="note &amp; more\.txt"/);
});

test('a folder that cannot be read keeps the last one on the page', async t => {
  const page = openManage(t, { answers: { ...answers(), 'GET /files?path=config': refused('NOT_FOUND') } });
  await page.open('files');
  await page.click({ dir: 'config' });
  assert.equal(page.requests.at(-1).path, '/files?path=config');
  assert.match(page.html(), /note-warn.*Not found\./);
  assert.match(page.html(), /server\.properties/);
});

test('saving sends the version that was read and names the copy', async t => {
  const page = openManage(t, {
    answers: { ...answers(), 'POST /files/content': () => ({ ok: true, backup: 'copy-1' }) },
  });
  await page.open('files');
  await page.click({ open: 'config/a.json' });
  await page.type('file-text', 'new');
  await page.click({ do: 'file-save' });
  assert.deepEqual(page.sent(), [{ path: '/files/content', body: { path: 'config/a.json', content: 'new', mtime: '7' } }]);
  assert.match(page.html(), /Saved\. Previous version: copy-1\./);
  assert.equal(page.manage.dirty(), false);
});

test('a refused save keeps the typed text', async t => {
  const page = openManage(t, { answers: { ...answers(), 'POST /files/content': refused('FILE_CHANGED') } });
  await page.open('files');
  await page.click({ open: 'config/a.json' });
  await page.type('file-text', 'new');
  await page.click({ do: 'file-save' });
  assert.match(page.html(), /Changed on the server meanwhile\. Nothing was saved\. Reload it\./);
  assert.match(page.html(), />\nnew<\/textarea>/);
  assert.equal(page.manage.dirty(), true);
});

// Opens the file, types and saves; the host answers when the test says so.
async function saveSlowly(t) {
  let answer;
  const result = new Promise(resolve => { answer = resolve; });
  const page = openManage(t, { answers: { ...answers(), 'POST /files/content': () => ({ status: 200, body: result }) } });
  await page.open('files');
  await page.click({ open: 'config/a.json' });
  await page.type('file-text', 'new');
  await page.click({ do: 'file-save' });
  return { page, async answer(value) { answer(value); await settle(); } };
}

test('a file closed while it is saved stays closed, and the result still names it', async t => {
  const { page, answer } = await saveSlowly(t);
  await page.click({ do: 'file-close' }, { isArmed: true });
  await answer({ ok: true, backup: 'copy-1' });
  assert.equal(page.find('#file-text'), null);
  assert.match(page.html(), /config\/a\.json: Saved\. Previous version: copy-1\./);
});

test('leaving the page while a file is saved breaks nothing', async t => {
  const { page, answer } = await saveSlowly(t);
  page.manage.leave();
  await answer({ ok: false, error: 'FILE_CHANGED' });
  await page.open('files');
  assert.match(page.html(), />\nnew<\/textarea>/);
  assert.equal(page.manage.dirty(), true);
});

test('text typed while a file is saved is kept', async t => {
  const { page, answer } = await saveSlowly(t);
  await page.type('file-text', 'new and more');
  await answer({ ok: true, backup: 'copy-1' });
  assert.match(page.html(), />\nnew and more<\/textarea>/);
  assert.equal(page.manage.dirty(), true);
});

test('deleting needs a second click and says where the copy is', async t => {
  const page = openManage(t, {
    answers: { ...answers(), 'POST /files/action': () => ({ ok: true, kept: '.panel-backups/x' }) },
  });
  await page.open('files');
  await page.click({ delete: 'server.properties' });
  assert.deepEqual(page.sent(), []);
  await page.click({ delete: 'server.properties' });
  assert.deepEqual(page.sent(), [{ path: '/files/action', body: { action: 'delete', path: 'server.properties' } }]);
  assert.match(page.html(), /Deleted server\.properties\. A copy is in \.panel-backups\/x\./);
});

test('renaming to the same name sends nothing', async t => {
  const page = openManage(t, { answers: { ...answers(), 'POST /files/action': () => ({ ok: true, path: 'b.txt' }) } });
  await page.open('files');
  await page.click({ rename: 'server.properties' });
  await page.submit('rename-form', { 'rename-input': 'server.properties' }, { path: 'server.properties' });
  assert.deepEqual(page.sent(), []);
  await page.click({ rename: 'server.properties' });
  await page.submit('rename-form', { 'rename-input': 'b.txt' }, { path: 'server.properties' });
  assert.deepEqual(page.sent(), [{ path: '/files/action', body: { action: 'rename', path: 'server.properties', name: 'b.txt' } }]);
  assert.match(page.html(), /Renamed to b\.txt\./);
});

test('a new folder is made in the open folder', async t => {
  const page = openManage(t, { answers: { ...answers(), 'POST /files/action': () => ({ ok: true }) } });
  await page.open('files');
  await page.click({ dir: 'config' });
  await page.click({ do: 'mkdir-open' });
  await page.submit('mkdir-form', { 'mkdir-input': ' maps ' });
  assert.deepEqual(page.sent()[0].body, { action: 'mkdir', path: 'config', name: 'maps' });
  assert.match(page.html(), /Created folder maps\./);
});

test('an upload shows its progress and its result', async t => {
  const page = openManage(t, { answers: answers() });
  await page.open('files');
  await page.choose('upload-input', { name: 'new file.txt', size: 200 });
  const [upload] = page.uploads;
  assert.equal(upload.address, '/api/servers/survival/files/upload?path=&name=new%20file.txt');
  assert.deepEqual(upload.headers, { 'Content-Type': 'application/octet-stream', 'X-Panel-CSRF': 'owner-token' });
  assert.equal(page.manage.dirty(), true);
  await upload.progress(100);
  assert.match(page.html(), /50% of 200 B/);
  await upload.answer({ ok: true, kept: 'old-copy' });
  assert.match(page.html(), /Uploaded new file\.txt\. The old one is in old-copy\./);
  assert.equal(page.manage.dirty(), false);
});

test('a broken upload says why', async t => {
  const results = [
    [upload => upload.fail(), /Could not reach the host/],
    [upload => upload.answer('<html>', 413), /That file is too large to upload here\./],
    [upload => upload.answer('<html>', 502), /Could not reach the host/],
    [upload => upload.answer({ ok: false, error: 'DISK_FULL' }), /Not enough free space on the host for this upload\./],
  ];
  for (const [finish, sentence] of results) {
    const page = openManage(t, { answers: answers() });
    await page.open('files');
    await page.choose('upload-input', { name: 'new.txt', size: 200 });
    await finish(page.uploads[0]);
    assert.match(page.html(), sentence);
  }
});

test('replacing a file asks first', async t => {
  const page = openManage(t, { answers: answers() });
  await page.open('files');
  await page.choose('upload-input', { name: 'server.properties', size: 1 });
  assert.match(page.html(), /server\.properties already exists here\. Replace it\?/);
  assert.equal(page.uploads.length, 0);
  await page.click({ do: 'confirm-go' });
  assert.equal(page.uploads.length, 1);
});

test('a world is replaced only from an archive, after asking, with the server off', async t => {
  const given = answers();
  const page = openManage(t, { answers: given });
  await page.open('files');
  await page.choose('world-input', { name: 'world.rar', size: 1 });
  assert.match(page.html(), /Worlds upload as \.zip, \.tar, \.tar\.gz or \.tgz\./);
  await page.choose('world-input', { name: 'World.ZIP', size: 2048 });
  assert.match(page.html(), /Replace the world with World\.ZIP \(2\.0 KiB\)\?/);
  given['/settings'] = () => ({ ok: true, running: true });
  await page.click({ do: 'confirm-go' });
  assert.match(page.html(), /Stop the server first\./);
  assert.equal(page.uploads.length, 0);
  given['/settings'] = () => ({ ok: true, running: false });
  await page.choose('world-input', { name: 'World.ZIP', size: 2048 });
  await page.click({ do: 'confirm-go' });
  assert.deepEqual(page.notes.tasks, [true]);
  await page.uploads[0].answer({ ok: true, kept: 'old-world' });
  assert.deepEqual(page.notes.tasks, [true, false]);
  assert.match(page.html(), /World replaced from World\.ZIP\. Previous world: old-world\./);
});

test('the site refuses a file over its limit before sending it, and asks who you are', async t => {
  let fresh = false;
  const source = {
    copy: async () => null,
    can: () => true,
    has: () => true,
    access: () => '',
    confirm: async () => true,
    fresh: async () => fresh,
  };
  const page = openManage(t, { answers: answers(), source });
  await page.open('files');
  await page.choose('upload-input', { name: 'big.zip', size: 4 * 2 ** 30 + 1 });
  assert.match(page.html(), /File too large\./);
  await page.choose('upload-input', { name: 'small.zip', size: 95000000 });
  assert.match(page.html(), /confirm it&#39;s you first/);
  assert.equal(page.uploads.length, 0);
  fresh = true;
  await page.choose('upload-input', { name: 'small.zip', size: 95000000 });
  await page.uploads[0].answer({ ok: false, error: 'CONFIRM_REQUIRED' });
  assert.equal(page.uploads.length, 2, 'sent once more after confirming');
  await page.uploads[1].answer({ ok: false, error: 'CONFIRM_REQUIRED' });
  assert.equal(page.uploads.length, 2);
});

test('two quick clicks on "Replace world" send the world once', async t => {
  const page = openManage(t, { answers: answers() });
  await page.open('files');
  await page.choose('world-input', { name: 'World.ZIP', size: 2048 });
  await Promise.all([page.click({ do: 'confirm-go' }), page.click({ do: 'confirm-go' })]);
  assert.equal(page.uploads.length, 1);
  assert.deepEqual(page.notes.tasks, [true]);
});

test('nothing else is sent while the site asks who you are for an upload', async t => {
  let answerFresh;
  const isFresh = new Promise(resolve => { answerFresh = resolve; });
  const source = {
    copy: async () => null,
    can: () => true,
    has: () => true,
    access: () => '',
    confirm: async () => true,
    fresh: () => isFresh,
  };
  const page = openManage(t, { answers: answers(), source });
  await page.open('files');
  await page.choose('upload-input', { name: 'one.txt', size: 5 });
  await page.choose('upload-input', { name: 'two.txt', size: 5 });
  assert.equal(page.manage.dirty(), true);
  answerFresh(true);
  await settle();
  assert.deepEqual(page.uploads.map(upload => upload.file.name), ['one.txt']);
});
