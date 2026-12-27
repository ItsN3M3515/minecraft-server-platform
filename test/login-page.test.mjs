// Logging in and signing up, driven without a browser: what is sent, kept and said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { passwordKey } from '../site/public/account.js';
import { answerLater, openAccount, refusal, settle } from './account-visit.mjs';

const PASSWORD = 'four unrelated words 7';
const LOGIN = { 'account-username': 'Sample_Friend', 'account-password': PASSWORD };
const WRONG = refusal('Wrong username or password.');

test('logging in sends the key and the human check, never the password', async t => {
  const visit = openAccount(t, { fields: { ...LOGIN, 'account-username': ' Sample_Friend ' } });
  await visit.open('login');
  await visit.submit('login-form');

  const key = await passwordKey('Sample_Friend', PASSWORD);
  assert.deepEqual(visit.posts(), [['POST /api/login', { username: 'Sample_Friend', key, check: 'human' }]]);
  assert.equal(location.href, '/', 'the page loads again to read the new login');
  assert.deepEqual(visit.storage.written, [], 'nothing is kept in the browser');
});

test('signing up sends the name, the key and the human check, never the password', async t => {
  const visit = openAccount(t, { fields: { ...LOGIN, 'account-name': ' Sample ', 'account-again': PASSWORD } });
  await visit.open('signup');
  await visit.submit('signup-form');

  const key = await passwordKey('Sample_Friend', PASSWORD);
  const expected = { username: 'Sample_Friend', name: 'Sample', key, check: 'human' };
  assert.deepEqual(visit.posts(), [['POST /api/signup', expected]]);
  assert.deepEqual(visit.storage.written, []);
});

test('no password is ever written to the console', async t => {
  const said = [];
  for (const name of ['log', 'info', 'warn', 'error', 'debug']) {
    t.mock.method(console, name, (...values) => said.push(values));
  }
  const visit = openAccount(t, { fields: LOGIN, answers: { 'POST /api/login': WRONG } });
  await visit.open('login');
  await visit.submit('login-form');
  assert.deepEqual(said, []);
});

test('a refused login says why, asks for a new human check and can be tried again', async t => {
  const visit = openAccount(t, { fields: LOGIN, answers: { 'POST /api/login': refusal('Wrong <password>.') } });
  await visit.open('login');
  await visit.submit('login-form');
  assert.match(visit.page.note, /note-warn.*Wrong &lt;password&gt;\./);
  assert.equal(visit.humanCheck.resets, 1);
  assert.equal(visit.page.button.disabled, false);

  await visit.submit('login-form');
  assert.equal(visit.posts().length, 1, 'the used check is not sent twice');
  assert.match(visit.page.note, /Finish the &quot;are you human&quot; check first\./);
});

test('a login on hold remembers only that it is on hold', async t => {
  const answers = {
    'POST /api/login': { held: true },
    'POST /api/login/held': { state: 'waiting', authenticator: true },
  };
  const visit = openAccount(t, { fields: LOGIN, answers });
  await visit.open('login');
  await visit.submit('login-form');
  assert.deepEqual(visit.storage.written, [['login-held', '1']]);
  assert.match(visit.page.html(), /Login on hold.*id="held-code-form"/s);
});

test('a login on hold that was let in goes to the page that asked for it', async t => {
  const visit = openAccount(t, {
    stored: { 'login-held': '1', 'after-login': '#/account' },
    answers: { 'POST /api/login/held': { state: 'open' } },
  });
  await visit.open('login');
  assert.equal(history.address, '/#/account');
  assert.equal(location.reloaded, true);
  assert.equal(visit.storage.size(), 0);
});

test('a login that is refused after leaving the page does not free the next one', async t => {
  const first = answerLater();
  const second = answerLater();
  const answers = { 'POST /api/login': () => first.promise };
  const visit = openAccount(t, { fields: LOGIN, answers });
  await visit.open('login');
  await visit.submit('login-form');

  await visit.open('login');
  answers['POST /api/login'] = () => second.promise;
  await visit.submit('login-form');
  first.refuse(WRONG);
  await settle();
  await visit.submit('login-form');
  assert.equal(visit.posts().length, 2, 'the second login is still being checked');
});
