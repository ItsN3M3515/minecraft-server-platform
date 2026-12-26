// Public site only: log in, sign up, the account page, and "is it still you?".
// Username and password always work; everything else is optional.
import { createAccountActions } from './account/account-actions.js';
import { accountView } from './account/account-view.js';
import { createIdentityQuestion } from './account/confirm-identity.js';
import { heldView, insideView, loginView, signupView } from './account/entry-views.js';
import { noteSlot } from './account/form-parts.js';
import { createHumanCheck } from './account/human-check.js';
import { createLoginActions } from './account/login-actions.js';
import { createPlayerCodeWatch } from './account/player-code.js';

export { passwordKey, passwordProblem, safePassword, USERNAME } from './account/password.js';

/** `me`, `ready`, `turnstile` and `simulation` are functions that read the site's last answer. */
export function createAccount({ example, me, ready, get, post, refresh, fresh, turnstile, simulation }) {
  // What the parts of these pages share. `visit` changes with every page opened or left, so an answer
  // that comes too late is recognised.
  const page = {
    example,
    element: null,
    name: null,
    shown: null,
    visit: 0,
    account: null,
    error: null,
    notice: null,
    isBusy: false,
    choosingPassword: false,
    draw,
    tell,
    tellExample: () => tell('info', 'Example data: nothing is sent.'),
    value: id => page.element.querySelector('#' + id)?.value ?? '',
  };

  const site = { me, get, post, refresh, fresh };
  const confirmIdentity = createIdentityQuestion({ site, example });
  const humanCheck = createHumanCheck({ page, siteKey: turnstile, simulation });
  const login = createLoginActions({ page, post, humanCheck });
  const actions = createAccountActions({ page, site });
  const playerCode = createPlayerCodeWatch({ page, get });
  const forms = { ...login.forms, ...actions.forms };
  const buttons = { ...login.buttons, ...actions.buttons };

  const views = {
    loading: () => '<section class="panel empty-state"><p>Reading…</p></section>',
    account: () => accountView(page),
    login: () => loginView(page),
    signup: () => signupView(page),
    held: () => heldView({ notice: page.notice, ways: login.ways() }),
    inside: () => insideView(me()),
  };

  // Which page this visitor really gets: the account page needs a login, the other two need none.
  function pageToShow() {
    if (!ready()) return 'loading';
    if (page.name === 'account') return me() ? 'account' : 'login';
    if (me()) return 'inside';
    return page.name === 'login' && login.isHeld() ? 'held' : page.name;
  }

  function draw() {
    if (!page.element?.isConnected) return;

    humanCheck.remove();
    page.shown = pageToShow();
    page.element.innerHTML = views[page.shown]();

    if (['login', 'signup'].includes(page.shown)) void humanCheck.show(page.shown);
    login.watchHeld();
    playerCode.watch();
  }

  function tell(tone, text) {
    page.notice = text ? [tone, text] : null;
    const slot = page.element?.querySelector('#account-note');
    if (slot) slot.outerHTML = noteSlot(page.notice);
  }

  function onSubmit(event) {
    event.preventDefault();
    forms[event.target.id]?.();
  }

  function onClick(event) {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;

    const { do: work, passkey, disconnect, signOut } = button.dataset;
    if (work) buttons[work]?.();
    else if (passkey) actions.removePasskey(passkey);
    else if (disconnect) actions.disconnect(disconnect);
    else if (signOut) actions.signOut(signOut);
  }

  function mount(name, container) {
    leave();
    Object.assign(page, {
      name, element: container, notice: null, account: null, error: null, choosingPassword: false,
    });
    container.addEventListener('submit', onSubmit);
    container.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', login.onVisibilityChange);
    drawAndRead();
  }

  function drawAndRead() {
    draw();
    if (page.shown === 'account') void actions.read();
  }

  // Only a login or logout redraws these pages, so nothing typed is lost to a status reading.
  function sync() {
    if (page.element && page.shown !== pageToShow()) drawAndRead();
  }

  function leave() {
    page.visit++;
    humanCheck.remove();
    login.stopWatching();
    playerCode.stop();
    document.removeEventListener('visibilitychange', login.onVisibilityChange);
    page.element?.removeEventListener('submit', onSubmit);
    page.element?.removeEventListener('click', onClick);
    Object.assign(page, { element: null, name: null, shown: null, isBusy: false });
  }

  return { confirmIdentity, mount, sync, leave };
}
