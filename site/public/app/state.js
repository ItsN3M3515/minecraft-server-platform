// What the page knows right now: who is looking, what the host last reported, and which world runs.
// Every part of the page reads it here, so they all say the same.
import { server, scenarioFor, mockPlayers, owner } from '../model.js';
import { statusView } from '../status.js';
import { createControls } from '../controls.js';
import { createManage } from '../manage.js';
import { seed } from '../skins.js';
import { ownerSkin } from '../identity.js';
import { friendsSite, createFriends } from '../friends.js';
import { esc, routeLink } from './html.js';

export const exampleMode = new URLSearchParams(location.search).get('mode') === 'example';

export const readings = {
  scenario: firstScenario(), // example mode only: the state being shown
  snapshot: null,            // the last answer about the server; null until the first one
  isAsking: false,
  facts: null,               // friends' site only: the world's totals
};

function firstScenario() {
  if (!exampleMode) return 'unavailable';
  return friendsSite ? 'running' : 'generating';
}

// Real skins by player name (skins.js). The owner's bundled skin shows at once; everyone else's arrives from the host.
// Anyone without a custom skin keeps a drawn sample face.
if (ownerSkin) seed(owner.name, ownerSkin);

// The drawing files import this one, so app.js hands their functions over instead of an import circle.
const page = { update: null, draw: null, refreshAfterCommand: null, worldRow: null };

export function connectPage(functions) {
  Object.assign(page, functions);
}

export function updatePage() {
  page.update();
}

// Friends' site: the same panel, fed by the friends' Worker, with site ranks.
export const friends = friendsSite ? createFriends({ example: exampleMode, onChange: updatePage }) : null;

export const controls = friends ? friends.controls : createControls({
  onChange: updatePage,
  onSettled: () => page.refreshAfterCommand(),
});
friends?.setStateView(() => currentState());

// Owner data pages: console, players, files, mods, backups, settings.
export const manage = createManage({
  source: friends,
  token: () => controls.token(),
  example: exampleMode,
  online: namesOnline,
  link: routeLink,
  onWorlds: () => page.draw(),
  activeRow: () => page.worldRow(currentState()),
  openLink: () => routeLink('overview'),
});

export function currentState() {
  if (exampleMode) return { ...scenarioFor(readings.scenario), maxPlayers: 20, heapMax: '6' };
  return statusView(readings.snapshot);
}

// Friends without the names permission never get names, even in the example (the Worker leaves them out too).
export function currentNames() {
  return exampleMode ? mockPlayers(readings.scenario) : currentState().players ?? [];
}

// For the data pages: null means that nobody knows who is online, not that nobody is.
function namesOnline() {
  if (!exampleMode && currentState().online == null) return null;
  return currentNames();
}

// For the drawn world, which also tells an unknown list of names from an empty one.
export function playersOnline() {
  const state = currentState();
  if (state.online == null) return null;
  return exampleMode ? currentNames() : state.players;
}

// What the host reported, or "?". The version in model.js belongs to the example only.
export function gameVersion() {
  return exampleMode ? server.version : esc(currentState().version ?? '?');
}

export function address() {
  return friends ? friends.address() : server.address;
}

// The running world's name. The route id stays 'survival'.
export function worldName() {
  return manage.activeWorld()?.title || server.name;
}

export function worldTitle() {
  return esc(worldName());
}
