// The updates panel under the mods.
// Automatic when the server stops, or "Update now" after seeing what changes.
import { sprite } from '../pixel.js';
import { esc, shortWhen, when } from './format.js';
import { message, refusal } from './messages.js';
import { disabledUnless, heading, note, noticeNote, retryButton } from './parts.js';
import { errorOf, keepReading } from './reading.js';

const WAIT_BEFORE_INSTALLING_S = 7 * 24 * 60 * 60;
const UPDATES_LISTED = 5;

const EVENTS = {
  installed: 'Installed',
  undone: 'Undone: server did not start',
  'undo-failed': 'Server did not start, backup not restored',
  'test-failed': 'Not installed: test failed',
  interrupted: 'Interrupted, nothing changed',
};

/** `owner` is the mods page, which the update task belongs to. */
export function createUpdates({ connection, screen, jobs, owner }) {
  const state = {
    data: null,
    error: null,
    notice: null,
    plan: null,        // what "Update now" would change
    planError: null,
    isChecking: false,
    isSaving: false,
  };

  function view() {
    if (state.error && !state.data) {
      return panel('NO READING', note(message(state.error), 'warn') + retryButton('updates-retry'));
    }
    if (!state.data) return panel('READING', '<p class="text-muted">Reading the updates…</p>');

    const { version, busy, untested, history } = state.data;
    const title = connection.tag(`MINECRAFT ${esc(version ?? '?')}`, state);
    const past = history.slice(0, UPDATES_LISTED).map(pastUpdate).join('');
    return `<section class="panel updates-panel">${heading('Updates', title)}
      <div class="allowlist-switch"><span>Automatic updates</span>${automaticSwitch()}</div>
      ${busy && !jobs.isRunning() ? note('Update running') : ''}${untested ? note('Last update: not started yet') : ''}
      ${state.plan || state.isChecking ? '' : lastCheck()}
      ${noticeNote(state.notice)}${planView()}
      ${state.plan?.set || state.isChecking ? '' : checkButton()}
      ${past ? `<h3 class="sub-heading">Last updates</h3><ul class="update-history">${past}</ul>` : ''}</section>`;
  }

  function panel(title, body) {
    return `<section class="panel updates-panel">${heading('Updates', connection.tag(title))}${body}</section>`;
  }

  function canChange() {
    return connection.can('mods.edit') && !jobs.isRunning() && !state.isSaving;
  }

  function automaticSwitch() {
    const { auto } = state.data;
    return `<button type="button" id="update-auto" class="mc-button small toggle ${auto ? 'on' : ''}"`
      + ` data-do="update-auto" aria-pressed="${auto === true}" aria-label="Automatic updates"`
      + ` ${disabledUnless(canChange())}>${switchText(auto)}</button>`;
  }

  function lastCheck() {
    const last = state.data.state;
    return last?.ok ? waitingList(last.waiting) : note('Last check failed', 'warn');
  }

  function checkButton() {
    const off = disabledUnless(canChange() || connection.example);
    return `<button class="mc-button" data-do="plan-open" ${off}>`
      + `${sprite('refresh')} ${state.plan ? 'Check again' : 'Update now…'}</button>`;
  }

  function planView() {
    if (state.isChecking) return note('Checking…');
    if (state.planError) return note(message(state.planError), 'warn');
    if (!state.plan) return '';

    const { set, waiting, unknown } = state.plan;
    const changes = set
      ? `<h3 class="sub-heading">Changes</h3><ul>${changeList(state.plan)}</ul>`
      : note('Nothing to install.', 'ok');
    return `<div class="update-plan" role="region" aria-label="What would change">${changes}
      ${waitingList(waiting)}${unknown.length ? note(`Not on Modrinth: ${unknown.join(', ')}`) : ''}
      ${set ? planButtons() : ''}</div>`;
  }

  function planButtons() {
    const { running } = state.data;
    return `${running ? note('Locked: server on', 'warn') : ''}<div class="confirm-buttons">`
      + '<button class="mc-button" data-do="plan-close">Not now</button>'
      + `<button class="mc-button primary" data-do="update-go" ${disabledUnless(canChange() && !running)}>`
      + 'Install now</button></div>';
  }

  function waitingList(versions) {
    return (versions || []).map(version => (
      `<p class="manage-note">${sprite('info')}<span>Minecraft ${esc(version.game)}: ${whyItWaits(version)}</span></p>`
    )).join('');
  }

  function whyItWaits({ reason, missing, released }) {
    if (reason === 'mods') return `waits for ${missing.map(esc).join(', ') || '?'}`;
    if (reason === 'failed') return 'failed its test';
    if (reason !== 'age') return 'waits';

    const isAutomatic = state.data?.auto === true && released;
    return isAutomatic
      ? `automatic from ${when((released + WAIT_BEFORE_INSTALLING_S) * 1000)}`
      : 'under 7 days old';
  }

  function open() {
    state.plan = null;
    state.planError = null;
    read();
  }

  async function read() {
    if (!connection.example && !connection.isGranted('mods.edit')) return;

    keepReading(state, await connection.call('/updates'));
    if (screen.isShowing('mods')) screen.draw();
  }

  async function checkNow() {
    if (state.isChecking) return;

    Object.assign(state, { plan: null, planError: null, notice: null, isChecking: true });
    screen.draw();

    const result = await connection.call('/updates/plan');
    state.isChecking = false;
    if (result?.ok) {
      state.plan = result;
      if (state.data) state.data.running = result.running;
    } else {
      state.planError = errorOf(result);
    }
    if (screen.isShowing('mods')) screen.draw();
  }

  async function switchAutomatic() {
    const auto = !state.data.auto;
    state.isSaving = true;
    state.notice = null;
    screen.draw();

    const result = await connection.call('/updates', { auto });
    state.isSaving = false;
    state.notice = result?.ok ? null : refusal(result);
    await read();
  }

  // The plan's `set` names exactly what was shown, so the host can refuse when newer versions came out since.
  function install() {
    const set = state.plan?.set;
    if (!set) return;

    state.plan = null;
    jobs.start({ set }, '/updates', owner);
  }

  const actions = {
    'updates-retry': read,
    'plan-open': checkNow,
    'plan-close': () => { state.plan = null; screen.draw(); },
    'update-go': install,
    'update-auto': switchAutomatic,
  };

  return { state, view, open, read, actions };
}

function switchText(auto) {
  if (auto === null) return '?';
  return auto ? 'ON' : 'OFF';
}

function pastUpdate(update) {
  const changes = changeList(update);
  const details = changes ? `<details><summary>Changes</summary><ul>${changes}</ul></details>` : '';
  return `<li><strong>${shortWhen(update.time)}</strong> ${EVENTS[update.event] || '?'}`
    + `${update.by === 'now' ? ' (Update now)' : ''}${details}</li>`;
}

function changeList({ game, loader, mods }) {
  const lines = mods.map(mod => changeLine(esc(mod.name), mod));
  if (loader.from !== loader.to) lines.unshift(changeLine('Loader', loader));
  if (game.from !== game.to) lines.unshift(changeLine('Minecraft', game));
  return lines.join('');
}

function changeLine(name, { from, to }) {
  return `<li><strong>${name}</strong> ${esc(from ?? '?')} → ${esc(to ?? '?')}</li>`;
}
