// Passkeys, driven without a browser: what the browser is asked for and what the website is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PERSON, READING, answerLater, openAccount, settle } from './account-visit.mjs';

const ES256 = -7;
const ED25519 = -8;
const FOUR_MINUTES = 240000;
const QUESTION = {
  challenge: '-_8',
  site: 'site.example',
  person: { id: 'AQ', name: 'sample_friend', shown: 'SampleFriend' },
  algorithms: [ED25519, ES256],
  passkeys: ['Ag'],
};

const bytes = (...values) => new Uint8Array(values).buffer;
const NEW_PASSKEY = {
  rawId: bytes(251, 255, 190),
  response: {
    clientDataJSON: bytes(1),
    getAuthenticatorData: () => bytes(2, 3),
    getPublicKey: () => bytes(4, 5, 6),
    getPublicKeyAlgorithm: () => ES256,
  },
};
const USED_PASSKEY = {
  rawId: bytes(251, 255, 190),
  response: { clientDataJSON: bytes(1), authenticatorData: bytes(2), signature: bytes(3) },
};

test('a new passkey is asked for with these rules and sent in base64url', async t => {
  let asked;
  const visit = openAccount(t, {
    me: PERSON,
    passkey: {
      async create(options) {
        asked = options.publicKey;
        return NEW_PASSKEY;
      },
    },
    answers: {
      'GET /api/account': { ...READING },
      'POST /api/passkey/question': QUESTION,
      'POST /api/passkey/add': { ...READING },
    },
  });
  await visit.open('account');
  await visit.click({ do: 'passkey-add' });

  assert.deepEqual(asked, {
    challenge: new Uint8Array([251, 255]),
    rp: { id: 'site.example', name: 'Minecraft' },
    user: { id: new Uint8Array([1]), name: 'sample_friend', displayName: 'SampleFriend' },
    pubKeyCredParams: [{ type: 'public-key', alg: ED25519 }, { type: 'public-key', alg: ES256 }],
    excludeCredentials: [{ type: 'public-key', id: new Uint8Array([2]) }],
    authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
    attestation: 'none',
    timeout: FOUR_MINUTES,
  });
  assert.deepEqual(visit.posts(), [
    ['POST /api/passkey/question', { for: 'add' }],
    ['POST /api/passkey/add', { id: '-_--', client: 'AQ', auth: 'AgM', key: 'BAUG', alg: ES256 }],
  ]);
});

test('no passkey is asked for when "is it still you?" is not answered', async t => {
  const visit = openAccount(t, {
    me: PERSON,
    passkey: {},
    fresh: async () => false,
    answers: { 'GET /api/account': { ...READING } },
  });
  await visit.open('account');
  await visit.click({ do: 'passkey-add' });
  assert.deepEqual(visit.posts(), []);
});

test('a passkey login asks this site only and requires a finger, face or PIN', async t => {
  let asked;
  const visit = openAccount(t, {
    passkey: {
      async get(options) {
        asked = options.publicKey;
        return USED_PASSKEY;
      },
    },
    answers: { 'POST /api/passkey/login-question': { challenge: 'AQ', site: 'site.example', passkeys: [] } },
  });
  await visit.open('login');
  await visit.click({ do: 'passkey-login' });

  assert.deepEqual(asked, {
    challenge: new Uint8Array([1]),
    rpId: 'site.example',
    allowCredentials: [],
    userVerification: 'required',
    timeout: FOUR_MINUTES,
  });
  assert.deepEqual(visit.posts(), [
    ['POST /api/passkey/login-question', { for: 'login' }],
    ['POST /api/passkey/login', { id: '-_--', client: 'AQ', auth: 'Ag', signature: 'Aw' }],
  ]);
});

test('a passkey that is added after leaving the page does not change the next visit', async t => {
  const added = answerLater();
  const visit = openAccount(t, {
    me: PERSON,
    passkey: { create: async () => NEW_PASSKEY },
    answers: {
      'GET /api/account': READING,
      'POST /api/passkey/question': QUESTION,
      'POST /api/passkey/add': () => added.promise,
    },
  });
  await visit.open('account');
  await visit.click({ do: 'passkey-add' });
  assert.deepEqual(visit.posts().map(([request]) => request), ['POST /api/passkey/question', 'POST /api/passkey/add']);

  await visit.open('account');
  added.answer({ ...READING, name: 'Old answer' });
  await settle();
  await visit.click({ do: 'keep' });
  assert.doesNotMatch(visit.page.html(), /Old answer|Passkey added/);
});
