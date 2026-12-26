// One player on the players page: their statistics and what the owner may do with them.
import { sprite } from '../pixel.js';
import { head } from '../skins.js';
import { esc, when } from './format.js';

export const ACTIONS = {
  allow: 'Add to allowlist',
  unallow: 'Remove from allowlist',
  op: 'Make operator',
  deop: 'Remove operator',
  kick: 'Kick',
  ban: 'Ban',
  pardon: 'Unban',
};
const DANGEROUS_ACTIONS = ['ban', 'kick'];

/** Shares the players page's `state`: the reading, who is selected and which action waits for its second click. */
export function createPlayerDetail({ connection, state, flagsOf, findPerson }) {
  function view() {
    if (!state.selected) {
      return '<section class="panel player-detail empty-state"><p class="text-muted">No player selected.</p></section>';
    }

    const person = findPerson(state.selected) || { name: state.selected };
    const flags = flagsOf(state.selected);
    const isReadOnly = connection.isReadOnly('players.manage', state.data);
    const canManage = !isReadOnly && connection.can('players.manage');
    return `<section class="panel player-detail">${title(person, flags, isReadOnly)}
      <div class="flag-row">${flagList(flags, isReadOnly)}</div>
      ${statistics(person.stats)}
      ${canManage ? actionButtons(person, flags) : ''}</section>`;
  }

  function actionButtons({ name }, { isOnline, isAllowed, isOperator, isBanned }) {
    const actions = [isAllowed ? 'unallow' : 'allow', isOperator ? 'deop' : 'op'];
    if (isOnline) actions.push('kick');
    actions.push(isBanned ? 'pardon' : 'ban');
    return `<div class="player-actions">${actions.map(action => actionButton(action, name)).join('')}</div>`;
  }

  function actionButton(action, name) {
    const isArmed = state.armed === action;
    const danger = DANGEROUS_ACTIONS.includes(action) ? 'danger' : '';
    const label = isArmed ? `Confirm: ${ACTIONS[action].toLowerCase()}?` : ACTIONS[action];
    return `<button class="mc-button ${danger} ${isArmed ? 'armed' : ''}" data-act="${action}"`
      + ` data-name="${esc(name)}">${label}</button>`;
  }

  return { view };
}

function title({ name, uuid, lastSeen }, { isOnline }, isReadOnly) {
  const uuidLine = `<small class="text-muted uuid">${uuid ? esc(uuid) : 'UUID unknown'}</small>`;
  return `<div class="detail-head"><span class="slot big">${head(name)}</span><div><h2>${esc(name)}</h2>`
    + `<small class="text-muted">${presence(isOnline, isReadOnly, lastSeen)}</small>`
    + `${isReadOnly ? '' : uuidLine}</div></div>`;
}

function presence(isOnline, isReadOnly, lastSeen) {
  if (isOnline) return 'Online now';
  if (isReadOnly) return 'Not online now';
  return `Last joined ${lastSeen ? esc(when(lastSeen)) : '?'}`;
}

function flagList({ isOnline, isAllowed, isOperator, isBanned }, isReadOnly) {
  if (isReadOnly) return flag('Online', isOnline);
  return flag('Online', isOnline)
    + flag('Allowlisted', isAllowed)
    + flag('Operator', isOperator)
    + flag('Banned', isBanned);
}

function flag(label, isOn) {
  return `<span class="flag ${isOn ? 'on' : ''}">${isOn ? sprite('check') : ''}${label}</span>`;
}

function statistics(stats) {
  if (!stats) return '<p class="text-muted">No stats in this world.</p>';
  return [
    '<dl class="stat-grid">',
    statistic('Time played', stats.playHours, ' h'),
    statistic('Deaths', stats.deaths),
    statistic('Mobs killed', stats.mobKills),
    statistic('Players killed', stats.playerKills),
    statistic('Distance', stats.distanceKm, ' km'),
    statistic('Jumps', stats.jumps),
    '</dl>',
  ].join('');
}

// A value the reader did not send is unknown, never 0.
function statistic(label, value, unit = '') {
  return `<div><dt>${label}</dt><dd>${value == null ? '?' : esc(value)}<small>${unit}</small></dd></div>`;
}
