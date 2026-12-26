// Everyone who has joined the server, with their real skin when they have one.
// The owner page reads them from the host; a player on a stock skin, an account without
// a Minecraft player, or anyone while the list is unknown gets the drawn Steve face.
import { face } from './pixel.js';

const NAME = /^[A-Za-z0-9_]{1,16}$/;
// Only skins the host sent as PNG data, or the panel's own bundled file.
const SKIN = /^(data:image\/png;base64,[A-Za-z0-9+/]+=*|\.\/art\/players\/[A-Za-z0-9_]+\.png(\?v=[a-f0-9]+)?)$/;

const people = new Map(); // by name in lower case
const listeners = new Set();
let hasList = false;

export function seed(name, skin) {
  if (!NAME.test(name) || !SKIN.test(skin)) return;
  people.set(name.toLowerCase(), { name, uuid: null, lastSeen: null, skin, slim: false });
}

// The host's list replaces what was known, but a missing skin keeps a bundled one.
export function setKnown(list) {
  if (!Array.isArray(list)) return;
  for (const reported of list) {
    if (!reported || typeof reported.name !== 'string' || !NAME.test(reported.name)) continue;
    const key = reported.name.toLowerCase();
    people.set(key, checkedPerson(reported, people.get(key)));
  }
  hasList = true;
  for (const listener of listeners) listener();
}

function checkedPerson({ name, uuid, lastSeen, skin, slim }, before) {
  return {
    name,
    uuid: typeof uuid === 'string' ? uuid : before?.uuid ?? null,
    lastSeen: ['string', 'number'].includes(typeof lastSeen) ? lastSeen : null,
    skin: typeof skin === 'string' && SKIN.test(skin) ? skin : before?.skin ?? null,
    slim: slim === true,
  };
}

/** Returns a function that stops listening. */
export function onChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function known() {
  return [...people.values()];
}

// A head from the skin's face plus its hat layer, or the drawn Steve face.
export function head(name, cls = '') {
  const skin = people.get(String(name ?? '').toLowerCase())?.skin;
  if (!skin) return face(cls);
  const layer = `<img src="${esc(skin)}" alt="">`;
  return `<span class="skin-head ${cls}" role="img" aria-label="${esc(name)}">${layer}${layer}</span>`;
}

function esc(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
}

// One player with a skin, chosen at random once the list arrives (the Players menu icon).
let featured = null;
let isPickedFromList = false;

export function featuredName(fallback) {
  const withSkin = known().filter(person => person.skin);
  if (!withSkin.length) return fallback;

  const isStillThere = withSkin.some(person => person.name === featured);
  const canPickBetter = hasList && !isPickedFromList;
  if (!isStillThere || canPickBetter) {
    featured = withSkin[Math.floor(Math.random() * withSkin.length)].name;
    isPickedFromList = hasList;
  }
  return featured;
}
