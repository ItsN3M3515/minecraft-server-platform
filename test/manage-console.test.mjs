// The console page: reading the log, sending commands, and the guesses while typing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../site/public/manage.js';
import { openManage, settle } from './manage-page.mjs';

const log = (lines, more = {}) => () => ({ ok: true, running: true, cursor: '5-1', lines, ...more });

function rememberCommands(t, commands) {
  const kept = { 'panel:console-history': JSON.stringify(commands) };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const value = { getItem: key => kept[key] ?? null, setItem: (key, text) => { kept[key] = text; } };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value });
  // Node 24 has no localStorage of its own to put back.
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  return () => JSON.parse(kept['panel:console-history']);
}

test('log lines are escaped and marked by kind', async t => {
  const lines = [
    '[12:00:01] [Server thread/WARN]: slow <b>',
    '[12:00:02] [Server thread/ERROR]: broken',
    '[12:00:03] [Server thread/INFO]: Alex joined the game',
    '[12:00:04] [Server thread/INFO]: <Alex> hello',
    'no time',
  ];
  const page = openManage(t, { answers: { '/console': log(lines) } });
  await page.open('console');
  assert.ok(page.html().includes('<div class="warn"><span>[12:00:01]</span><code>[Server thread/WARN]: slow &lt;b&gt;</code></div>'));
  assert.ok(page.html().includes('<div class="error"><span>[12:00:02]</span>'));
  assert.ok(page.html().includes('<div class="join"><span>[12:00:03]</span>'));
  assert.ok(page.html().includes('<div class="chat"><span>[12:00:04]</span>'));
  assert.ok(page.html().includes('<div class=""><span></span><code>no time</code></div>'));
});

test('the next reading asks only for newer lines and adds them', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const answers = { '/console': log(['[12:00:00] one']) };
  const page = openManage(t, { answers });
  await page.open('console');
  answers['/console'] = log(['[12:00:09] two'], { cursor: '6-1' });
  t.mock.timers.tick(2499);
  assert.equal(page.requests.filter(request => request.path.startsWith('/console')).length, 1);
  t.mock.timers.tick(1);
  await settle();
  assert.equal(page.requests.at(-1).path, '/console?since=5-1');
  assert.match(page.find('#console-log').added, /two/);
});

test('a command is sent, said and remembered', async t => {
  const remembered = rememberCommands(t, ['list', 'say hi']);
  const page = openManage(t, { answers: { '/console': log([]), 'POST /console': () => ({ ok: true }) } });
  await page.open('console');
  await page.submit('console-form', { 'console-command': '/say hi' });
  assert.deepEqual(page.sent(), [{ path: '/console', body: { text: '/say hi' } }]);
  assert.match(page.find('#console-note').innerHTML, /Sent \/say hi/);
  assert.equal(page.find('#console-command').value, '');
  assert.deepEqual(remembered(), ['list', 'say hi']);
});

test('a refused command stays in the box and is not remembered', async t => {
  const remembered = rememberCommands(t, []);
  const answers = { '/console': log([]), 'POST /console': () => ({ ok: false, error: 'SERVER_STOPPED' }) };
  const page = openManage(t, { answers });
  await page.open('console');
  await page.submit('console-form', { 'console-command': 'list' });
  assert.match(page.find('#console-note').innerHTML, /note-warn.*The server is off\./);
  assert.equal(page.find('#console-command').value, 'list');
  assert.deepEqual(remembered(), []);
});

test('a blank command sends nothing', async t => {
  const page = openManage(t, { answers: { '/console': log([]) } });
  await page.open('console');
  await page.submit('console-form', { 'console-command': '   ' });
  assert.deepEqual(page.sent(), []);
});

test('Tab takes the grey guess from an earlier command', async t => {
  rememberCommands(t, ['say good night']);
  const page = openManage(t, { answers: { '/console': log([]) } });
  await page.open('console');
  const box = await page.type('console-command', 'say go');
  assert.equal(page.find('#console-ghost').innerHTML, '<span class="typed">say go</span><span class="fill">od night</span><span class="next"></span>');
  await page.press('console-command', 'Tab');
  assert.equal(box.value, 'say good night');
});

test('Shift+Tab steps back through the choices', async t => {
  rememberCommands(t, []);
  const page = openManage(t, { answers: { '/console': log([]) } });
  await page.open('console');
  const box = await page.type('console-command', 'gamemode ');
  await page.press('console-command', 'Tab', { shiftKey: true });
  assert.equal(box.value, 'gamemode survival');
  await page.press('console-command', 'Tab', { shiftKey: true });
  assert.equal(box.value, 'gamemode spectator');
  assert.match(page.find('#console-hint').innerHTML, /<span class="on">spectator<\/span>/);
  await page.press('console-command', 'Escape');
  assert.equal(page.find('#console-hint').innerHTML, '');
});

test('Tab reads the game rules the first time they are needed', async t => {
  rememberCommands(t, []);
  const page = openManage(t, { answers: { '/console': log([]), '/gamerules': () => SAMPLE.gamerules } });
  await page.open('console');
  const box = page.find('#console-command');
  Object.assign(box, { id: 'console-command', value: 'gamerule keep' });
  await page.press('console-command', 'Tab', { shiftKey: true });
  assert.equal(box.value, 'gamerule keep_inventory ');
  assert.equal(page.requests.filter(request => request.path === '/gamerules').length, 1);
});

test('a command sent while the log is being read never leaves two readings going', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const answers = { '/console': log(['[12:00:00] one']), 'POST /console': () => ({ ok: true }) };
  const page = openManage(t, { answers });
  await page.open('console');
  let answerSlowly;
  answers['/console'] = () => ({ status: 200, body: new Promise(resolve => { answerSlowly = resolve; }) });
  t.mock.timers.tick(2500);
  await settle();
  await page.submit('console-form', { 'console-command': 'list' });
  answerSlowly({ ok: true, running: true, cursor: '6-1', lines: ['[12:00:01] two'] });
  await settle();

  answers['/console'] = log(['[12:00:01] two', '[12:00:02] three'], { cursor: '7-1' });
  t.mock.timers.tick(400);
  await settle();
  assert.equal(page.find('#console-log').added.match(/two/g).length, 1, 'the reading after the command brings the line, once');
  assert.match(page.find('#console-log').added, /three/);

  const readings = () => page.requests.filter(request => request.method === 'GET' && request.path.startsWith('/console')).length;
  const before = readings();
  t.mock.timers.tick(2500);
  await settle();
  assert.equal(readings(), before + 1);
  assert.equal(page.requests.at(-1).path, '/console?since=7-1');
});

test('a command answered after leaving the page starts no reading', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let answerSlowly;
  const answers = {
    '/console': log([]),
    'POST /console': () => ({ status: 200, body: new Promise(resolve => { answerSlowly = resolve; }) }),
  };
  const page = openManage(t, { answers });
  await page.open('console');
  await page.submit('console-form', { 'console-command': 'list' });
  page.manage.leave();
  const before = page.requests.length;
  answerSlowly({ ok: true });
  await settle();
  t.mock.timers.tick(60000);
  await settle();
  assert.equal(page.requests.length, before);
});
