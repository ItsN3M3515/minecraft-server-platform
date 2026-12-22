// What the host may publish. The host already filters; this is the second filter, because
// anything that gets past here is on the internet. Unknown fields are dropped, never passed on.
import { BOARDS } from './boards.js';
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const line = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
const count = (v, max = 1e12) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null;
export const PLAYER = /^[A-Za-z0-9_]{1,16}$/;
const SKIN = /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/;   // the PNG signature, base64

export const SETTINGS = Object.freeze(['difficulty', 'gamemode', 'hardcore', 'pvp', 'allow-flight', 'spawn-monsters', 'allow-nether',
  'force-gamemode', 'white-list', 'max-players', 'spawn-protection', 'view-distance', 'simulation-distance', 'player-idle-timeout', 'motd']);
const UPDATES = ['installed', 'undone', 'undo-failed', 'test-failed', 'interrupted'];
const change = v => ({ from: line(v?.from, 40), to: line(v?.to, 40) });
const FACTS = ['worldDays', 'players', 'deaths', 'blocksMined', 'playHours', 'travelKm', 'mobKills', 'diamonds', 'itemsCrafted', 'heartsLost'];

function creature(v) {
  return isObject(v) && count(v.count) && /^[a-z0-9 ]{1,40}$/.test(String(v.mob)) ? { mob: v.mob, count: v.count } : null;
}
function catalog(v) {
  const valid = key => typeof key === 'string' && /^[a-z0-9_.:/+\-]{1,160}$/i.test(key);
  const tree = (node, depth = 0) => depth <= 7 && isObject(node) &&
    Object.entries(node).every(([k, child]) => (valid(k) || ['=', '<', '>', '<=', '>=', '*', '?'].includes(k)) && tree(child, depth + 1));
  if (!isObject(v) || v.schema !== 1 || v.live !== true || !valid(v.version) ||
      !tree(v.commands) || !v.commands.give || !v.commands.stop) return null;
  const clean = {version:v.version, commands:v.commands, live:true};
  for (const key of ['items','blocks','entities','effects','enchantments']) {
    if (!Array.isArray(v[key]) || !v[key].every(valid)) return null;
    clean[key] = v[key];
  }
  return clean.items.includes('diamond_sword') && JSON.stringify(clean).length <= 180000 ? clean : null;
}
export const CLEAN = Object.freeze({
  catalog,
  boards(v) {
    if (!isObject(v) || !Array.isArray(v.players) || !isObject(v.facts)) return null;
    const players = v.players.slice(0, 100).filter(p => isObject(p) && PLAYER.test(String(p.name))).map(p => {
      const out = { name: String(p.name) };
      for (const [, key] of BOARDS) { const n = count(p[key]); if (n !== null) out[key] = n; }   // a real 0 stays 0; only an unreadable value is left out
      return out;
    });
    const facts = Object.fromEntries(FACTS.map(k => [k, count(v.facts[k])]));
    return { players, facts: { ...facts, topKiller: creature(v.facts.topKiller), mostHunted: creature(v.facts.mostHunted) } };
  },
  mods(v) {
    if (!isObject(v) || !Array.isArray(v.mods)) return null;
    return { version: line(v.version, 20), loader: line(v.loader, 20),
      mods: v.mods.slice(0, 200).filter(m => isObject(m) && line(m.name, 80)).map(m => ({ name: line(m.name, 80), version: line(m.version, 40), description: line(m.description, 220) })) };
  },
  // What the server's own updater did. Only the Activity page shows it.
  updates(v) {
    if (!isObject(v) || !Array.isArray(v.history)) return null;
    return { history: v.history.slice(0, 20).filter(h => isObject(h) && UPDATES.includes(h.event) && typeof h.time === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(h.time) && Number.isFinite(Date.parse(h.time)))
      .map(h => ({ at: Date.parse(h.time), event: h.event, by: h.by === 'now' ? 'now' : 'auto', game: change(h.game), loader: change(h.loader),
        mods: (Array.isArray(h.mods) ? h.mods : []).slice(0, 200).filter(m => isObject(m) && line(m.name, 80)).map(m => ({ name: line(m.name, 80), ...change(m) })) })) };
  },
  rules(v) {
    if (!isObject(v) || !Array.isArray(v.rules)) return null;
    return { rules: v.rules.slice(0, 200).filter(r => isObject(r) && /^[a-z0-9_]{1,64}$/.test(String(r.name)) && (typeof r.value === 'boolean' || Number.isInteger(r.value))).map(r => ({ name: String(r.name), value: r.value })) };
  },
  settings(v) {
    if (!isObject(v)) return null;
    return Object.fromEntries(SETTINGS.filter(k => typeof v[k] === 'string').map(k => [k, line(v[k], 150)]));
  },
  // Skins the host published for the Players page and its menu icon; only real PNG data passes.
  skins(v) {
    if (!isObject(v) || !Array.isArray(v.players)) return null;
    let room = 400000;
    return { players: v.players.slice(0, 60).filter(p => isObject(p) && PLAYER.test(String(p.name)) && typeof p.skin === 'string' && p.skin.length <= 12000
      && SKIN.test(p.skin) && (room -= p.skin.length) >= 0).map(p => ({ name: String(p.name), skin: p.skin })) };
  },
});

const STATES = ['online', 'starting', 'stopped', 'unknown'];
export function cleanStatus(v) {
  if (!isObject(v) || !STATES.includes(v.state)) return null;
  const p = v.state === 'online' && isObject(v.players) ? v.players : null;
  const online = p && Number.isInteger(p.online) ? count(p.online, 1000) : null, max = p && Number.isInteger(p.max) ? count(p.max, 1000) : null;
  return { state: v.state, leaving: v.leaving === true,
    players: online === null || max === null ? null : { online, max, names: Array.isArray(p.names) ? p.names.filter(n => typeof n === 'string' && PLAYER.test(n)).slice(0, 200) : [] } };
}

export async function readFact(env, key) {
  const row = await env.DB.prepare('SELECT value, observed, received FROM facts WHERE key = ?').bind(key).first();
  return row ? { value: JSON.parse(row.value), observed: row.observed, received: row.received } : null;
}
// Older readings never replace newer ones, and an unchanged one is rewritten only
// every `every` ms, to stay far below the free plan's daily row writes.
export async function writeFact(env, key, value, observed, now, every = 0) {
  await env.DB.prepare(`INSERT INTO facts (key, value, observed, received) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (key) DO UPDATE SET value = ?2, observed = ?3, received = ?4
    WHERE ?3 >= facts.observed AND (facts.value <> ?2 OR ?4 - facts.received >= ?5)`)
    .bind(key, JSON.stringify(value), observed, now, every).run();
}

export const FRESH = 90000;
/** What the site may claim right now. No report and no goodbye means unknown, never "off". */
export async function serverState(env, now) {
  const row = await readFact(env, 'status');
  if (!row) return { state: 'unknown', players: null, names: [], heard: null, host: 'unknown' };
  const { value, received } = row;
  if (value.leaving) return { state: 'asleep', players: null, names: [], heard: received, host: 'asleep' };
  if (now - received > FRESH) return { state: 'unknown', players: null, names: [], heard: received, host: 'unknown' };
  return { state: value.state, players: value.players && { online: value.players.online, max: value.players.max },
    names: value.players?.names || [], heard: received, host: 'awake' };
}
