// Logging in, signing up and the account page, driven without a browser: what is sent, kept and said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccount, passwordKey } from '../site/public/account.js';

const PASSWORD = 'four unrelated words 7';
// Working out a password's key takes a moment, longer on a busy computer, so the tests wait for its real end.
const keysBeingMade = new Set();
const deriveBits = crypto.subtle.deriveBits.bind(crypto.subtle);
crypto.subtle.deriveBits = (...values) => {
  const key = deriveBits(...values);
  keysBeingMade.add(key);
  return key.finally(() => keysBeingMade.delete(key));
};
async function settle() {
  for (let quiet = 0; quiet < 20; quiet++) {
    await new Promise(resolve => setImmediate(resolve));
    if (keysBeingMade.size) { await Promise.all(keysBeingMade); quiet = 0; }
  }
}
const bytes = (...values) => new Uint8Array(values).buffer;
const PERSON = { name: 'SampleFriend', username: 'sample_friend', csrf: 'sample', confirmedUntil: 0 };
const READING = { name: 'SampleFriend', username: 'sample_friend', rank: 'Player', created: 0, passwordAt: 0, player: null, playerCode: null, online: [],
  connected: [], passkeys: [], authenticator: null, devices: [], logins: [] };

// A page element that keeps its HTML and hands out the fields that a test filled in.
function openAccount(t, { me = null, fields = {}, answers = {}, stored = {}, fresh = async () => true, passkey } = {}) {
  const saved = Object.fromEntries(['document', 'window', 'location', 'history', 'sessionStorage'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const session = new Map(Object.entries(stored)), sent = [], written = [], on = {}, check = {};
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set('sessionStorage', { getItem: key => session.get(key) ?? null, setItem(key, value) { written.push([key, value]); session.set(key, value); }, removeItem: key => session.delete(key) });
  set('window', { PublicKeyCredential: class {}, turnstile: { render: (box, options) => { check.options = options; options.callback('human'); return 'widget'; }, reset: () => { check.resets = (check.resets ?? 0) + 1; }, remove() {} } });
  set('location', { href: 'https://site.example/#/login', reload() { this.reloaded = true; } });
  set('history', { replaceState(state, title, address) { this.address = address; } });
  set('document', { hidden: false, addEventListener() {}, removeEventListener() {}, querySelector: () => null, createElement: () => ({ remove() {} }), head: { append: script => { check.script = script.src; script.onload(); } } });
  Object.defineProperty(navigator, 'credentials', { value: passkey, configurable: true });
  const button = { disabled: false }, noteSlot = { set outerHTML(html) { el.said = html; } };
  const el = { isConnected: true, innerHTML: '', said: '', addEventListener: (type, work) => { on[type] = work; }, removeEventListener() {},
    querySelector(selector) {
      if (selector === '#account-note') return noteSlot;
      if (selector === '#human-check') return { isConnected: true };
      if (selector === 'form button') return button;
      const id = selector.replace(/^#/, '');
      return Object.hasOwn(fields, id) ? { value: fields[id], select() {}, focus() {} } : null;
    } };
  const answer = async (key, body) => {
    sent.push([key, body]);
    const chosen = answers[key];
    if (chosen instanceof Error) throw chosen;
    return typeof chosen === 'function' ? chosen(body) : chosen ?? {};
  };
  const account = createAccount({ example: false, me: () => me, ready: () => true, fresh, turnstile: () => 'site-key', simulation: () => false,
    get: url => answer(`GET ${url}`), post: (url, body) => answer(`POST ${url}`, body), refresh: async () => { sent.push(['refresh']); } });
  t.after(() => {
    account.leave();
    delete navigator.credentials;
    for (const [name, property] of Object.entries(saved)) property ? Object.defineProperty(globalThis, name, property) : delete globalThis[name];
  });
  return { el, sent, written, session, button, check, account,
    open: async name => { account.mount(name, el); await settle(); },
    submit: async id => { on.submit({ preventDefault() {}, target: { id } }); await settle(); },
    click: async dataset => { on.click({ target: { closest: () => ({ disabled: false, dataset }) } }); await settle(); } };
}
const posts = page => page.sent.filter(([key]) => key.startsWith('POST'));
const refusal = text => Object.assign(new Error('refused'), { text });

test('logging in sends the key and the human check, never the password', async t => {
  const page = openAccount(t, { fields: { 'account-username': ' Sample_Friend ', 'account-password': PASSWORD } });
  await page.open('login');
  await page.submit('login-form');
  assert.deepEqual(posts(page), [['POST /api/login', { username: 'Sample_Friend', key: await passwordKey('Sample_Friend', PASSWORD), check: 'human' }]]);
  assert.equal(location.href, '/', 'the page loads again to read the new login');
  assert.deepEqual(page.written, [], 'nothing is kept in the browser');
});

test('signing up sends the name, the key and the human check, never the password', async t => {
  const page = openAccount(t, { fields: { 'account-username': 'Sample_Friend', 'account-name': ' Sample ', 'account-password': PASSWORD, 'account-again': PASSWORD } });
  await page.open('signup');
  await page.submit('signup-form');
  assert.deepEqual(posts(page), [['POST /api/signup', { username: 'Sample_Friend', name: 'Sample', key: await passwordKey('Sample_Friend', PASSWORD), check: 'human' }]]);
  assert.deepEqual(page.written, []);
});

test('no password is ever written to the console', async t => {
  const said = [];
  for (const name of ['log', 'info', 'warn', 'error', 'debug']) t.mock.method(console, name, (...values) => said.push(values));
  const page = openAccount(t, { fields: { 'account-username': 'Sample_Friend', 'account-password': PASSWORD }, answers: { 'POST /api/login': refusal('Wrong username or password.') } });
  await page.open('login');
  await page.submit('login-form');
  assert.deepEqual(said, []);
});

test('a refused login says why, asks for a new human check and can be tried again', async t => {
  const page = openAccount(t, { fields: { 'account-username': 'Sample_Friend', 'account-password': PASSWORD }, answers: { 'POST /api/login': refusal('Wrong <password>.') } });
  await page.open('login');
  await page.submit('login-form');
  assert.match(page.el.said, /note-warn.*Wrong &lt;password&gt;\./);
  assert.equal(page.check.resets, 1);
  assert.equal(page.button.disabled, false);
  await page.submit('login-form');
  assert.equal(posts(page).length, 1, 'the used check is not sent twice');
  assert.match(page.el.said, /Finish the &quot;are you human&quot; check first\./);
});

test('a login on hold remembers only that it is on hold', async t => {
  const answers = { 'POST /api/login': { held: true }, 'POST /api/login/held': { state: 'waiting', authenticator: true } };
  const page = openAccount(t, { fields: { 'account-username': 'Sample_Friend', 'account-password': PASSWORD }, answers });
  await page.open('login');
  await page.submit('login-form');
  assert.deepEqual(page.written, [['login-held', '1']]);
  assert.match(page.el.innerHTML, /Login on hold.*id="held-code-form"/s);
});

test('a login on hold that was let in goes to the page that asked for it', async t => {
  const page = openAccount(t, { stored: { 'login-held': '1', 'after-login': '#/account' }, answers: { 'POST /api/login/held': { state: 'open' } } });
  await page.open('login');
  assert.equal(history.address, '/#/account');
  assert.equal(location.reloaded, true);
  assert.equal(page.session.size, 0);
});

test('a new password is sent as a key', async t => {
  const page = openAccount(t, { me: PERSON, fields: { 'account-password': PASSWORD, 'account-again': PASSWORD }, answers: { 'GET /api/account': { ...READING }, 'POST /api/account': { ...READING } } });
  await page.open('account');
  await page.submit('password-form');
  assert.deepEqual(posts(page), [['POST /api/account', { op: 'password', username: 'sample_friend', key: await passwordKey('sample_friend', PASSWORD) }]]);
  assert.deepEqual(page.written, []);
  assert.match(page.el.innerHTML, /Password saved\. Other devices are signed out\./);
});

test('a new passkey is asked for with these rules and sent in base64url', async t => {
  let asked;
  const passkey = { create: async options => { asked = options.publicKey; return { rawId: bytes(251, 255, 190), response: { clientDataJSON: bytes(1), getAuthenticatorData: () => bytes(2, 3), getPublicKey: () => bytes(4, 5, 6), getPublicKeyAlgorithm: () => -7 } }; } };
  const question = { challenge: '-_8', site: 'site.example', person: { id: 'AQ', name: 'sample_friend', shown: 'SampleFriend' }, algorithms: [-8, -7], passkeys: ['Ag'] };
  const page = openAccount(t, { me: PERSON, passkey, answers: { 'GET /api/account': { ...READING }, 'POST /api/passkey/question': question, 'POST /api/passkey/add': { ...READING } } });
  await page.open('account');
  await page.click({ do: 'passkey-add' });
  assert.deepEqual(asked, { challenge: new Uint8Array([251, 255]), rp: { id: 'site.example', name: 'Minecraft' }, user: { id: new Uint8Array([1]), name: 'sample_friend', displayName: 'SampleFriend' },
    pubKeyCredParams: [{ type: 'public-key', alg: -8 }, { type: 'public-key', alg: -7 }], excludeCredentials: [{ type: 'public-key', id: new Uint8Array([2]) }],
    authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, attestation: 'none', timeout: 240000 });
  assert.deepEqual(posts(page), [['POST /api/passkey/question', { for: 'add' }], ['POST /api/passkey/add', { id: '-_--', client: 'AQ', auth: 'AgM', key: 'BAUG', alg: -7 }]]);
});

test('no passkey is asked for when "is it still you?" is not answered', async t => {
  const page = openAccount(t, { me: PERSON, passkey: {}, fresh: async () => false, answers: { 'GET /api/account': { ...READING } } });
  await page.open('account');
  await page.click({ do: 'passkey-add' });
  assert.deepEqual(posts(page), []);
});

test('a passkey login asks this site only and requires a finger, face or PIN', async t => {
  let asked;
  const passkey = { get: async options => { asked = options.publicKey; return { rawId: bytes(251, 255, 190), response: { clientDataJSON: bytes(1), authenticatorData: bytes(2), signature: bytes(3) } }; } };
  const page = openAccount(t, { passkey, answers: { 'POST /api/passkey/login-question': { challenge: 'AQ', site: 'site.example', passkeys: [] } } });
  await page.open('login');
  await page.click({ do: 'passkey-login' });
  assert.deepEqual(asked, { challenge: new Uint8Array([1]), rpId: 'site.example', allowCredentials: [], userVerification: 'required', timeout: 240000 });
  assert.deepEqual(posts(page), [['POST /api/passkey/login-question', { for: 'login' }], ['POST /api/passkey/login', { id: '-_--', client: 'AQ', auth: 'Ag', signature: 'Aw' }]]);
});

// ---- Answers that come after the page was left

const later = () => {
  let answer, refuse;
  const promise = new Promise((resolve, reject) => { answer = resolve; refuse = reject; });
  return { promise, answer, refuse };
};

test('a new code that is waited for is asked about once per round', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const waiting = { ...READING, playerCode: { name: 'SampleMiner', state: 'waiting' } };
  const slow = later();
  let reading = waiting;
  const page = openAccount(t, { me: PERSON, answers: { 'GET /api/account': () => reading, 'POST /api/account': waiting } });
  await page.open('account');
  const readings = () => page.sent.filter(([key]) => key === 'GET /api/account').length;

  reading = slow.promise;
  t.mock.timers.tick(2000);
  await settle();
  await page.click({ do: 'player-again' });
  reading = waiting;
  slow.answer(waiting);
  await settle();

  const before = readings();
  t.mock.timers.tick(2000);
  await settle();
  assert.equal(readings(), before + 1);
});

test('a change that is answered after leaving the page does not disturb the next visit', async t => {
  const first = later(), second = later(), answers = { 'GET /api/account': READING, 'POST /api/account': () => first.promise };
  const page = openAccount(t, { me: PERSON, fields: { 'account-name': 'New' }, answers });
  await page.open('account');
  await page.submit('name-form');
  await page.open('account');
  answers['POST /api/account'] = () => second.promise;
  await page.submit('name-form');
  first.answer({ ...READING, name: 'Old answer' });
  await settle();
  assert.doesNotMatch(page.el.innerHTML, /Old answer/);
  await page.submit('name-form');
  assert.equal(posts(page).length, 2, 'the second change is still being saved');
  second.answer(READING);
  await settle();
  assert.match(page.el.innerHTML, /Name saved\./);
});

test('a login that is refused after leaving the page does not free the next one', async t => {
  const first = later(), second = later(), answers = { 'POST /api/login': () => first.promise };
  const page = openAccount(t, { fields: { 'account-username': 'Sample_Friend', 'account-password': PASSWORD }, answers });
  await page.open('login');
  await page.submit('login-form');
  await page.open('login');
  answers['POST /api/login'] = () => second.promise;
  await page.submit('login-form');
  first.refuse(refusal('Wrong username or password.'));
  await settle();
  await page.submit('login-form');
  assert.equal(posts(page).length, 2, 'the second login is still being checked');
});

test('a passkey that is added after leaving the page does not change the next visit', async t => {
  const added = later();
  const passkey = { create: async () => ({ rawId: bytes(1), response: { clientDataJSON: bytes(2), getAuthenticatorData: () => bytes(3), getPublicKey: () => bytes(4), getPublicKeyAlgorithm: () => -7 } }) };
  const answers = { 'GET /api/account': READING, 'POST /api/passkey/question': { challenge: '-_8', site: 'site.example', person: { id: 'AQ', name: 'sample_friend', shown: 'SampleFriend' }, algorithms: [-7], passkeys: [] }, 'POST /api/passkey/add': () => added.promise };
  const page = openAccount(t, { me: PERSON, answers, passkey });
  await page.open('account');
  await page.click({ do: 'passkey-add' });
  assert.deepEqual(posts(page).map(([key]) => key), ['POST /api/passkey/question', 'POST /api/passkey/add']);
  await page.open('account');
  added.answer({ ...READING, name: 'Old answer' });
  await settle();
  await page.click({ do: 'keep' });
  assert.doesNotMatch(page.el.innerHTML, /Old answer|Passkey added/);
});
