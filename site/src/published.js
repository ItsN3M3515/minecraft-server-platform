// What the host may publish. The host already filters; this is the second filter, because
// anything that gets past here is on the internet. Unknown fields are dropped, never passed on.
import { BOARDS } from './boards.js';
import { isObject } from './input.js';

export const PLAYER = /^[A-Za-z0-9_]{1,16}$/;
const PNG_SKIN = /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/;   // the PNG signature, base64
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;

const BOARD_FACTS = ['worldDays', 'players', 'deaths', 'blocksMined', 'playHours', 'travelKm', 'mobKills', 'diamonds', 'itemsCrafted', 'heartsLost'];
const UPDATE_EVENTS = ['installed', 'undone', 'undo-failed', 'test-failed', 'interrupted'];
const SETTINGS = [
  'difficulty',
  'gamemode',
  'hardcore',
  'pvp',
  'allow-flight',
  'spawn-monsters',
  'allow-nether',
  'force-gamemode',
  'white-list',
  'max-players',
  'spawn-protection',
  'view-distance',
  'simulation-distance',
  'player-idle-timeout',
  'motd',
];
const STATES = ['online', 'starting', 'stopped', 'unknown'];

const MAX_PLAYERS_ONLINE = 1000;
const MAX_SKIN = 12000;
const MAX_ALL_SKINS = 400000;
const MAX_CATALOG = 180000;
const MAX_COMMAND_DEPTH = 7;

/** One filter per fact. Each gives the clean fact, or null when the whole fact is refused. */
export const CLEAN = Object.freeze({
  catalog: cleanCatalog,
  boards: cleanBoards,
  mods: cleanMods,
  updates: cleanUpdates,
  rules: cleanRules,
  settings: cleanSettings,
  skins: cleanSkins,
});

/** The commands and names the console can complete. */
function cleanCatalog(sent) {
  if (!isObject(sent) || sent.schema !== 1 || sent.live !== true || !isCatalogWord(sent.version)) return null;
  if (!isCommandTree(sent.commands) || !sent.commands.give || !sent.commands.stop) return null;

  const clean = { version: sent.version, commands: sent.commands, live: true };
  for (const list of ['items', 'blocks', 'entities', 'effects', 'enchantments']) {
    if (!Array.isArray(sent[list]) || !sent[list].every(isCatalogWord)) return null;
    clean[list] = sent[list];
  }
  const isComplete = clean.items.includes('diamond_sword');
  return isComplete && JSON.stringify(clean).length <= MAX_CATALOG ? clean : null;
}

const isCatalogWord = value => typeof value === 'string' && /^[a-z0-9_.:/+\-]{1,160}$/i.test(value);
const COMPARISONS = ['=', '<', '>', '<=', '>=', '*', '?'];

function isCommandTree(node, depth = 0) {
  if (depth > MAX_COMMAND_DEPTH || !isObject(node)) return false;
  return Object.entries(node).every(([word, next]) => {
    const isWord = isCatalogWord(word) || COMPARISONS.includes(word);
    return isWord && isCommandTree(next, depth + 1);
  });
}

function cleanBoards(sent) {
  if (!isObject(sent) || !Array.isArray(sent.players) || !isObject(sent.facts)) return null;
  const facts = Object.fromEntries(BOARD_FACTS.map(key => [key, count(sent.facts[key])]));
  return {
    players: sent.players.slice(0, 100).filter(hasPlayerName).map(cleanScores),
    facts: { ...facts, topKiller: cleanCreature(sent.facts.topKiller), mostHunted: cleanCreature(sent.facts.mostHunted) },
  };
}

function cleanScores(player) {
  const scores = { name: String(player.name) };
  for (const [, key] of BOARDS) {
    const score = count(player[key]);
    if (score !== null) scores[key] = score;   // a real 0 stays 0; only an unreadable value is left out
  }
  return scores;
}

function cleanCreature(sent) {
  const isReadable = isObject(sent) && count(sent.count) && /^[a-z0-9 ]{1,40}$/.test(String(sent.mob));
  return isReadable ? { mob: sent.mob, count: sent.count } : null;
}

