// The server.properties keys that the settings page can edit, and how each is shown and checked.
// It is a short list on purpose, and the host checks every value again. Everything else stays in the full file editor.
// pvp, spawn-monsters and allow-nether left server.properties in 26.x: they are the game rules pvp, spawn_monsters
// and allow_entering_nether_using_portals now.
import { esc } from './format.js';
import { disabledUnless } from './parts.js';

export const LISTING_GROUP = 'Server list';
const DIFFICULTIES = ['peaceful', 'easy', 'normal', 'hard'];
const GAME_MODES = ['survival', 'creative', 'adventure', 'spectator'];
const LONGEST_TEXT = 150;

export const GROUPS = [
  {
    title: 'Gameplay',
    fields: [
      { key: 'difficulty', label: 'Difficulty', type: 'choice', options: DIFFICULTIES },
      { key: 'gamemode', label: 'Game mode', type: 'choice', options: GAME_MODES },
      { key: 'hardcore', label: 'Hardcore', type: 'switch' },
      { key: 'allow-flight', label: 'Allow flight', type: 'switch' },
      { key: 'force-gamemode', label: 'Force game mode on join', type: 'switch' },
    ],
  },
  {
    title: 'World',
    fields: [
      { key: 'view-distance', label: 'View distance', type: 'number', min: 3, max: 32, unit: 'chunks' },
      { key: 'simulation-distance', label: 'Simulation distance', type: 'number', min: 3, max: 32, unit: 'chunks' },
      { key: 'spawn-protection', label: 'Spawn protection', type: 'number', min: 0, max: 64, unit: 'blocks' },
      { key: 'max-world-size', label: 'World border radius', type: 'number', min: 1, max: 29999984, unit: 'blocks' },
      { key: 'generate-structures', label: 'Generate structures', type: 'switch' },
    ],
  },
  {
    title: 'Players',
    fields: [
      { key: 'max-players', label: 'Player slots', type: 'number', min: 1, max: 200 },
      {
        key: 'player-idle-timeout',
        label: 'Kick idle players after',
        type: 'number',
        min: 0,
        max: 1440,
        unit: 'minutes · 0 = never',
      },
      { key: 'white-list', label: 'Allowlist', type: 'switch' },
      { key: 'enforce-whitelist', label: 'Kick players not on the allowlist', type: 'switch' },
      { key: 'online-mode', label: 'Verify Minecraft accounts', type: 'switch' },
    ],
  },
  {
    title: LISTING_GROUP,
    fields: [{ key: 'motd', label: 'Server description (MOTD)', type: 'text' }],
  },
];

const FIELDS = new Map(GROUPS.flatMap(group => group.fields).map(field => [field.key, field]));

export function isEditable(key) {
  return FIELDS.has(key);
}

/** What is wrong with a value, or nothing when it can be sent. */
export function problemWith(key, value) {
  const { type, label, min, max } = FIELDS.get(key);
  if (type === 'number') {
    const isFine = /^\d{1,8}$/.test(value) && Number(value) >= min && Number(value) <= max;
    return isFine ? '' : `${label}: ${min} to ${max}.`;
  }
  if (type === 'text') {
    const isFine = value.length <= LONGEST_TEXT && !/[\x00-\x1f\x7f]/.test(value);
    return isFine ? '' : `${label}: up to ${LONGEST_TEXT} characters.`;
  }
  return '';
}

/** Friends read values as text: nothing on their page looks pressable unless it is. */
export function readOnlyRow({ type, label, unit }, value) {
  const isOn = type === 'switch' && value === 'true';
  return `<div class="set-row ${type === 'text' ? 'wide' : ''}">`
    + `<span class="set-label">${label}${unitText(unit)}</span>`
    + `<span class="set-value ${isOn ? 'on' : ''}">${esc(shownValue(type, value))}</span></div>`;
}

export function editRow(field, value, { isChanged, isAllowed }) {
  const { key, type, label, unit } = field;
  return `<div class="set-row ${isChanged ? 'changed' : ''} ${type === 'text' ? 'wide' : ''}" data-row="${key}">`
    + `<label for="set-${key}">${label}${unitText(unit)}</label>`
    + `${CONTROLS[type](field, value, disabledUnless(isAllowed))}</div>`;
}

const CONTROLS = { switch: switchControl, text: textControl, choice: choiceControl, number: numberControl };

function switchControl({ key }, value, off) {
  const isOn = value === 'true';
  return `<button type="button" id="set-${key}" class="mc-button small toggle ${isOn ? 'on' : ''}"`
    + ` data-toggle="${key}" aria-pressed="${isOn}" ${off}>${isOn ? 'ON' : 'OFF'}</button>`;
}

function textControl({ key }, value, off) {
  return `<input id="set-${key}" class="set-text" data-set="${key}" maxlength="${LONGEST_TEXT}"`
    + ` value="${esc(value)}" spellcheck="false" ${off}>`;
}

// A value that is not one of ours is offered too, so opening the page never changes it.
function choiceControl({ key, options }, value, off) {
  const offered = options.includes(value) ? options : [value, ...options];
  const choices = offered.map(option => (
    `<option value="${esc(option)}" ${option === value ? 'selected' : ''}>${esc(option)}</option>`
  )).join('');
  return `<select id="set-${key}" data-set="${key}" ${off}>${choices}</select>`;
}

function numberControl({ key, min, max }, value, off) {
  return `<input id="set-${key}" class="set-number" data-set="${key}" type="number" inputmode="numeric"`
    + ` min="${min}" max="${max}" step="1" value="${esc(value)}" ${off}>`;
}

function shownValue(type, value) {
  if (type === 'switch' && value === 'true') return 'ON';
  if (type === 'switch' && value === 'false') return 'OFF';
  return value || '?';
}

function unitText(unit) {
  return unit ? `<small>${unit}</small>` : '';
}
