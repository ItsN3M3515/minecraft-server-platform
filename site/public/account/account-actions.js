// What the buttons and forms of the account page do. The site checks every change again.
import { exampleAccount } from '../account/example-account.js';
import { makePasskey, passkeyError } from '../account/passkeys.js';
import { newLoginProblem, passwordKey } from '../account/password.js';

/** `site` has get, post, refresh (reads the status again) and fresh ("is it still you?", answers true or false). */
export function createAccountActions({ page, site }) {
  async function read() {
    const visit = page.visit;
    try {
      const account = page.example ? exampleAccount(Date.now()) : await site.get('/api/account');
      if (visit !== page.visit) return;
      page.account = account;
      page.error = null;
    } catch (error) {
      if (visit !== page.visit) return;
      page.error = error.text || 'Could not reach the site. Try again.';
    }
    page.draw();
  }

  /** `makeChange` returns what is sent, so that slow work happens after "Saving…" is shown. */
  async function save(makeChange, doneText) {
    if (page.example) return page.tellExample();
    if (page.isBusy) return;

    const visit = page.visit;
    page.isBusy = true;
    page.tell('info', 'Saving…');
    let account = null;
    let notice = ['ok', doneText];
    try {
      account = await site.post('/api/account', await makeChange());
      void site.refresh();
    } catch (error) {
      notice = ['warn', error.text || 'Not saved: the site did not answer.'];
    }
    finish(visit, account, notice);
  }

  // An answer that comes after the page was left says nothing about the page that is open now.
  function finish(visit, account, notice) {
    if (visit !== page.visit) return;
    page.account = account ?? page.account;
    page.notice = notice;
    page.isBusy = false;
    showResult();
  }

  // After a refusal the page is not drawn again, so nothing typed is lost.
  function showResult() {
    if (page.notice[0] === 'ok') page.draw();
    else page.tell(...page.notice);
  }

  // ---- Password and Discord

  function savePassword() {
    const login = readNewLogin('account');
    if (!login) return;
    const { username, password } = login;
    const makeChange = async () => ({ op: 'password', username, key: await passwordKey(username, password) });
    void save(makeChange, 'Password saved. Other devices are signed out.');
  }

  /** The username and new password in a form, or null after saying what is wrong with them. */
  function readNewLogin(form) {
    const username = page.account.username || page.value(`${form}-username`).trim();
    const password = page.value(`${form}-password`);
    const problem = newLoginProblem(username, password, page.value(`${form}-again`));
    if (problem) page.tell('warn', problem);
    return problem ? null : { username, password };
  }

  function disconnect(provider) {
    if (page.account.passwordAt) {
      return void saveChange({ op: 'disconnect', provider }, 'Disconnected. Other devices are signed out.');
    }
    page.choosingPassword = true;
    page.draw();
    page.element.querySelector('#unlink-form input:not([readonly])')?.focus();
  }

  // Asks "is it still you?" before the slow password step, so the answer is not wasted.
  async function setPasswordAndDisconnect() {
    const login = readNewLogin('unlink');
    if (!login) return;
    if (page.example) return page.tellExample();

    const visit = page.visit;
    if (!await site.fresh() || visit !== page.visit) return;

    const { username, password } = login;
    const makeChange = async () => {
      const key = await passwordKey(username, password);
      return { op: 'disconnect', provider: 'discord', username, key };
    };
    await save(makeChange, 'Password set. Discord disconnected.');
    if (visit === page.visit && page.notice?.[0] === 'ok') stopChoosingPassword();
  }

  function stopChoosingPassword() {
    page.choosingPassword = false;
    page.draw();
  }

  async function connectDiscord() {
    if (page.example) return page.tellExample();

    const visit = page.visit;
    if (!await site.fresh() || visit !== page.visit) return;
    try { sessionStorage.setItem('return-to', '#/account'); } catch { /* Discord then returns to the first page. */ }
    location.href = '/auth/login?for=connect';
  }

  // ---- Passkeys and the authenticator app

  async function addPasskey() {
    if (page.example) return page.tellExample();

    const visit = page.visit;
    if (page.isBusy || !await site.fresh() || visit !== page.visit) return;

    page.isBusy = true;
    page.tell('info', 'Waiting for your device…');
    let account = null;
    let notice = ['ok', 'Passkey added.'];
    try {
      const question = await site.post('/api/passkey/question', { for: 'add' });
      account = await site.post('/api/passkey/add', await makePasskey(question));
      void site.refresh();
    } catch (error) {
      notice = ['warn', passkeyError(error)];
    }
    finish(visit, account, notice);
  }

  async function startAuthenticator() {
    await saveChange({ op: 'authenticator-start' }, 'Scan the code, then type the 6 digits.');
    page.element?.querySelector('#app-form')?.scrollIntoView({ block: 'nearest' });
  }

  function cancelAuthenticator() {
    delete page.account.secret;
    page.notice = null;
    page.draw();
  }

  function saveChange(change, doneText) {
    return save(() => change, doneText);
  }

  /** A button or form that only sends one change. `change` is made at the press. */
  function sends(change, doneText) {
    return () => void saveChange(change(), doneText);
  }

  const typed = id => page.value(id).trim();

  return {
    read,
    forms: {
      'name-form': sends(() => ({ op: 'name', name: typed('account-name') }), 'Name saved.'),
      'player-form': sends(() => ({ op: 'player-ask', player: page.value('player-name') }), 'Asked the server.'),
      'code-form': sends(() => ({ op: 'player-code', code: typed('player-code') }), 'Player linked.'),
      'app-form': sends(
        () => ({ op: 'authenticator-finish', code: typed('app-code') }), 'Authenticator app connected.'),
      'unlink-form': () => void setPasswordAndDisconnect(),
      'password-form': savePassword,
    },
    buttons: {
      retry() {
        page.error = null;
        page.draw();
        void read();
      },
      'passkey-add': () => void addPasskey(),
      'app-start': () => void startAuthenticator(),
      'app-cancel': cancelAuthenticator,
      'app-remove': sends(() => ({ op: 'authenticator-remove' }), 'Authenticator app disconnected.'),
      others: sends(() => ({ op: 'sign-out-others' }), 'Other devices are signed out.'),
      'player-unlink': sends(() => ({ op: 'player-unlink' }), 'Player unlinked.'),
      'player-again': sends(
        () => ({ op: 'player-ask', player: page.account.playerCode.name }), 'Asked the server.'),
      connect: () => void connectDiscord(),
      keep: stopChoosingPassword,
    },
    disconnect,
    removePasskey: id => void saveChange(
      { op: 'passkey-remove', passkey: id }, 'Passkey removed. Other devices are signed out.'),
    signOut: id => void saveChange({ op: 'sign-out', device: id }, 'Signed out.'),
  };
}
