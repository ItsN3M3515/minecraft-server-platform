// The Worlds page: lists the worlds, writes down new ones and switches between them.
import { Refused } from '../hosts/errors.mjs';
import { KEEP } from './names.mjs';
import { levelOf, readProperties, setProperties } from './properties.mjs';
import { parsed } from './server-tools.mjs';
import { isValidSetting, settingsText, settingsToChange } from './settings.mjs';

/** The website's own notes: each world's title and settings. */
const NOTES = 'worlds.json';
const WORLD = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const NOT_WORLDS = [KEEP, 'bluemap', 'config', 'crash-reports', 'libraries', 'logs', 'mods', 'plugins', 'versions'];
/** The settings that belong to a world and change with it. */
const PROFILE = ['level-seed', 'gamemode', 'difficulty', 'hardcore'];

export function worldPages(server) {
  return {
    worlds: async () => ({ worlds: (await readWorlds(server)).worlds, running: await server.running() }),
    'world-create': request => createWorld(server, request),
    'world-switch': request => switchWorld(server, request),
  };
}

export async function worldTitle(server) {
  const { worlds } = await readWorlds(server);
  return worlds.find(world => world.active)?.title ?? null;
}

async function readWorlds(server, strict = false) {
  const properties = readProperties(await settingsText(server));
  const active = levelOf(properties);
  const notes = await readNotes(server, strict);
  const root = await server.files.entries('') ?? [];
  const generated = await generatedWorlds(server, root, active);

  const names = new Set([...Object.keys(notes), ...generated, active]);
  const worlds = [...names].sort().map(name => {
    const note = notes[name] ?? {};
    const isActive = name === active;
    return {
      name,
      title: String(note.title || titleFrom(name)).slice(0, 32),
      created: note.created ?? null,
      generated: generated.has(name),
      active: isActive,
      // The running world's values live in server.properties.
      ...profileFrom(isActive ? properties : note),
    };
  });
  return { worlds, notes, root };
}

/** strict: refuse damaged notes, because new ones would replace what is in them. */
async function readNotes(server, strict) {
  const text = await server.text(NOTES);
  if (text === null) return {};

  const notes = parsed(text);
  if (isObject(notes)) return Object.fromEntries(Object.entries(notes).filter(isNote));
  if (strict) throw new Refused('FILE_DAMAGED');
  return {};
}

function isObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function isNote([name, note]) {
  return WORLD.test(name) && note && typeof note === 'object';
}

/** The folders that Minecraft has already made a world in. */
async function generatedWorlds(server, root, active) {
  const found = new Set();
  for (const { name, folder } of root) {
    const mayBeWorld = name === active || WORLD.test(name) && !NOT_WORLDS.includes(name);
    if (folder && mayBeWorld && await server.exists(`${name}/level.dat`)) found.add(name);
  }
  return found;
}

function titleFrom(name) {
  return name.replace(/[_-]/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

function profileFrom(values) {
  return Object.fromEntries(PROFILE.map(key => [key, String(values[key] ?? '').slice(0, 40)]));
}

async function createWorld(server, { name, title, seed, gamemode, difficulty, hardcore }) {
  const { worlds, notes, root } = await readWorlds(server, true);
  const isTaken = [...worlds, ...root].some(each => each.name === name);
  if (isTaken) throw new Refused('NAME_TAKEN');

  // The first time, the worlds that are already there are written down too, so switching back restores them.
  for (const world of worlds) {
    if (WORLD.test(world.name)) notes[world.name] ??= noteOf(world);
  }
  const created = new Date().toISOString().slice(0, 19) + 'Z';
  notes[name] = { title, created, 'level-seed': seed.trim(), gamemode, difficulty, hardcore };
  await writeNotes(server, notes);
  return { created: name };
}

function noteOf(world) {
  return { title: world.title, ...profileFrom(world) };
}

async function writeNotes(server, notes) {
  await server.files.put(NOTES, Buffer.from(JSON.stringify(notes, null, 2) + '\n'));
}

async function switchWorld(server, { name }) {
  const { worlds, notes } = await readWorlds(server, true);
  const next = worlds.find(world => world.name === name);
  const now = worlds.find(world => world.active);
  if (!next) throw new Refused('NOT_FOUND');
  if (next === now) return { active: name };

  await server.mustBeOff();
  const values = settingsFor(next);
  if (WORLD.test(now.name)) notes[now.name] = { ...notes[now.name], ...noteOf(now) };

  const text = await settingsToChange(server);
  await server.keepCopy('server.properties', Buffer.from(text));
  await writeNotes(server, notes);
  await server.files.put('server.properties', Buffer.from(setProperties(text, values)));
  return { active: name };
}

/** An empty value leaves the setting as it is; an empty seed is a real choice. */
function settingsFor(world) {
  const values = { 'level-name': world.name };
  for (const key of PROFILE) {
    const value = world[key];
    const isSeed = key === 'level-seed';
    if (value === '' && !isSeed) continue;

    const hasControlCharacters = /[\x00-\x1f\x7f]/.test(value);
    if (hasControlCharacters || !isSeed && !isValidSetting(key, value)) throw new Refused('INVALID_WORLD');
    values[key] = value;
  }
  return values;
}