function cleanMods(sent) {
  if (!isObject(sent) || !Array.isArray(sent.mods)) return null;
  const mods = sent.mods.slice(0, 200).filter(hasModName).map(mod => ({
    name: line(mod.name, 80),
    version: line(mod.version, 40),
    description: line(mod.description, 220),
  }));
  return { version: line(sent.version, 20), loader: line(sent.loader, 20), mods };
}

/** What the server's own updater did. Only the Activity page shows it. */
function cleanUpdates(sent) {
  if (!isObject(sent) || !Array.isArray(sent.history)) return null;
  return { history: sent.history.slice(0, 20).filter(isUpdate).map(cleanUpdate) };
}

function isUpdate(update) {
  if (!isObject(update) || !UPDATE_EVENTS.includes(update.event)) return false;
  const { time } = update;
  return typeof time === 'string' && TIME.test(time) && Number.isFinite(Date.parse(time));
}

function cleanUpdate(update) {
  const mods = Array.isArray(update.mods) ? update.mods : [];
  return {
    at: Date.parse(update.time),
    event: update.event,
    by: update.by === 'now' ? 'now' : 'auto',
    game: cleanVersions(update.game),
    loader: cleanVersions(update.loader),
    mods: mods.slice(0, 200).filter(hasModName).map(mod => ({ name: line(mod.name, 80), ...cleanVersions(mod) })),
  };
}

const cleanVersions = sent => ({ from: line(sent?.from, 40), to: line(sent?.to, 40) });

function cleanRules(sent) {
  if (!isObject(sent) || !Array.isArray(sent.rules)) return null;
  return { rules: sent.rules.slice(0, 200).filter(isRule).map(rule => ({ name: String(rule.name), value: rule.value })) };
}

function isRule(rule) {
  if (!isObject(rule) || !/^[a-z0-9_]{1,64}$/.test(String(rule.name))) return false;
  return typeof rule.value === 'boolean' || Number.isInteger(rule.value);
}

function cleanSettings(sent) {
  if (!isObject(sent)) return null;
  const known = SETTINGS.filter(key => typeof sent[key] === 'string');
  return Object.fromEntries(known.map(key => [key, line(sent[key], 150)]));
}

/** Skins for the Players page and its menu icon, until there is no more room. */
function cleanSkins(sent) {
  if (!isObject(sent) || !Array.isArray(sent.players)) return null;
  const players = [];
  let room = MAX_ALL_SKINS;
  for (const player of sent.players.slice(0, 60)) {
    if (!hasPlayerName(player) || !isSkin(player.skin)) continue;
    room -= player.skin.length;
    if (room < 0) break;
    players.push({ name: String(player.name), skin: player.skin });
  }
  return { players };
}

const isSkin = skin => typeof skin === 'string' && skin.length <= MAX_SKIN && PNG_SKIN.test(skin);

/** The host's report on the server itself, or null when it is unreadable. */
export function cleanStatus(sent) {
  if (!isObject(sent) || !STATES.includes(sent.state)) return null;
  const players = sent.state === 'online' ? cleanPlayersOnline(sent.players) : null;
  return { state: sent.state, leaving: sent.leaving === true, players };
}

function cleanPlayersOnline(sent) {
  if (!isObject(sent)) return null;
  const online = wholeCount(sent.online);
  const max = wholeCount(sent.max);
  if (online === null || max === null) return null;

  const names = Array.isArray(sent.names) ? sent.names : [];
  return { online, max, names: names.filter(name => typeof name === 'string' && PLAYER.test(name)).slice(0, 200) };
}

const wholeCount = value => Number.isInteger(value) ? count(value, MAX_PLAYERS_ONLINE) : null;
const hasPlayerName = player => isObject(player) && PLAYER.test(String(player.name));
const hasModName = mod => isObject(mod) && line(mod.name, 80) !== '';

function line(value, longest) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, longest);
}

function count(value, max = 1e12) {
  const isReadable = typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
  return isReadable ? value : null;
}
