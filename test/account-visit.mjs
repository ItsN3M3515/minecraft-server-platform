// The login and account pages without a browser, for the tests: a pretend page, website and human check.
import { createAccount } from '../site/public/account.js';
import { replaceGlobals } from './globals.mjs';

export const PERSON = { name: 'SampleFriend', username: 'sample_friend', csrf: 'sample', confirmedUntil: 0 };

export const READING = {
  name: 'SampleFriend',
  username: 'sample_friend',
  rank: 'Player',
  created: 0,
  passwordAt: 0,
  player: null,
  playerCode: null,
  online: [],
  connected: [],
  passkeys: [],
  authenticator: null,
  devices: [],
  logins: [],
};

const QUIET_TURNS = 20;

// Working out a password's key takes a moment, longer on a busy computer, so the tests wait for its real end.
const keysBeingMade = new Set();
const deriveBits = crypto.subtle.deriveBits.bind(crypto.subtle);
crypto.subtle.deriveBits = (...values) => {
  const key = deriveBits(...values);
  keysBeingMade.add(key);
  return key.finally(() => keysBeingMade.delete(key));
};

/** Waits until every answer that is ready has been handled. */
export async function settle() {
  let quietTurns = 0;
  while (quietTurns < QUIET_TURNS) {
    await new Promise(resolve => setImmediate(resolve));
    quietTurns++;
    if (keysBeingMade.size) {
      await Promise.all(keysBeingMade);
      quietTurns = 0;
    }
  }
}

/**
 * `fields` are the fields on the page with what was typed. `answers` maps "POST /api/login" to the
 * website's answer, to a function that gives it, or to an error. `stored` is what the browser kept.
 */
export function openAccount(t, { me = null, fields = {}, answers = {}, stored = {}, fresh = async () => true, passkey } = {}) {
  const sent = [];
  const humanCheck = { resets: 0 };
  const storage = pretendStorage(stored);
  let account;
  // Registered first: leaving the page still needs the pretend browser.
  t.after(() => account.leave());
  replaceGlobals(t, {
    sessionStorage: storage,
    window: { PublicKeyCredential: class {}, turnstile: pretendTurnstile(humanCheck) },
    location: { href: 'https://site.example/#/login', reload() { this.reloaded = true; } },
    history: { replaceState(state, title, address) { this.address = address; } },
    document: pretendDocument(),
  });
  Object.defineProperty(navigator, 'credentials', { value: passkey, configurable: true });
  t.after(() => { delete navigator.credentials; });

  async function answer(request, body) {
    sent.push([request, body]);
    const chosen = answers[request];
    if (chosen instanceof Error) throw chosen;
    return typeof chosen === 'function' ? chosen(body) : chosen ?? {};
  }

  account = createAccount({
    example: false,
    me: () => me,
    ready: () => true,
    fresh,
    turnstile: () => 'site-key',
    simulation: () => false,
    get: address => answer(`GET ${address}`),
    post: (address, body) => answer(`POST ${address}`, body),
    refresh: async () => {},
  });

  const page = pretendPage(fields);
  return {
    page,
    humanCheck,
    storage,
    posts: () => sent.filter(([request]) => request.startsWith('POST')),
    requests: request => sent.filter(([name]) => name === request),
    async open(name) {
      account.mount(name, page.element);
      await settle();
    },
    async submit(form) {
      page.listeners.submit({ preventDefault() {}, target: { id: form } });
      await settle();
    },
    async click(dataset) {
      page.listeners.click({ target: { closest: () => ({ disabled: false, dataset }) } });
      await settle();
    },
  };
}

/** An answer that the test gives, or refuses, when it wants to. */
export function answerLater() {
  const { promise, resolve, reject } = Promise.withResolvers();
  return { promise, answer: resolve, refuse: reject };
}

export function refusal(text) {
  return Object.assign(new Error('refused'), { text });
}

/** The browser's storage, which also remembers everything that was ever written to it. */
function pretendStorage(stored) {
  const values = new Map(Object.entries(stored));
  const written = [];
  return {
    written,
    size: () => values.size,
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      written.push([key, value]);
      values.set(key, value);
    },
    removeItem: key => values.delete(key),
  };
}

/** The "are you human" box: it says yes at once. */
function pretendTurnstile(humanCheck) {
  return {
    render(box, options) {
      options.callback('human');
      return 'widget';
    },
    reset() { humanCheck.resets++; },
    remove() {},
  };
}

function pretendDocument() {
  return {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => null,
    createElement: () => ({ remove() {} }),
    head: { append: script => script.onload() },
  };
}

/** Keeps its HTML and what the note said, and hands out the fields that the test filled in. */
function pretendPage(fields) {
  const page = { listeners: {}, note: '', button: { disabled: false } };
  const noteElement = { set outerHTML(html) { page.note = html; } };
  page.element = {
    isConnected: true,
    innerHTML: '',
    addEventListener: (type, listener) => { page.listeners[type] = listener; },
    removeEventListener() {},
    querySelector(selector) {
      if (selector === '#account-note') return noteElement;
      if (selector === '#human-check') return { isConnected: true };
      if (selector === 'form button') return page.button;
      const id = selector.replace(/^#/, '');
      return Object.hasOwn(fields, id) ? { value: fields[id], select() {}, focus() {} } : null;
    },
  };
  page.html = () => page.element.innerHTML;
  return page;
}
