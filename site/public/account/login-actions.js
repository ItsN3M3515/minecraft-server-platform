// Logging in and signing up: with a password, with a passkey, and a login on hold.
import { newLoginProblem, passwordKey, USERNAME, USERNAME_RULE } from '../account/password.js';
import { passkeyError, usePasskey } from '../account/passkeys.js';

const HELD_KEY = 'login-held';
const HELD_POLL_MS = 10000;
const PROOFS = ['discord', 'passkey', 'authenticator'];
const NO_ANSWER = 'Could not reach the site. Try again.';

export function createLoginActions({ page, post, humanCheck }) {
  // A right password from an unusual place waits for another proof, the owner or a co-owner. Kept over a reload.
  let held = !page.example && wasHeld();
  let ways = {};
  let heldTimer = null;

  function setHeld(isHeld) {
    held = isHeld;
    ways = {};
    try {
      if (isHeld) sessionStorage.setItem(HELD_KEY, '1');
      else sessionStorage.removeItem(HELD_KEY);
    } catch { /* Without storage a reload forgets the hold. */ }
  }

  async function enter(form) {
    const isSignup = form === 'signup';
    const username = page.value('account-username').trim();
    const password = page.value('account-password');

    const problem = isSignup
      ? newLoginProblem(username, password, page.value('account-again'))
      : loginProblem(username);
    if (problem) return page.tell('warn', problem);
    if (page.example) return page.tellExample();
    if (humanCheck.isMissing()) return page.tell('warn', 'Finish the "are you human" check first.');
    if (page.isBusy) return;

    const visit = page.visit;
    const button = page.element.querySelector('form button');
    page.isBusy = true;
    button.disabled = true;
    page.tell('info', 'Checking…');
    try {
      const answer = await sendLogin(form, username, password);
      if (answer.held) showHeld(visit);
      else goInside();
    } catch (error) {
      if (visit !== page.visit) return;
      page.tell('warn', error.text || NO_ANSWER);
      humanCheck.askAgain();
      button.disabled = false;
    } finally {
      if (visit === page.visit) page.isBusy = false;
    }
  }

  async function sendLogin(form, username, password) {
    const key = await passwordKey(username, password);
    const check = humanCheck.answer();
    if (form !== 'signup') return post('/api/login', { username, key, check });
    return post('/api/signup', { username, name: page.value('account-name').trim(), key, check });
  }

  function showHeld(visit) {
    setHeld(true);
    page.notice = null;
    if (visit === page.visit) page.draw();
  }

  // Opens a login by itself, also one on hold: the device checked a finger, a face or a PIN.
  async function enterWithPasskey() {
    if (page.example) return page.tellExample();
    await enterWithProof('Waiting for your device…', async () => {
      const question = await post('/api/passkey/login-question', { for: 'login' });
      await post('/api/passkey/login', await usePasskey(question));
    }, error => page.tell('warn', passkeyError(error)));
  }

  async function enterWithCode() {
    await enterWithProof('Checking…', async () => {
      await post('/api/login/code', { code: page.value('held-code').trim() });
    }, error => {
      page.tell('warn', error.text || NO_ANSWER);
      page.element.querySelector('#held-code')?.select();
    });
  }

  async function enterWithProof(waitingText, giveProof, showError) {
    if (page.isBusy) return;

    const visit = page.visit;
    page.isBusy = true;
    page.tell('info', waitingText);
    try {
      await giveProof();
      setHeld(false);
      goInside();
    } catch (error) {
      if (visit === page.visit) showError(error);
    } finally {
      if (visit === page.visit) page.isBusy = false;
    }
  }

  function verifyWithDiscord() {
    try { sessionStorage.setItem('return-to', '#/login'); } catch { /* Discord then returns to the first page. */ }
    location.href = '/auth/login?for=verify';
  }

  function cancelHeld() {
    setHeld(false);
    page.notice = null;
    page.draw();
  }

  async function askHeld() {
    const visit = page.visit;
    clearTimeout(heldTimer);
    heldTimer = setTimeout(askHeldLater, HELD_POLL_MS);

    let answer;
    try { answer = await post('/api/login/held', {}); } catch { return; }
    if (visit !== page.visit || !held) return;

    if (answer.state === 'open') {
      setHeld(false);
      return goInside();
    }
    if (answer.state === 'gone') {
      setHeld(false);
      page.notice = ['warn', 'Login refused or expired.'];
      return page.draw();
    }
    if (PROOFS.some(proof => Boolean(answer[proof]) !== Boolean(ways[proof]))) {
      ways = answer;
      page.draw();
    }
  }

  // Nobody looks at a hidden page; it asks again when it is seen.
  function askHeldLater() {
    if (document.hidden) {
      heldTimer = null;
      return;
    }
    void askHeld();
  }

  function watchHeld() {
    if (page.shown === 'held' && !heldTimer) void askHeld();
  }

  function onVisibilityChange() {
    if (!document.hidden) watchHeld();
  }

  function stopWatching() {
    clearTimeout(heldTimer);
    heldTimer = null;
  }

  return {
    isHeld: () => held,
    ways: () => ways,
    watchHeld,
    stopWatching,
    onVisibilityChange,
    forms: {
      'login-form': () => void enter('login'),
      'signup-form': () => void enter('signup'),
      'held-code-form': () => void enterWithCode(),
    },
    buttons: {
      'held-cancel': cancelHeld,
      verify: verifyWithDiscord,
      'passkey-login': () => void enterWithPasskey(),
    },
  };
}

function loginProblem(username) {
  return USERNAME.test(username) ? null : USERNAME_RULE;
}

function wasHeld() {
  try { return sessionStorage.getItem(HELD_KEY) === '1'; } catch { return false; }
}

// Only the part after # changes, so the page must be loaded again to read the new login.
function goInside() {
  let returnTo = '';
  try {
    returnTo = sessionStorage.getItem('after-login') || '';
    sessionStorage.removeItem('after-login');
  } catch { /* Without storage the first page opens. */ }

  if (!returnTo.startsWith('#/')) {
    location.href = '/';
    return;
  }
  history.replaceState(null, '', '/' + returnTo);
  location.reload();
}
