// Owner data pages: console, players, files, mods, backups and settings, read from
// the host through the private owner service. Everything shown from the server is escaped. Example mode uses labelled
// samples and never writes. Without the owner service the pages say where they work.
// Each page is a file in manage/; this one creates them, opens the right one and passes on what a visitor does.
import { createBackups } from './manage/backups.js';
import { createConnection } from './manage/connection.js';
import { createConsole } from './manage/console.js';
import { createFiles } from './manage/files.js';
import { createJobs } from './manage/jobs.js';
import { createLeaderboard } from './manage/leaderboard.js';
import { createMods } from './manage/mods.js';
import { loading } from './manage/parts.js';
import { createPlayers } from './manage/players.js';
import { createRules } from './manage/rules.js';
import { createScreen } from './manage/screen.js';
import { createSettings } from './manage/settings.js';
import { createWorlds } from './manage/worlds.js';
import { setKnown } from './skins.js';

export { SAMPLE } from './manage/samples.js';

export const MANAGED = Object.freeze(['players', 'leaderboard', 'console', 'files', 'mods', 'backups', 'settings']);

/** `source` is only given on the public site; see manage/connection.js. */
export function createManage({
  source = null,
  token,
  example,
  online,
  link,
  onTask = () => {},
  onWorlds = () => {},
  activeRow = () => '',
  openLink = () => '#/servers',
}) {
  const connection = createConnection({ source, token, example });
  const screen = createScreen(name => pages[name].view());
  const jobs = createJobs({ connection, screen, onTask });

  const players = createPlayers({ connection, screen, online });
  const leaderboard = createLeaderboard({ connection, screen });
  const files = createFiles({ connection, screen, link, onTask });
  const mods = createMods({ connection, screen, jobs });
  const backups = createBackups({ connection, screen, jobs });
  const rules = createRules({ connection, screen });
  const settings = createSettings({ connection, screen, files, rules });
  const worlds = createWorlds({ connection, screen, activeRow, openLink, onWorlds, onSwitched: forgetWorldReadings });
  const serverConsole = createConsole({
    connection,
    screen,
    rules,
    playerNames: players.knownNames,
    onlineNames: () => online() || [],
    reopen: openAgain,
  });

  const pages = { worlds, leaderboard, console: serverConsole, players, files, mods, backups, settings };
  const listeners = { click: onClick, submit: onSubmit, input: onInput, keydown: onKey, change: onChange };
  let access = source?.access();
  let worldsReading = null;

  function mount(name, container) {
    leave();
    connection.forgetRefusal();
    screen.open(name, container);
    for (const [event, listener] of Object.entries(listeners)) container.addEventListener(event, listener);

    screen.draw();
    pages[name].open();
    jobs.resume(name === 'mods' ? mods : backups);
  }

  function leave() {
    serverConsole.close();
    const element = screen.element();
    screen.close();
    if (!element) return;
    for (const [event, listener] of Object.entries(listeners)) element.removeEventListener(event, listener);
  }

  function openAgain() {
    mount(screen.page(), screen.element());
  }

  function onClick(event) {
    const button = event.target.closest('button');
    if (button && !button.disabled) openPage().onClick(button.dataset, button);
  }

  function onSubmit(event) {
    event.preventDefault();
    openPage().onSubmit?.(event.target);
  }

  function onInput(event) {
    openPage().onInput?.(event.target);
  }

  function onKey(event) {
    openPage().onKey?.(event);
  }

  // Only file fields count here. Emptying the field lets the same file be chosen again.
  function onChange(event) {
    const field = event.target;
    if (field.type !== 'file' || !field.files?.length) return;

    const file = field.files[0];
    field.value = '';
    openPage().onChange?.(field, file);
  }

  function openPage() {
    return pages[screen.page()];
  }

  // Another world has other players, records, settings, backups and files.
  function forgetWorldReadings() {
    for (const page of [players, leaderboard, settings, backups, files]) page.state.data = null;
  }

  function forgetErrors() {
    const states = [...Object.values(pages).map(page => page.state), mods.updatesState, rules.state];
    for (const state of states) state.error = null;
  }

  function loadWorlds() {
    const canAsk = example || connection.isFriendsSite || token();
    if (!canAsk || worlds.state.data || worldsReading) return;
    worldsReading = worlds.read().finally(() => { worldsReading = null; });
  }

  // Everyone who has joined, with skins, and their tamed pets, for the menu heads and the animated world.
  // Owner session only; null means unknown, never "nobody".
  async function people() {
    const canAsk = example || connection.isFriendsSite || token();
    if (!canAsk) return { players: null, pets: null };

    const [skins, pets] = await Promise.all([connection.call('/skins'), connection.call('/pets')]);
    if (skins?.ok) setKnown(skins.players);
    return {
      players: skins?.ok ? skins.players : null,
      pets: pets?.ok && Array.isArray(pets.pets) ? pets.pets : null,
    };
  }

  // Status changes (server on/off, players online) only redraw pages that show them.
  function statusChanged() {
    if (accessChanged()) {
      worlds.state.data = null;
      loadWorlds();
      if (screen.page() && !dirty()) return reloadPage();
    }
    // The owner session arrives after the first paint: reload pages that were refused.
    if (screen.page() && connection.wasRefused() && token()) return reloadPage();

    if (screen.isShowing('players') && players.state.data) screen.draw();
    if (screen.isShowing('settings') && rules.state.data) rules.read();
  }

  // Public site: a login, a rank change or the host waking swaps the public copy for the live page, or back.
  function accessChanged() {
    if (!source || access === source.access()) return false;
    access = source.access();
    return true;
  }

  function reloadPage() {
    forgetErrors();
    openAgain();
  }

  /** Whether leaving the page would lose something: unsaved text or settings, or an upload. */
  function dirty() {
    return (screen.isShowing('files') && files.hasUnsavedText())
      || files.uploads.isUploading()
      || (screen.isShowing('settings') && settings.hasUnsavedChanges());
  }

  return {
    view: emptyPage,
    mount,
    leave,
    playersTab: players.openTab,
    activeWorld: worlds.activeWorld,
    worldCount: () => worlds.state.data?.worlds.length ?? null,
    people,
    worldsHTML: worlds.view,
    loadWorlds,
    statusChanged,
    dirty,
  };
}

function emptyPage(name) {
  return `<div id="manage" class="manage" data-section="${name}">${loading('Connecting to the host…')}</div>`;
}
