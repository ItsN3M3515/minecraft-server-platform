// The account page, driven without a browser: a new name, password or player, and late answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { passwordKey } from '../site/public/account.js';
import { PERSON, READING, answerLater, openAccount, settle } from './account-visit.mjs';

const PASSWORD = 'four unrelated words 7';
const TIME_BETWEEN_READINGS = 2000;

test('a new password is sent as a key', async t => {
  const visit = openAccount(t, {
    me: PERSON,
    fields: { 'account-password': PASSWORD, 'account-again': PASSWORD },
    answers: { 'GET /api/account': { ...READING }, 'POST /api/account': { ...READING } },
  });
  await visit.open('account');
  await visit.submit('password-form');

  const key = await passwordKey('sample_friend', PASSWORD);
  assert.deepEqual(visit.posts(), [['POST /api/account', { op: 'password', username: 'sample_friend', key }]]);
  assert.deepEqual(visit.storage.written, []);
  assert.match(visit.page.html(), /Password saved\. Other devices are signed out\./);
});

test('a new code that is waited for is asked about once per round', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const waiting = { ...READING, playerCode: { name: 'SampleMiner', state: 'waiting' } };
  const slow = answerLater();
  let reading = waiting;
  const visit = openAccount(t, {
    me: PERSON,
    answers: { 'GET /api/account': () => reading, 'POST /api/account': waiting },
  });
  await visit.open('account');

  // A new code is asked for while a slow reading is still on its way.
  reading = slow.promise;
  t.mock.timers.tick(TIME_BETWEEN_READINGS);
  await settle();
  await visit.click({ do: 'player-again' });
  reading = waiting;
  slow.answer(waiting);
  await settle();

  const readings = () => visit.requests('GET /api/account').length;
  const before = readings();
  t.mock.timers.tick(TIME_BETWEEN_READINGS);
  await settle();
  assert.equal(readings(), before + 1);
});

test('a change that is answered after leaving the page does not disturb the next visit', async t => {
  const first = answerLater();
  const second = answerLater();
  const answers = { 'GET /api/account': READING, 'POST /api/account': () => first.promise };
  const visit = openAccount(t, { me: PERSON, fields: { 'account-name': 'New' }, answers });
  await visit.open('account');
  await visit.submit('name-form');

  await visit.open('account');
  answers['POST /api/account'] = () => second.promise;
  await visit.submit('name-form');
  first.answer({ ...READING, name: 'Old answer' });
  await settle();
  assert.doesNotMatch(visit.page.html(), /Old answer/);

  await visit.submit('name-form');
  assert.equal(visit.posts().length, 2, 'the second change is still being saved');
  second.answer(READING);
  await settle();
  assert.match(visit.page.html(), /Name saved\./);
});
