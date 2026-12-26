// The bar with Start, Restart and Stop: a plain answer to "is it on, and what can I press?".
import { EXAMPLE_RANKS } from '../friends.js';
import { site } from '../identity.js';
import { cube, esc, icon, localTime } from './html.js';
import {
  controls, currentState, exampleMode, friends,
  gameVersion, readings, worldName, worldTitle,
} from './state.js';

const POWER_ACTIONS = ['start', 'restart', 'stop'];

const ONLY_EMPTY = 'Your rank can stop it only when nobody is online';

const BUTTONS = {
  start: { picture: 'play', label: 'Start', cls: 'mc-button primary big' },
  restart: { picture: 'refresh', label: 'Restart', cls: friends ? 'mc-button ' : 'mc-button' },
  stop: { picture: 'stop', label: 'Stop', cls: 'mc-button danger' },
};

export function launchbar(state) {
  const [tone, text] = controlGuide(state);
  return [
    '<section class="launchbar" aria-label="Server controls">',
    `<div class="launch-world">${cube('launch-cube')}<span><strong>${worldTitle()}</strong>`,
    `<small>${esc(site.loader)} ${gameVersion()} · ${state.short}</small></span></div>`,
    `<p class="disconnected control-feedback guide-${tone}" role="status">${icon('info')}${esc(text)}</p>`,
    `<div class="control-buttons">${shownActions().map(action => powerButton(action, state)).join('')}</div></section>`,
  ].join('');
}

function shownActions() {
  return friends ? friendsActions() : POWER_ACTIONS;
}

// Friends see only the buttons their rank could ever use (visitors see all three, locked, so they know what
// logging in gives).
function friendsActions() {
  if (!friends.me()) return POWER_ACTIONS;
  const isAllowed = {
    start: friends.has('server.start'),
    restart: friends.has('server.restart'),
    stop: friends.has('server.stop.empty') || friends.has('server.stop.players'),
  };
  return POWER_ACTIONS.filter(action => isAllowed[action]);
}

function powerButton(action, state) {
  const { picture, label, cls } = BUTTONS[action];
  const reason = lockedReason(action, state);
  const locked = reason ? `disabled title="${esc(reason)}"` : '';
  return `<button id="control-${action}" class="${cls}" ${locked}>${icon(picture)} ${label}</button>`;
}

// Why a button can't be pressed now; empty when it can.
function lockedReason(action, state) {
  if (exampleMode) return 'Example data';
  const mode = controls.mode();
  if (mode === 'busy') return 'A command is running';
  if (mode === 'locked') return 'Locked until the last command is reviewed';
  if (mode !== 'ready') return 'Controls not connected';
  if (controls.can(action, state)) return '';
  return friends ? friendsRefusal(action, state) : ownerRefusal(action);
}

function friendsRefusal(action, state) {
  if (action === 'start') {
    return ['running', 'starting'].includes(state.id) ? 'Already on' : 'Wait for the current action';
  }
  if (state.id !== 'running') return 'The server is not on';
  if (action === 'stop' && !friends.has('server.stop.players')) return ONLY_EMPTY;
  return 'Not allowed';
}

function ownerRefusal(action) {
  if (action === 'start') return 'Start needs a fresh Stopped reading';
  return `${BUTTONS[action].label} needs a fresh Running reading`;
}

/** Returns [tone, text], from the measured state and the controls. */
function controlGuide(state) {
  if (exampleMode) return ['muted', exampleGuide()];
  const mode = controls.mode();
  if (friends && mode === 'readonly') return ['muted', 'Not logged in'];
  if (friends && !friendsActions().length) return ['muted', 'No server controls for your rank'];
  if (mode === 'busy') return ['info', controls.message()];
  if (friends && controls.failure()) return ['warn', controls.failure()];
  if (mode === 'locked') return ['warn', lockedGuide(state)];
  if (mode === 'readonly') return ['muted', controls.message()];
  if (!readings.snapshot) return ['info', 'Checking the server…'];
  return stateGuide(state);
}

function exampleGuide() {
  if (!friends) return 'Example data. Controls are not connected.';
  return `Example data · ${EXAMPLE_RANKS[friends.exampleRank()].label}. Nothing is sent.`;
}

function lockedGuide(state) {
  const reason = controls.message().replace(/\.$/, '');
  return `Buttons locked: ${reason}. The server reads ${state.short.toLowerCase()}${checkedAt()}.`;
}

function stateGuide(state) {
  switch (state.id) {
    case 'unavailable': return ['warn', `No current reading${lastReadAt()}`];
    case 'stopped': return ['ok', `Off${checkedAt()}`];
    case 'running': return ['ok', `On${playerCount(state)}${checkedAt()}`];
    case 'generating': return ['ok', `Pre-generating the world${checkedAt()}`];
    case 'starting': return ['info', `Starting${checkedAt()}`];
    default: return ['muted', `The server reads ${state.short.toLowerCase()}${checkedAt()}.`];
  }
}

function checkedAt() {
  const observedAt = readings.snapshot?.observedAt;
  return observedAt ? ` · checked ${localTime(observedAt)}` : '';
}

function lastReadAt() {
  const last = readings.snapshot.lastSuccessAt || readings.snapshot.observedAt;
  return last ? ` · last ${localTime(last)}` : '';
}

function playerCount({ online }) {
  if (online == null) return '';
  return ` · ${online} ${online === 1 ? 'player' : 'players'}`;
}

/** A click on one of the buttons: asks first, then sends the command. */
export function pressPowerButton(event) {
  const action = event.target.closest('[id^=control-]')?.id.replace('control-', '');
  if (exampleMode || !POWER_ACTIONS.includes(action) || !controls.can(action, currentState())) return;

  const question = friends ? friendsQuestion(action, currentState()) : ownerQuestion(action, currentState());
  // Read again after the answer: the server may have changed while the question was open.
  if (window.confirm(question)) void controls.request(action, currentState());
}

function friendsQuestion(action, { online }) {
  const question = `${BUTTONS[action].label} ${worldName()}?`;
  if (action === 'start' || !online) return question;
  return `${question} ${online} ${online === 1 ? 'player is' : 'players are'} online, 60-second warning.`;
}

function ownerQuestion(action, state) {
  const question = `${BUTTONS[action].label} ${worldName()}?`;
  if (action === 'start') return question;
  const generation = state.id === 'generating' ? ' and world generation will be interrupted' : '';
  return `${question} Connected players will be disconnected${generation}.`;
}
