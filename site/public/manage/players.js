// The players page: who is online, the server's lists, and what may be done with one player.
import { head, known } from '../skins.js';
import { esc, shortWhen } from './format.js';
import { refusal } from './messages.js';
import { disabledUnless, failure, heading, loading, noticeNote } from './parts.js';
import { createPlayerDetail, ACTIONS } from './player-detail.js';
import { readPage } from './reading.js';

const TABS = [
  { id: 'online', label: 'Online' },
  { id: 'allowlist', label: 'Allowlist' },
  { id: 'banned', label: 'Banned' },
  { id: 'ops', label: 'Operators' },
  { id: 'everyone', label: 'Everyone' },
];
// Friends see who is online (with a rank) and everyone with stats; the server's lists stay private.
const PUBLIC_TABS = ['online', 'everyone'];

const NEED_SECOND_CLICK = ['ban', 'kick', 'op', 'unallow', 'allowlist-off'];
const SECOND_CLICK_MS = 4000;
const CONSOLE_CHANGE_MS = 900;   // the server needs a moment to write its lists after a console command

const ONLINE_BADGE = '<span class="badge green"><span class="dot"></span>Online</span>';

/** `online` gives the names from the public status, or null while they are unknown. */
export function createPlayers({ connection, screen, online }) {
  const state = { data: null, error: null, tab: 'everyone', selected: null, notice: null, armed: null };
  const detail = createPlayerDetail({ connection, state, flagsOf, findPerson });

  function view() {
    if (state.error === 'OWNER_ONLY' && !state.data) return publicView();
    if (state.error && !state.data) return failure(state.error, 'players-retry');
    if (!state.data) return loading('Reading the player lists…');

    const live = state.data.running ? 'LIVE · SERVER ON' : 'LIVE · SERVER OFF';
    const names = namesByTab();
    return `<div class="players-layout"><section class="panel">${heading('People in your world', connection.tag(live, state))}
      <div class="tabs" role="tablist" aria-label="Player lists">${tabButtons(names)}</div>
      <div class="player-list" id="player-list" role="tabpanel">${playerList(names[state.tab] || [])}</div>
      ${isReadOnly() ? '' : ownerForms()}
      ${noticeNote(state.notice)}</section>
      ${detail.view()}</div>`;
  }

  // Visitors without owner access still see who is online from the public status reading.
  function publicView() {
    const names = online();
    const live = names == null ? 'STATUS UNKNOWN' : 'LIVE STATUS';
    const list = names?.length
      ? names.map(name => publicRow(String(name))).join('')
      : `<p class="text-muted list-empty">${nobodyOnline()}</p>`;
    return `<section class="panel">${heading('Players', connection.tag(live))}
        <div class="player-list" id="player-list">${list}</div>
        <div class="editor-bar"><button class="mc-button" disabled title="Owner panel only">Manage</button></div>
</section>`;
  }

  function nobodyOnline() {
    return online() == null ? 'Online players are unknown right now.' : 'Nobody is online.';
  }

  function isReadOnly() {
    return connection.isReadOnly('players.manage', state.data);
  }

  function namesByTab() {
    const { people, allowlist, ops, banned } = state.data;
    return {
      everyone: people.map(person => person.name),
      online: onlineNames(),
      allowlist: allowlist.map(entry => entry.name),
      ops: ops.map(entry => entry.name),
      banned: banned.map(entry => entry.name),
    };
  }

  function onlineNames() {
    return (online() || []).map(String);
  }

  function tabButtons(names) {
    const tabs = isReadOnly() ? TABS.filter(tab => PUBLIC_TABS.includes(tab.id)) : TABS;
    return tabs.map(({ id, label }) => {
      const isOpen = state.tab === id;
      const count = id === 'online' && online() == null ? '?' : names[id].length;
      return `<button role="tab" id="tab-${id}" aria-controls="player-list" tabindex="${isOpen ? 0 : -1}"`
        + ` aria-selected="${isOpen}" data-tab="${id}" class="mc-button ${isOpen ? 'selected' : ''}">`
        + `${label}<span class="tab-count">${count}</span></button>`;
    }).join('');
  }

  function playerList(names) {
    if (names.length) return names.map(playerRow).join('');
    return `<p class="text-muted list-empty">${emptyListText()}</p>`;
  }

  function emptyListText() {
    if (state.tab === 'online') return nobodyOnline();
    return isReadOnly() ? 'Nobody has stats in this world yet.' : 'Nobody in this list.';
  }

  function playerRow(name) {
    const flags = flagsOf(name);
    const facts = [
      presence(name, flags),
      flags.isAllowed && 'Allowlisted',
      flags.isOperator && 'Operator',
      flags.isBanned && 'Banned',
    ].filter(Boolean).join(' · ');
    return `<button class="player-row ${state.selected === name ? 'selected' : ''}" data-player="${esc(name)}">`
      + `<span class="slot">${head(name)}</span>`
      + `<span><strong>${esc(name)}</strong><small>${facts}</small></span>${badge(flags)}</button>`;
  }

  function presence(name, { isOnline }) {
    if (isOnline) return 'Online';
    return isReadOnly() ? 'Has stats in this world' : `Last joined ${lastJoined(name)}`;
  }

  // usercache.json gives each player's last join.
  function lastJoined(name) {
    const person = findPerson(name) || known().find(isNamed(name));
    return person?.lastSeen ? shortWhen(person.lastSeen) : '?';
  }

  function findPerson(name) {
    return state.data?.people.find(isNamed(name));
  }

  function flagsOf(name) {
    const isIn = list => (state.data?.[list] || []).some(entry => isSameName(entry.name, name));
    return {
      isOnline: (online() || []).some(onlineName => isSameName(onlineName, name)),
      isAllowed: isIn('allowlist'),
      isOperator: isIn('ops'),
      isBanned: isIn('banned'),
    };
  }

  function ownerForms() {
    const canManage = connection.can('players.manage');
    const off = disabledUnless(canManage);
    const isOn = state.data.allowlistOn;
    const allowlistButton = `<button class="mc-button small" data-act="${isOn ? 'allowlist-off' : 'allowlist-on'}">`
      + `${isOn ? 'Turn off' : 'Turn on'}</button>`;
    const nameField = '<input id="new-player" maxlength="16" pattern="[A-Za-z0-9_]{3,16}"'
      + ` placeholder="Minecraft name" spellcheck="false" ${off}>`;
    const addForm = '<form class="add-player" id="add-player" autocomplete="off">'
      + '<label for="new-player">Add a player to the allowlist</label>'
      + `<span>${nameField}<button class="mc-button" ${off}>Add</button></span></form>`;
    return `${addForm}
      <div class="allowlist-switch"><span>Allowlist: ${isOn ? 'ON' : 'OFF'}</span>${canManage ? allowlistButton : ''}</div>`;
  }

  function read() {
    return readPage('players', state, { connection, screen });
  }

  async function act(action, name) {
    if (NEED_SECOND_CLICK.includes(action) && state.armed !== action) return arm(action);

    state.armed = null;
    state.notice = { tone: 'info', text: 'Working…' };
    screen.draw();

    const isForEveryone = action.startsWith('allowlist-');
    const result = await connection.call('/players', isForEveryone ? { action } : { action, name });
    state.notice = result?.ok ? { tone: 'ok', text: doneText(action, name, result) } : refusal(result);
    setTimeout(read, result?.via === 'console' ? CONSOLE_CHANGE_MS : 0);
  }

  function arm(action) {
    state.armed = action;
    screen.draw();
    setTimeout(() => {
      if (state.armed !== action) return;
      state.armed = null;
      if (screen.isShowing('players')) screen.draw();
    }, SECOND_CLICK_MS);
  }

  function onClick({ tab, player, act: action, name, do: command }) {
    if (tab) {
      state.tab = tab;
      screen.draw();
    } else if (player) {
      state.selected = player;
      state.armed = null;
      screen.draw();
    } else if (action) {
      act(action, name);
    } else if (command === 'players-retry') {
      read();
    }
  }

  function onSubmit() {
    const name = screen.find('#new-player').value.trim();
    if (/^[A-Za-z0-9_]{3,16}$/.test(name)) {
      state.selected = name;
      act('allow', name);
    } else {
      state.notice = { tone: 'warn', text: 'Minecraft names are 3 to 16 letters, numbers or underscores.' };
      screen.draw();
    }
  }

  function onKey(event) {
    if (!event.target.closest?.('[data-tab]')) return;

    const place = TABS.findIndex(tab => tab.id === state.tab);
    const last = TABS.length - 1;
    const places = {
      ArrowRight: place === last ? 0 : place + 1,
      ArrowLeft: place === 0 ? last : place - 1,
      Home: 0,
      End: last,
    };
    const next = TABS[places[event.key]];
    if (!next) return;

    event.preventDefault();
    state.tab = next.id;
    screen.draw();
    screen.find(`#tab-${next.id}`)?.focus();
  }

  /** Everyone the panel has heard of, for the guesses while typing a command. */
  function knownNames() {
    const namesOf = people => people.map(person => person.name);
    return [...new Set([...namesOf(known()), ...onlineNames(), ...namesOf(state.data?.people || [])])];
  }

  return {
    state,
    view,
    open: read,
    onClick,
    onSubmit,
    onKey,
    knownNames,
    openTab: tab => { state.tab = tab; },
  };
}

function badge({ isOnline, isBanned }) {
  if (isOnline) return ONLINE_BADGE;
  return isBanned ? '<span class="badge muted">Banned</span>' : '';
}

function publicRow(name) {
  return `<div class="player-row static"><span class="slot">${head(name)}</span>`
    + `<span><strong>${esc(name)}</strong><small>Online</small></span>${ONLINE_BADGE}</div>`;
}

function doneText(action, name, { via }) {
  const applies = via === 'file' ? ' (applies at the next start)' : '';
  if (action.startsWith('allowlist-')) return `Allowlist turned ${action.endsWith('on') ? 'on' : 'off'}${applies}.`;
  return `${ACTIONS[action]}: ${name}${applies}.`;
}

function isNamed(name) {
  return person => isSameName(person.name, name);
}

function isSameName(one, other) {
  return String(one).toLowerCase() === other.toLowerCase();
}
