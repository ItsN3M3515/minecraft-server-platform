// What the buttons and fields of the Ranks page do. The Worker checks every change again.
import { passwordKey, safePassword } from '../account/password.js';
import { copyLogin } from '../friends/copy-login.js';
import { askToDeleteAccount } from '../friends/delete-account-dialog.js';
import { ranksView } from '../friends/ranks-view.js';

const EXAMPLE_NOTICE = ['info', 'Example data: nothing is sent.'];

/** `draw` draws the open page again; `onPlayerChange` reads the status again, because heads may differ. */
export function createRanksPage({ session, post, draw, onPlayerChange }) {
  const page = {
    // The site's answer, or null before the first one.
    data: null,
    error: null,
    notice: null,
    isBusy: false,
    openPerson: null,
    // The box for a new password: { id, password, notice }, or null.
    reset: null,
  };

  function view() {
    return ranksView({
      ranks: page.data,
      has: session.has,
      example: session.example,
      disabled: page.isBusy ? 'disabled' : '',
      notice: page.notice,
      openPerson: page.openPerson,
      reset: page.reset,
    });
  }

  function findPerson(id) {
    return page.data.people.find(person => person.id === id);
  }

  function findRank(id) {
    return page.data.roles.find(role => role.id === id);
  }

  async function change(body, doneText) {
    if (session.example) {
      page.notice = EXAMPLE_NOTICE;
      return draw();
    }

    startSaving();
    try {
      page.data = await post('/api/ranks', body);
      page.notice = ['ok', doneText];
      if (body.op === 'person-player') void onPlayerChange();
    } catch (error) {
      page.notice = ['warn', error.text || 'Not saved: the site did not answer.'];
    }
    page.isBusy = false;
    draw();
  }

  function startSaving() {
    page.isBusy = true;
    page.notice = ['info', 'Saving…'];
    draw();
  }

  // ---- A new password for somebody

  function toggleReset(id) {
    page.reset = page.reset?.id === id ? null : { id, password: null, notice: null };
    page.notice = null;
    draw();
  }

  function closeReset() {
    page.reset = null;
    draw();
  }

  async function resetPassword() {
    const person = findPerson(page.reset?.id);
    if (!person || page.isBusy) return;
    if (session.example) {
      page.reset = null;
      page.notice = EXAMPLE_NOTICE;
      return draw();
    }

    const box = page.reset;
    const password = safePassword();
    startSaving();
    try {
      const key = await passwordKey(person.username, password);
      page.data = await post('/api/ranks', { op: 'person-password', person: person.id, key });
      page.notice = ['ok', `${person.name} has a new password.`];
      // Shown only if this box is still open; after leaving the page it is never put back.
      if (page.reset === box) box.password = password;
    } catch (error) {
      page.notice = ['warn', error.text || 'No answer. The old password may be off: reset again.'];
    }
    page.isBusy = false;
    draw();
  }

  async function copyReset() {
    const box = page.reset;
    const { username } = findPerson(box.id);
    box.notice = await copyLogin({ username, password: box.password });
    draw();
  }

  // ---- People

  function askToDelete(id) {
    if (!page.data?.owner || page.isBusy) return;
    const person = findPerson(id);
    if (!person || person.owner || person.locked) return;

    askToDeleteAccount(person, () => {
      if (page.isBusy) return;
      page.reset = null;
      page.openPerson = null;
      void change({ op: 'person-delete', person: person.id }, `Account deleted: ${person.name}`);
    });
  }

  function answerLogin(id, answer) {
    const login = page.data.waiting.find(waiting => waiting.id === id);
    const result = answer === 'approve' ? 'let in' : 'refused';
    void change({ op: `login-${answer}`, login: login.id }, `${login.name}: ${result}.`);
  }

  function togglePerson(id) {
    page.openPerson = page.openPerson === id ? null : id;
    draw();
  }

  function setRank(id, rankId) {
    const person = findPerson(id);
    const rank = findRank(rankId)?.name ?? 'Visitor';
    void change({ op: 'person-role', person: person.id, role: rankId || null }, `${person.name} is now ${rank}.`);
  }

  function setPlayer(id, player) {
    const person = findPerson(id);
    const doneText = player ? `${person.name} plays as ${player}.` : `${person.name} has no player.`;
    void change({ op: 'person-player', person: person.id, player: player || null }, doneText);
  }

  function setException(id, permission, effect) {
    const person = findPerson(id);
    const body = { op: 'person-permission', person: person.id, permission, effect: effect || null };
    void change(body, `Saved for ${person.name}.`);
  }

  // ---- Ranks

  function togglePermission(rankId, permissionId) {
    const rank = findRank(rankId);
    const on = !rank.permissions.includes(permissionId);
    const { label } = page.data.permissions.find(permission => permission.id === permissionId);
    const body = { op: 'role-permission', role: rankId, permission: permissionId, on };
    void change(body, `${rank.name}: ${label} ${on ? 'on' : 'off'}.`);
  }

  function deleteRank(id) {
    void change({ op: 'role-delete', role: id }, `${findRank(id)?.name} deleted.`);
  }

  function onClick(data) {
    if (data.deletePerson) return askToDelete(data.deletePerson);
    if (data.reset) return toggleReset(data.reset);
    if (data.do === 'reset-close') return closeReset();
    if (data.do === 'reset-go') return void resetPassword();
    if (data.do === 'copy-reset') return void copyReset();
    if (data.check) return answerLogin(data.check, data.login);
    if (data.person) return togglePerson(data.person);
    if (data.role && data.perm) return togglePermission(data.role, data.perm);
    if (data.deleteRole) return deleteRank(data.deleteRole);
  }

  function onChange({ dataset: data, value }) {
    if (data.personRole) return setRank(data.personRole, value);
    if (data.personPlayer) return setPlayer(data.personPlayer, value);
    if (data.override) return setException(data.who, data.override, value);
  }

  function onSubmit(form) {
    const typed = id => form.querySelector('#' + id)?.value.trim() || '';
    const renamed = form.dataset.rename;
    if (form.id === 'rank-create') {
      const name = typed('rank-new');
      void change({ op: 'role-create', name }, `${name} created.`);
    } else if (renamed) {
      void change({ op: 'role-rename', role: renamed, name: typed('rename-' + renamed) }, 'Rank renamed.');
    }
  }

  /** A password shown once is gone when the page is left. */
  function forget() {
    page.reset = null;
  }

  return { page, loadingText: 'Reading ranks…', view, onClick, onChange, onSubmit, forget };
}
