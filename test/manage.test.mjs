// The management pages driven without a browser: a page element that only keeps its HTML.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createManage } from '../site/public/manage.js';
import { suggest } from '../site/public/complete.js';
import { validRequest } from '../site/entrance/data-service.mjs';

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve)); };
function page(t, answers) {
  const saved = { document: globalThis.document, fetch: globalThis.fetch };
  globalThis.document = { activeElement: null, hidden: false };
  globalThis.fetch = async (url, options = {}) => {
    const path = url.replace(/^.*\/api\/servers\/survival/, '');
    const value = (answers[`${options.method || 'GET'} ${path}`] || answers[path.split('?')[0]])?.();
    if (!value) throw new Error('no answer');
    return { status: 200, json: async () => value };
  };
  const on = {}, tag = { textContent: '' }, editor = { id: 'file-text', value: '', dataset: {} };
  const el = { isConnected: true, innerHTML: '', addEventListener: (type, fn) => { on[type] = fn; }, removeEventListener() {},
    querySelector: selector => selector === '#file-text' ? (el.innerHTML.includes('id="file-text"') ? editor : null) : selector === '.panel-heading .text-muted' ? tag : null };
  const manage = createManage({ token: () => 'x', example: false, online: () => 0, link: name => '#' + name });
  t.after(() => { manage.leave(); Object.assign(globalThis, saved); });
  return { el, tag, manage, open: name => { manage.mount(name, el); return settle(); },
    type: text => { editor.value = text; on.input({ target: editor }); },
    click: dataset => { on.click({ target: { closest: () => ({ disabled: false, dataset, classList: { contains: () => true, add() {} } }) } }); return settle(); } };
}
const down = () => null;

test('a reading that could not be renewed is not called LIVE', async t => {
  const answers = { '/settings': () => ({ ok: true, running: true, mtime: '1', properties: {} }), '/leaderboard': () => ({ ok: true, world: 'survival', players: [], facts: {} }),
    '/files': () => ({ ok: true, path: '', level: 'survival', entries: [] }), '/players': () => ({ ok: true, running: true, allowlist: [], ops: [], banned: [], people: [] }) };
  const p = page(t, answers);
  for (const name of ['settings', 'leaderboard', 'files', 'players']) {
    const works = answers['/' + name];
    await p.open(name);
    assert.ok(/LIVE/.test(p.el.innerHTML), name);
    answers['/' + name] = down;
    await p.open(name);
    assert.ok(!/LIVE/.test(p.el.innerHTML), name);
    assert.ok(/OLD READING/.test(p.el.innerHTML), name);
    answers['/' + name] = works;
    await p.open(name);
    assert.ok(!/OLD READING/.test(p.el.innerHTML), name);
  }
});

test('the console says when the host stops answering', async t => {
  const answers = { '/console': () => ({ ok: true, running: true, reset: true, cursor: '1-1', lines: ['[12:00:00] hello'] }) };
  const p = page(t, answers);
  await p.open('console');
  assert.ok(/SERVER ON · LIVE/.test(p.el.innerHTML));
  answers['/console'] = down;
  await p.open('console');
  assert.equal(p.tag.textContent, 'NO ANSWER · LAST LOG');
});

test('unsaved text survives a redraw', async t => {
  const p = page(t, { '/files': () => ({ ok: true, path: '', entries: [] }), '/files/content': () => ({ ok: true, path: 'a.txt', content: 'old text', editable: true, mtime: '1', size: 8 }) });
  await p.open('files');
  await p.click({ open: 'a.txt' });
  p.type('new text');
  await p.click({ delete: 'a.txt' });
  assert.ok(/<textarea[^>]*>\nnew text</.test(p.el.innerHTML));
  assert.equal(p.manage.dirty(), true);
  await p.click({ do: 'file-close' });
  assert.equal(p.manage.dirty(), false, 'discarded changes are gone');
});

test('a job the website no longer knows is not shown as running', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = page(t, { '/backups': () => ({ ok: true, running: false, snapshots: [{ id: 'aaaaaaaa', time: '2026-12-20T00:00:00Z' }], history: [], damage: [] }),
    'POST /backups': () => ({ ok: true, job: { op: 'backup-restore', target: 'aaaaaaaa', status: 'running', startedAt: new Date().toISOString() } }), '/jobs': () => ({ job: null }) });
  await p.open('backups');
  p.click({ restore: 'aaaaaaaa' });
  await p.click({ do: 'restore-go' });
  assert.ok(/Loading backup aaaaaaaa…/.test(p.el.innerHTML));
  t.mock.timers.tick(3000); await settle();
  assert.ok(!/Loading backup/.test(p.el.innerHTML));
  assert.ok(/Result unknown/.test(p.el.innerHTML));
});

test("a friend's refused power action is said, then cleared", async t => {
  const saved = { document: globalThis.document, location: globalThis.location, fetch: globalThis.fetch };
  globalThis.document = { documentElement: { dataset: { site: 'friends' } }, activeElement: null, hidden: false };
  globalThis.location = { search: '', hash: '' };
  t.after(() => Object.assign(globalThis, saved));
  const { createFriends } = await import('../site/public/friends.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const now = Date.now();
  globalThis.fetch = async url => url.includes('/api/state')
    ? { ok: true, status: 200, json: async () => ({ ok: true, now, me: { name: 'SampleFriend', csrf: 'x', permissions: ['server.start'] }, server: { state: 'stopped', heard: now }, action: null }) }
    : { ok: false, status: 409, json: async () => ({ ok: false, error: 'BUSY', message: 'Another action is running.' }) };
  let changes = 0;
  const friends = createFriends({ example: false, onChange: () => { changes++; } });
  await friends.refresh();
  await friends.controls.request('start', { id: 'stopped', online: null });
  assert.ok(friends.controls.failure(), 'the refusal has a text to show');
  assert.equal(friends.controls.mode(), 'ready');
  const before = changes;
  t.mock.timers.tick(15000);
  assert.equal(friends.controls.failure(), null);
  assert.equal(changes, before + 1, 'the page redraws when the text ends');
  assert.match(readFileSync(new URL('../site/public/app/launchbar.js', import.meta.url), 'utf8'), /if \(friends && controls\.failure\(\)\) return \['warn', controls\.failure\(\)\]/);
});

test('a word that every JavaScript object has is not a command', () => {
  assert.equal(suggest('constructor ', {}).hint, '');
  assert.equal(suggest('tp ', {}).hint, '<player> <target>');
});

test('a request with a list where text belongs is refused', () => {
  assert.equal(validRequest({ op: 'console', since: '123-456' }), true);
  assert.equal(validRequest({ op: 'console', since: ['123-456'] }), false);
  assert.equal(validRequest({ op: 'player', action: 'ban', name: ['Anna'] }), false);
});
