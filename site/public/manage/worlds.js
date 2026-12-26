// The list of worlds on the servers page: adding one and switching to another.
// "Add server" makes another world in the same container; one world runs at a time and
// switching needs the server off.
import { sprite } from '../pixel.js';
import { failed } from './connection.js';
import { esc } from './format.js';
import { message, refusal } from './messages.js';
import { keepReading } from './reading.js';

const GAME_MODES = ['survival', 'creative', 'adventure', 'spectator'];
const DIFFICULTIES = ['peaceful', 'easy', 'normal', 'hard'];

const TITLE = /^[A-Za-z0-9][A-Za-z0-9 _.'-]{0,31}$/;
const FOLDER = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const SEED = /^-?[A-Za-z0-9_ ]{0,32}$/;
const LONGEST_FOLDER = 32;

const WORLD_CUBE = '<span class="row-icon ghost"><span class="cube3d row-cube" aria-hidden="true">'
  + '<i></i><i></i><i></i><i></i><i></i><i></i></span></span>';

/**
 * `activeRow` gives the row of the running world and `openLink` the address behind "Open server". `onWorlds` is told
 * when the active world's title changed, `onSwitched` when another world became the active one.
 */
export function createWorlds({ connection, screen, activeRow, openLink, onWorlds, onSwitched }) {
  const state = { data: null, error: null, notice: null, isAdding: false, isCreating: false, armed: null };

  function view() {
    const worlds = state.data?.worlds || [];
    const count = worlds.length || 1;
    const others = worlds.filter(world => !world.active);
    return '<section class="server-list" aria-label="Your servers"><div class="list-head"><h2>Your servers</h2>'
      + `<span>${count} world${count === 1 ? '' : 's'}</span></div>${activeRow()}${others.map(worldRow).join('')}</section>`
      + `${noticeLine()}${state.isAdding ? addWorldBox() : ''}<div class="picker-actions">`
      + `<a class="mc-button primary big" href="${openLink()}">Open server ${sprite('arrow')}</a>${addButton()}</div>`;
  }

  // A saved world that is not running: a dimmed row in the server list, like Minecraft's multiplayer screen.
  function worldRow(world) {
    return `<div class="server-row world-off">${WORLD_CUBE}<span class="row-main"><strong>${esc(world.title)}</strong>`
      + `<span class="motd off">${world.generated ? 'Saved world' : 'Not started yet'}</span>`
      + `<span class="row-meta">${esc(worldFacts(world))}</span></span>`
      + `<span class="row-right world-tools">${switchButtons(world.name)}</span></div>`;
  }

  function switchButtons(name) {
    if (!connection.can('worlds.manage')) return '';
    if (state.armed === name) {
      return '<button class="mc-button primary small armed" data-do="world-go">Switch now?</button>'
        + '<button class="mc-button small" data-do="world-cancel">Cancel</button>';
    }
    const off = state.data.running ? 'disabled title="Stop the server first"' : '';
    return `<button class="mc-button small" data-world="${esc(name)}" ${off}>Switch to this world</button>`;
  }

  function noticeLine() {
    const { text, tone } = state.notice || {};
    const shown = text || readingProblem();
    return shown ? `<p class="world-notice ${tone || 'warn'}" role="status">${esc(shown)}</p>` : '';
  }

  function readingProblem() {
    const isWorthSaying = state.error && state.error !== 'OWNER_ONLY' && !state.data;
    return isWorthSaying ? message(state.error) : '';
  }

  function addButton() {
    const canAdd = connection.can('worlds.manage') || connection.example;
    if (!state.data || connection.isReadOnly('worlds.manage', state.data) || !canAdd) return '';
    return `<button class="mc-button big" data-do="world-form-open" ${state.isAdding ? 'disabled' : ''}>Add world</button>`;
  }

  function addWorldBox() {
    return '<section class="server-list world-form-box" aria-label="Add world"><div class="list-head">'
      + `<h2>Add world</h2><span>Generated on its first start</span></div>${worldForm(state.isCreating)}</section>`;
  }

  function open() {
    return readAndDraw();
  }

  async function readAndDraw() {
    await read();
    if (screen.isShowing('worlds')) screen.draw();
  }

  async function read() {
    const result = await connection.call('/worlds');
    const titleBefore = activeWorld()?.title;
    keepReading(state, result);
    if (activeWorld()?.title !== titleBefore) onWorlds();
  }

  function activeWorld() {
    return state.data?.worlds.find(world => world.active) || null;
  }

  async function create() {
    const world = readForm(screen.element());
    if (!TITLE.test(world.title) || !FOLDER.test(world.name) || !SEED.test(world.seed)) {
      state.notice = refusal(failed('INVALID_WORLD'));
      return screen.draw();
    }

    state.isCreating = true;
    state.notice = { tone: 'info', text: 'Creating…' };
    screen.draw();

    const result = await connection.call('/worlds', world);
    state.isCreating = false;
    if (result?.ok) {
      state.isAdding = false;
      state.notice = { tone: 'ok', text: createdText(world.title) };
      await read();
    } else {
      state.notice = refusal(result);
    }
    screen.draw();
  }

  async function switchTo(name) {
    const title = state.data.worlds.find(world => world.name === name)?.title || name;
    state.notice = { tone: 'info', text: 'Switching…' };
    screen.draw();

    const result = await connection.call('/worlds', { name });
    if (result?.ok) {
      state.notice = { tone: 'ok', text: `${title} is now the active world.` };
      await read();
      onSwitched();
    } else {
      state.notice = refusal(result);
    }
    screen.draw();
  }

  function openForm() {
    state.isAdding = true;
    state.notice = null;
    screen.draw();
    screen.find('#world-title')?.focus();
  }

  function askToSwitch(name) {
    state.armed = name;
    state.notice = null;
    screen.draw();
  }

  function confirmSwitch() {
    const name = state.armed;
    state.armed = null;
    switchTo(name);
  }

  const actions = {
    'world-form-open': openForm,
    'world-form-cancel': () => { state.isAdding = false; screen.draw(); },
    'world-go': confirmSwitch,
    'world-cancel': () => { state.armed = null; screen.draw(); },
  };

  function onClick({ world, do: action }) {
    if (world) askToSwitch(world);
    else actions[action]?.();
  }

  // The folder follows the title until somebody writes in the folder field.
  function onInput(field) {
    if (field.id === 'world-name') field.dataset.touched = '1';
    if (field.id !== 'world-title') return;

    const folder = screen.find('#world-name');
    if (folder && !folder.dataset.touched) folder.value = folderName(field.value);
  }

  return { state, view, open, read: readAndDraw, activeWorld, onClick, onSubmit: create, onInput };
}

function worldFacts(world) {
  const seed = world['level-seed'];
  return [
    world.gamemode && `${world.gamemode} mode`,
    world.difficulty,
    world.hardcore === 'true' && 'hardcore',
    seed && `seed ${seed}`,
    `folder ${world.name}`,
  ].filter(Boolean).join(' · ');
}

function worldForm(isCreating) {
  const name = '<input id="world-title" maxlength="32" required placeholder="Creative" spellcheck="false">';
  const folder = '<input id="world-name" maxlength="32" required pattern="[a-z0-9][a-z0-9_\\-]{1,31}"'
    + ' placeholder="creative" spellcheck="false">';
  const seed = '<input id="world-seed" maxlength="32" placeholder="random" spellcheck="false">';
  const cancelButton = '<button class="mc-button" type="button" data-do="world-form-cancel">Cancel</button>';
  const createButton = `<button class="mc-button primary" ${isCreating ? 'disabled' : ''}>Create world</button>`;
  return `<form class="world-form" id="world-form" autocomplete="off">
      <label for="world-title">Name${name}</label>
      <label for="world-name">Folder${folder}</label>
      <label for="world-seed">Seed <small>optional</small>${seed}</label>
      <label for="world-mode">Game mode${choice('world-mode', GAME_MODES, 'survival')}</label>
      <label for="world-difficulty">Difficulty${choice('world-difficulty', DIFFICULTIES, 'normal')}</label>
      <label class="check" for="world-hardcore"><input type="checkbox" id="world-hardcore"> Hardcore</label>
      <span class="form-buttons">${cancelButton}${createButton}</span></form>`;
}

function choice(id, options, chosen) {
  const list = options.map(option => `<option ${option === chosen ? 'selected' : ''}>${option}</option>`);
  return `<select id="${id}">${list.join('')}</select>`;
}

function readForm(element) {
  const valueOf = id => element.querySelector(`#${id}`).value.trim();
  return {
    title: valueOf('world-title'),
    name: valueOf('world-name'),
    seed: valueOf('world-seed'),
    gamemode: valueOf('world-mode'),
    difficulty: valueOf('world-difficulty'),
    hardcore: element.querySelector('#world-hardcore').checked ? 'true' : 'false',
  };
}

function createdText(title) {
  return `Created ${title}. Stop the server, then switch to it; it is generated on its first start.`;
}

function folderName(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, LONGEST_FOLDER);
}
