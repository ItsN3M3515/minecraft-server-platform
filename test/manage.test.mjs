// The management pages when the host stops answering, a job is lost, or the page is drawn again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { suggest } from '../site/public/complete.js';
import { validRequest } from '../site/entrance/data-service.mjs';
import { openManage, settle } from './manage-page.mjs';

const BACKUP = 'aaaaaaaa';
const noAnswer = () => null;

const READINGS = {
  settings: { ok: true, running: true, mtime: '1', properties: {} },
  leaderboard: { ok: true, world: 'survival', players: [], facts: {} },
  files: { ok: true, path: '', level: 'survival', entries: [] },
  players: { ok: true, running: true, allowlist: [], ops: [], banned: [], people: [] },
};

for (const [name, reading] of Object.entries(READINGS)) {
  test(`${name}: a reading that could not be renewed is not called LIVE`, async t => {
    const answers = { [`/${name}`]: () => reading };
    const page = openManage(t, { answers });
    await page.open(name);
    assert.match(page.html(), /LIVE/);

    answers[`/${name}`] = noAnswer;
    await page.open(name);
    assert.doesNotMatch(page.html(), /LIVE/);
    assert.match(page.html(), /OLD READING/);

    answers[`/${name}`] = () => reading;
    await page.open(name);
    assert.doesNotMatch(page.html(), /OLD READING/);
  });
}

test('the console says when the host stops answering', async t => {
  const log = { ok: true, running: true, reset: true, cursor: '1-1', lines: ['[12:00:00] hello'] };
  const answers = { '/console': () => log };
  const page = openManage(t, { answers });
  await page.open('console');
  assert.match(page.html(), /SERVER ON · LIVE/);

  answers['/console'] = noAnswer;
  await page.open('console');
  assert.equal(page.find('.panel-heading .text-muted').textContent, 'NO ANSWER · LAST LOG');
});

test('unsaved text survives a redraw', async t => {
  const file = { ok: true, path: 'a.txt', content: 'old text', editable: true, mtime: '1', size: 8 };
  const page = openManage(t, {
    answers: { '/files': () => ({ ok: true, path: '', entries: [] }), '/files/content': () => file },
  });
  await page.open('files');
  await page.click({ open: 'a.txt' });
  await page.type('file-text', 'new text');
  await page.click({ delete: 'a.txt' }, { isArmed: true });
  assert.match(page.html(), /<textarea[^>]*>\nnew text</);
  assert.equal(page.manage.dirty(), true);

  await page.click({ do: 'file-close' }, { isArmed: true });
  assert.equal(page.manage.dirty(), false, 'discarded changes are gone');
});

test('a job the website no longer knows is not shown as running', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const snapshots = [{ id: BACKUP, time: '2026-12-20T00:00:00Z' }];
  const job = { op: 'backup-restore', target: BACKUP, status: 'running', startedAt: new Date().toISOString() };
  const page = openManage(t, {
    answers: {
      '/backups': () => ({ ok: true, running: false, snapshots, history: [], damage: [] }),
      'POST /backups': () => ({ ok: true, job }),
      '/jobs': () => ({ job: null }),
    },
  });
  await page.open('backups');
  await page.click({ restore: BACKUP }, { isArmed: true });
  await page.click({ do: 'restore-go' }, { isArmed: true });
  assert.match(page.html(), /Loading backup aaaaaaaa…/);

  t.mock.timers.tick(3000);
  await settle();
  assert.doesNotMatch(page.html(), /Loading backup/);
  assert.match(page.html(), /Result unknown/);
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
