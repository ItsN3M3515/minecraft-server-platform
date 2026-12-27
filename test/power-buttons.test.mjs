// The start, stop and restart buttons as the page sees them: site/public/controls.js with a pretend server.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createControls } from '../site/public/controls.js';

const TOKEN = 'a'.repeat(64);
const OPERATION_ID = '00000000-0000-4000-8000-000000000001';
const RUNNING = { id: 'running' }, STOPPED = { id: 'stopped' };
const operation = (status, action = 'stop', id = OPERATION_ID) => ({ id, action, status });
const lost = () => { throw new TypeError('network lost'); };

// Answers are given in order; a function runs instead, and may throw like a lost connection.
function panelWith(t, ...answers) {
  const requests = [], messages = [];
  let settled = 0;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(crypto, 'randomUUID', () => OPERATION_ID);
  t.mock.method(globalThis, 'fetch', async (address, options) => {
    requests.push({ address, method: options.method ?? 'GET', headers: options.headers, body: options.body && JSON.parse(options.body) });
    const answer = answers.shift();
    const value = typeof answer === 'function' ? answer() : answer;
    return Response.json(value, { status: value?.error ? 409 : 200 });
  });
  const controls = createControls({
    onChange: () => messages.push(controls.message()),
    onSettled: async () => { settled++; },
  });
  return { controls, requests, messages, timesSettled: () => settled };
}
async function finish(t, work) {
  let done = false;
  work.finally(() => { done = true; });
  while (!done) { t.mock.timers.tick(1200); await new Promise(setImmediate); }
  return work;
}
const ownerSession = { controls: true, csrf: TOKEN };

test('allows nothing before the server says who is asking', t => {
  const { controls } = panelWith(t);
  assert.equal(controls.mode(), 'readonly');
  assert.equal(controls.can('stop', RUNNING), false);
  assert.equal(controls.token(), '');
  assert.equal(controls.showFeedback(), false);
});

test('gives the owner only the buttons that fit the server state', async t => {
  const { controls, messages } = panelWith(t, ownerSession);
  await controls.initialize();
  assert.equal(controls.mode(), 'ready');
  assert.equal(controls.owner(), true);
  assert.equal(controls.can('start', STOPPED), true);
  assert.equal(controls.can('start', RUNNING), false);
  assert.equal(controls.can('stop', STOPPED), false);
  assert.equal(controls.can('restart', { id: 'generating' }), true);
  assert.equal(controls.can('stop', { id: 'unavailable' }), false);
  assert.deepEqual(messages, ['Owner controls connected.']);
});

test('refuses a session with a malformed token', async t => {
  const { controls } = panelWith(t, { controls: true, csrf: 'short' });
  await controls.initialize();
  assert.equal(controls.mode(), 'readonly');
  assert.equal(controls.owner(), false);
  assert.equal(controls.message(), 'Status only. Controls not connected.');
});

test('locks the buttons but keeps the data token while a command needs review', async t => {
  const { controls } = panelWith(t, { controls: false, csrf: TOKEN, reason: 'REVIEW_REQUIRED' });
  await controls.initialize();
  assert.equal(controls.mode(), 'locked');
  assert.equal(controls.can('stop', RUNNING), false);
  assert.equal(controls.token(), TOKEN);
  assert.equal(controls.showFeedback(), true);
  assert.equal(controls.message(), 'A previous command needs review. Server controls are locked.');
});

test('locks the buttons when the session cannot be read', async t => {
  const { controls } = panelWith(t, lost);
  await controls.initialize();
  assert.equal(controls.can('stop', RUNNING), false);
  assert.equal(controls.showFeedback(), true);
  assert.equal(controls.message(), 'Owner access could not be verified. Server controls are locked.');
});

