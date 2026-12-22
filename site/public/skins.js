// Everyone who has joined the server, with their real skin when they have one.
// The owner page reads them from the host; a player on a
// stock skin, an account without a Minecraft player, or anyone while the list is unknown gets the drawn Steve face.
import { face } from './pixel.js';

const people = new Map();
const listeners = new Set();
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NAME = /^[A-Za-z0-9_]{1,16}$/;
// Only skins the host sent as PNG data, or the panel's own bundled file.
const SKIN = /^(data:image\/png;base64,[A-Za-z0-9+/]+=*|\.\/art\/players\/[A-Za-z0-9_]+\.png(\?v=[a-f0-9]+)?)$/;
let loaded = false;

export function seed(name, skin) {
  if (NAME.test(name) && SKIN.test(skin)) people.set(name.toLowerCase(), { name, uuid: null, lastSeen: null, skin, slim: false });
}
// The host's list replaces what was known, but a missing skin keeps a bundled one.
export function setKnown(list) {
  if (!Array.isArray(list)) return;
  for (const p of list) {
    if (!p || typeof p.name !== 'string' || !NAME.test(p.name)) continue;
    const old = people.get(p.name.toLowerCase());
    const skin = typeof p.skin === 'string' && SKIN.test(p.skin) ? p.skin : old?.skin ?? null;
    people.set(p.name.toLowerCase(), { name: p.name, uuid: typeof p.uuid === 'string' ? p.uuid : old?.uuid ?? null, lastSeen: typeof p.lastSeen === 'string' || typeof p.lastSeen === 'number' ? p.lastSeen : null, skin, slim: p.slim === true });
  }
  loaded = true;
  for (const fn of listeners) fn();
}
export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const isLoaded = () => loaded;
export const known = () => [...people.values()];
export const person = name => people.get(String(name ?? '').toLowerCase()) || null;
export const skinOf = name => person(name)?.skin || null;
// A head from the skin's face plus its hat layer, or the drawn Steve face.
export function head(name, cls = '') {
  const skin = skinOf(name);
  if (!skin) return face(cls);
  return `<span class="skin-head ${cls}" role="img" aria-label="${esc(name)}"><img src="${esc(skin)}" alt=""><img src="${esc(skin)}" alt=""></span>`;
}
// One player with a skin, chosen at random once the list arrives (the Players menu icon).
let featured = null, pickedFromList = false;
export function featuredName(fallback) {
  const withSkin = known().filter(p => p.skin);
  if (!withSkin.length) return fallback;
  if (!featured || (loaded && !pickedFromList) || !withSkin.some(p => p.name === featured)) {
    featured = withSkin[Math.floor(Math.random() * withSkin.length)].name; pickedFromList = loaded;
  }
  return featured;
}
