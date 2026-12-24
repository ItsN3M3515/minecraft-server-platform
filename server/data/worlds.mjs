import { isUtf8 } from 'node:buffer';
import { Refused } from '../hosts/errors.mjs';
import { Byte } from './nbt.mjs';
import { KEEP, levelOf, readProperties, setProperties, version } from './common.mjs';

const BOOL = ['true', 'false'], MODES = ['survival', 'creative', 'adventure', 'spectator'], LEVELS = ['peaceful', 'easy', 'normal', 'hard'];
const RANGES = { 'max-players': [1, 200], 'spawn-protection': [0, 64], 'view-distance': [3, 32], 'simulation-distance': [3, 32], 'player-idle-timeout': [0, 1440], 'max-world-size': [1, 29999984] };
const PROFILE = ['level-seed', 'gamemode', 'difficulty', 'hardcore'], WORLD = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const SKIP = [KEEP, 'bluemap', 'config', 'crash-reports', 'libraries', 'logs', 'mods', 'plugins', 'versions'];
const ok = (key, value) => key === 'motd' ? value.length <= 150 : key === 'gamemode' ? MODES.includes(value) : key === 'difficulty' ? LEVELS.includes(value)
  : RANGES[key] ? /^\d{1,8}$/.test(value) && +value >= RANGES[key][0] && +value <= RANGES[key][1] : BOOL.includes(value);

export function readRules(nbt) {
  if (!nbt?.data || typeof nbt.data !== 'object') return null;
  return Object.entries(nbt.data).flatMap(([key, v]) => {
    const name = /^minecraft:([a-z0-9_]{1,64})$/.exec(key)?.[1];
    if (!name) return [];
    if (v instanceof Byte && (v.value === 0 || v.value === 1)) return [{ name, type: 'bool', value: v.value === 1 }];
    return Number.isInteger(v) && Math.abs(v) <= 2 ** 31 ? [{ name, type: 'int', value: v }] : [];
  }).sort((a, b) => a.name < b.name ? -1 : 1);
}

export function worldPages(x) {
  const settingsText = async () => { const t = await x.text('server.properties'); if (t === null) throw new Refused('SETTINGS_UNAVAILABLE'); return t; };
  /** The text to change. In another encoding the other lines would be damaged. */
  const settingsToChange = async () => { const data = await x.files.read('server.properties'); if (data === null) throw new Refused('SETTINGS_UNAVAILABLE'); if (!isUtf8(data)) throw new Refused('EDIT_DENIED'); return data.toString('utf8'); };
  async function saved(strict) {
    const text = await x.text('worlds.json');
    if (text === null) return {};
    try { const v = JSON.parse(text); if (v && typeof v === 'object' && !Array.isArray(v)) return Object.fromEntries(Object.entries(v).filter(([k, w]) => WORLD.test(k) && w && typeof w === 'object')); } catch { /* below */ }
    if (strict) throw new Refused('FILE_DAMAGED');
    return {};
  }
  async function all(strict = false) {
    const props = readProperties(await settingsText()), active = levelOf(props), notes = await saved(strict), root = await x.files.entries('') ?? [], made = new Set();
    for (const e of root) if (e.folder && (e.name === active || WORLD.test(e.name) && !SKIP.includes(e.name)) && await x.exists(`${e.name}/level.dat`)) made.add(e.name);
    const worlds = [...new Set([...Object.keys(notes), ...made, active])].sort().map(name => {
      const note = notes[name] ?? {};
      return { name, title: String(note.title || name.replace(/[_-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase())).slice(0, 32), created: note.created ?? null, generated: made.has(name), active: name === active,
        // The running world's values live in server.properties.
        ...Object.fromEntries(PROFILE.map(k => [k, String((name === active ? props[k] : note[k]) ?? '').slice(0, 40)])) };
    });
    return { worlds, notes, root };
  }
  const profile = w => ({ title: w.title, ...Object.fromEntries(PROFILE.map(k => [k, w[k]])) });
  const store = notes => x.files.put('worlds.json', Buffer.from(JSON.stringify(notes, null, 2) + '\n'));
  const rules = async level => { const found = readRules(await x.nbt(`${level}/data/minecraft/game_rules.dat`)); if (!found) throw new Refused('GAMERULES_UNAVAILABLE'); return found; };

  return {
    async settings() { const text = await settingsText(); return { properties: readProperties(text), mtime: version(text), running: await x.running() }; },
    async 'settings-save'({ values, mtime }) {
      if (!Object.entries(values).every(([k, v]) => ok(k, v))) throw new Refused('INVALID_SETTING');
      const text = await settingsToChange();
      if (version(text) !== mtime) throw new Refused('FILE_CHANGED');
      const backup = await x.keepCopy('server.properties', Buffer.from(text)), next = setProperties(text, values);
      await x.files.put('server.properties', Buffer.from(next));
      return { saved: true, mtime: version(next), backup };
    },
    async worlds() { return { worlds: (await all()).worlds, running: await x.running() }; },
    async title() { const { worlds } = await all(); return worlds.find(w => w.active)?.title ?? null; },
    async 'world-create'({ name, title, seed, gamemode, difficulty, hardcore }) {
      const { worlds, notes, root } = await all(true);
      if (worlds.some(w => w.name === name) || root.some(e => e.name === name)) throw new Refused('NAME_TAKEN');
      // The first time, the worlds that are already there are written down too, so switching back restores them.
      for (const w of worlds) if (WORLD.test(w.name)) notes[w.name] ??= profile(w);
      notes[name] = { title, created: new Date().toISOString().slice(0, 19) + 'Z', 'level-seed': seed.trim(), gamemode, difficulty, hardcore };
      await store(notes);
      return { created: name };
    },
    async 'world-switch'({ name }) {
      const { worlds, notes } = await all(true), target = worlds.find(w => w.name === name), now = worlds.find(w => w.active);
      if (!target) throw new Refused('NOT_FOUND');
      if (target === now) return { active: name };
      await x.mustBeOff();
      const values = { 'level-name': name };
      for (const k of PROFILE) if (target[k] !== '' || k === 'level-seed') { if (k !== 'level-seed' && !ok(k, target[k]) || /[\x00-\x1f\x7f]/.test(target[k])) throw new Refused('INVALID_WORLD'); values[k] = target[k]; }
      if (WORLD.test(now.name)) notes[now.name] = { ...notes[now.name], ...profile(now) };
      const text = await settingsToChange();
      await x.keepCopy('server.properties', Buffer.from(text));
      await store(notes);
      await x.files.put('server.properties', Buffer.from(setProperties(text, values)));
      return { active: name };
    },
    async gamerules() {
      const level = await x.level(), entry = await x.exists(`${level}/data/minecraft/game_rules.dat`);
      return { rules: await rules(level), saved: entry?.modified ? Math.floor(entry.modified / 1000) : null, running: await x.running() };
    },
    async gamerule({ name, value }) {
      const rule = (await rules(await x.level())).find(r => r.name === name);
      if (!rule || typeof value !== (rule.type === 'bool' ? 'boolean' : 'number')) throw new Refused('INVALID_GAMERULE');
      if (await x.state() !== 'online') throw new Refused('SERVER_STOPPED');
      if (!await x.confirmed(`gamerule minecraft:${name} ${value}`, new RegExp(`^Game rule (?:minecraft:)?${name} is (?:now|already) set to:? ${value}$`))) throw new Refused('NOT_CONFIRMED');
      return { name, value, confirmed: true };
    },
  };
}