test('sends a command once and follows it to the end', async t => {
  const { controls, requests, messages, timesSettled } = panelWith(t, ownerSession, operation('pending'), operation('pending'), operation('completed'));
  await controls.initialize();
  await finish(t, controls.request('stop', RUNNING));
  assert.deepEqual(requests.map(request => `${request.method} ${request.address}`), [
    'GET /api/session',
    'POST /api/servers/survival/actions',
    `GET /api/servers/survival/actions/${OPERATION_ID}`,
    `GET /api/servers/survival/actions/${OPERATION_ID}`,
  ]);
  assert.deepEqual(requests[1].body, { id: OPERATION_ID, action: 'stop' });
  assert.equal(requests[1].headers['X-Panel-CSRF'], TOKEN);
  assert.deepEqual(messages, ['Owner controls connected.', 'Sending the server request…', 'Server stop requested. Waiting for the command result…', 'Owner controls connected.']);
  assert.equal(timesSettled(), 1);
  assert.equal(controls.mode(), 'ready');
});

test('continues a command that was already running when the page opened', async t => {
  const { controls, requests } = panelWith(t, { ...ownerSession, active: operation('pending', 'restart') }, operation('completed', 'restart'));
  await finish(t, controls.initialize());
  assert.equal(requests.length, 2);
  assert.equal(controls.mode(), 'ready');
});

test('sends nothing for a button that is not allowed', async t => {
  const { controls, requests } = panelWith(t, ownerSession);
  await controls.initialize();
  await controls.request('start', RUNNING);
  assert.equal(requests.length, 1);
});

test('ignores a second press while a command is on its way', async t => {
  const { controls, requests } = panelWith(t, ownerSession, operation('completed'));
  await controls.initialize();
  const first = controls.request('stop', RUNNING);
  assert.equal(controls.mode(), 'busy');
  await controls.request('stop', RUNNING);
  await first;
  assert.equal(requests.filter(request => request.method === 'POST').length, 1);
});

test('locks after a command with an uncertain outcome', async t => {
  const { controls } = panelWith(t, ownerSession, operation('uncertain'));
  await controls.initialize();
  await controls.request('stop', RUNNING);
  assert.equal(controls.mode(), 'locked');
  assert.equal(controls.can('stop', RUNNING), false);
  assert.equal(controls.message(), 'Command outcome needs review. Check server status before another action.');
});

test('never repeats a command whose answer was lost', async t => {
  const { controls, requests } = panelWith(t, ownerSession, lost, lost);
  await controls.initialize();
  await controls.request('restart', RUNNING);
  assert.equal(requests.filter(request => request.method === 'POST').length, 1);
  assert.equal(controls.mode(), 'locked');
  assert.equal(controls.message(), 'Result unknown. Refresh status first.');
});

test('unlocks when a lost answer turns out to be a finished command', async t => {
  const { controls, requests } = panelWith(t, ownerSession, lost, operation('completed'));
  await controls.initialize();
  await controls.request('stop', RUNNING);
  assert.equal(requests.at(-1).address, `/api/servers/survival/actions/${OPERATION_ID}`);
  assert.equal(controls.mode(), 'ready');
});

test('locks when the server answers about another command', async t => {
  const { controls } = panelWith(t, ownerSession, operation('pending'), operation('completed', 'stop', OPERATION_ID.replace(/1$/, '2')), lost);
  await controls.initialize();
  await finish(t, controls.request('stop', RUNNING));
  assert.equal(controls.mode(), 'locked');
});

test('a lost connection while following a command locks the buttons instead of leaving them busy', async t => {
  const { controls } = panelWith(t, ownerSession, lost, operation('pending'), lost);
  await controls.initialize();
  await finish(t, controls.request('stop', RUNNING));
  assert.equal(controls.mode(), 'locked');
  assert.equal(controls.message(), 'Result unknown. Refresh status first.');
});

test('a running command that cannot be followed after a reload is looked up again, and keeps the owner logged in', async t => {
  const active = operation('pending', 'restart');
  const { controls, requests } = panelWith(t, { ...ownerSession, active }, lost, active, operation('completed', 'restart'));
  await finish(t, controls.initialize());
  assert.equal(requests.length, 4);
  assert.equal(controls.mode(), 'ready');
  assert.equal(controls.message(), 'Owner controls connected.');
});

test('a running command that stays unknown after a reload is not called a failed login', async t => {
  const { controls } = panelWith(t, { ...ownerSession, active: operation('pending', 'restart') }, lost, lost);
  await finish(t, controls.initialize());
  assert.equal(controls.mode(), 'locked');
  assert.equal(controls.message(), 'Result unknown. Refresh status first.');
});
