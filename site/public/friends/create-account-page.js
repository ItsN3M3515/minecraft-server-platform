// Creates an account for a friend who should not have to sign up.
// The password is turned into its key here, like at sign-up.
import { newLoginProblem, passwordKey, safePassword } from '../account/password.js';
import { copyLogin } from '../friends/copy-login.js';
import { accountMadeView, createAccountView } from '../friends/create-account-view.js';
import { findRole } from '../friends/rank-fields.js';

/** `draw` draws the open page again; `onRanksChange` gets the new list of people for the Ranks page. */
export function createCreateAccountPage({ session, post, draw, onRanksChange }) {
  const page = {
    // The site's answer, or null before the first one.
    data: null,
    error: null,
    isBusy: false,
    ...emptyForm(),
  };
  // Changes when the page is left, so an account made after that does not show its password.
  let visit = 0;

  function view() {
    const { data, notice, draft, isOpen, made } = page;
    if (made) return accountMadeView(made, { example: session.example, notice });
    return createAccountView({
      ranks: data,
      has: session.has,
      example: session.example,
      disabled: page.isBusy ? 'disabled' : '',
      notice,
      draft,
      isOpen,
    });
  }

  function say(tone, text) {
    page.notice = [tone, text];
    draw();
  }

  async function create() {
    if (page.isBusy) return;

    // A copy: what is typed while the site answers does not belong to this account.
    const { name, password, role } = page.draft;
    const username = page.draft.username.trim();
    const overrides = { ...page.draft.overrides };

    const problem = newLoginProblem(username, password);
    if (problem) return say('warn', problem);
    if (session.example) return say('info', 'Example data: nothing is sent.');

    const startedIn = visit;
    page.isBusy = true;
    say('info', 'Creating…');
    try {
      const key = await passwordKey(username, password);
      const person = { username, name: name.trim() || username, key, role: role || null, overrides };
      const ranks = await post('/api/ranks', { op: 'person-create', ...person });

      onRanksChange(ranks);
      page.data = ranks;
      if (startedIn === visit) {
        Object.assign(page, emptyForm());
        page.made = { username, password, rank: findRole(ranks, role)?.name ?? 'Visitor' };
      } else {
        page.notice = ['ok', `Account ${username} created.`];
      }
    } catch (error) {
      page.notice = ['warn', error.text || 'No answer. Check Ranks: the account may exist.'];
    }
    page.isBusy = false;
    draw();
  }

  async function copyMade() {
    page.notice = await copyLogin(page.made);
    draw();
  }

  function onClick({ do: work }) {
    if (work === 'copy-account') return void copyMade();
    if (work === 'generate') {
      page.draft.password = safePassword();
      page.notice = null;
    } else if (work === 'exceptions') {
      page.isOpen = !page.isOpen;
    } else if (work === 'another') {
      page.made = null;
      page.notice = null;
    } else {
      return;
    }
    draw();
  }

  function onChange({ dataset: data, value }) {
    const { draft } = page;
    if (data.draft === 'role') {
      draft.role = value;
      return draw();
    }

    const permission = data.newOverride;
    if (!permission) return;
    if (value) draft.overrides[permission] = value;
    else delete draft.overrides[permission];
    draw();
  }

  function onInput({ dataset: data, value }) {
    if (data.draft) page.draft[data.draft] = value;
  }

  function onSubmit(form) {
    if (form.id === 'create-account') void create();
  }

  function forget() {
    visit++;
    Object.assign(page, emptyForm());
  }

  return { page, loadingText: 'Reading ranks…', view, onClick, onChange, onInput, onSubmit, forget };
}

/** What is typed lives here, so a redraw never loses it. It is gone when you leave the page. */
function emptyForm() {
  return {
    draft: { username: '', name: '', password: '', role: '', overrides: {} },
    notice: null,
    isOpen: false,
    // The account just created, with its password.
    made: null,
  };
}
