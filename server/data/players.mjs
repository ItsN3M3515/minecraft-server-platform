// The Players page: who may play, who is banned, and the commands that change it.
import { Refused } from '../hosts/errors.mjs';
import { NAME } from './names.mjs';
import { countOf, known, travel } from './player-records.mjs';
import { setProperties } from './properties.mjs';

const ALLOWED = 'whitelist.json';
const OPERATORS = 'ops.json';
const BANNED = 'banned-players.json';

/** Each action's command while the server runs, and the file that holds the same while it is off. */
const ACTIONS = {
  allow: { command: 'whitelist add', file: ALLOWED, adds: true },
  unallow: { command: 'whitelist remove', file: ALLOWED },
  op: { command: 'op', file: OPERATORS, adds: true },
  deop: { command: 'deop', file: OPERATORS },
  ban: { command: 'ban', file: BANNED, adds: true },
  pardon: { command: 'pardon', file: BANNED },
  kick: { command: 'kick' },
  'allowlist-on': { command: 'whitelist on', turnsAllowlist: true },
  'allowlist-off': { command: 'whitelist off', turnsAllowlist: false },
};
const LOOKUP = 'https://api.minecraftservices.com/minecraft/profile/lookup/name/';
const LOOKUP_WITHIN_MS = 8000;

export function playerPages(server, statistics, skins) {
  return {
    players: () => playersPage(server, statistics),
    player: request => changePlayer(server, request),
    skins: async () => ({ players: await skins(await known(server)) }),
  };
}

async function playersPage(server, statistics) {
  const [properties, seen, allowed, operators, banned, addresses] = await Promise.all([
    server.properties(),
    known(server),
    server.list(ALLOWED),
    server.list(OPERATORS),
    server.list(BANNED),
    server.list('banned-ips.json'),
  ]);
  const allStats = await statistics(await server.level());
  const people = everyone([...allowed, ...operators, ...banned, ...seen]);

  return {
    allowlist: pick(allowed),
    ops: pick(operators, 'level'),
    banned: pick(banned, 'reason', 'created', 'source'),
    bannedIps: addresses.length,
    allowlistOn: properties['white-list'] === 'true',
    enforceAllowlist: properties['enforce-whitelist'] === 'true',
    running: await server.running(),
    people: people.map(person => ({
      ...person,
      lastSeen: seen.find(entry => entry.uuid === person.uuid)?.lastSeen ?? null,
      stats: summary(allStats.get(String(person.uuid).toLowerCase())),
    })),
  };
}

/** Each name once, in order. */
function everyone(entries) {
  const people = new Map();
  for (const { name, uuid } of entries) {
    if (!NAME.test(name) || people.has(name.toLowerCase())) continue;
    people.set(name.toLowerCase(), { name, uuid });
  }
  return [...people.values()].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}

function pick(entries, ...more) {
  const keys = ['name', 'uuid', ...more];
  return entries.map(entry => Object.fromEntries(keys.map(key => [key, entry[key]])));
}

function summary(stats) {
  if (!stats) return null;
  const custom = stats['minecraft:custom'] ?? {};
  const count = key => countOf(custom['minecraft:' + key]);
  return {
    playHours: Math.round((count('play_time') || count('play_one_minute')) / 7200) / 10,
    deaths: count('deaths'),
    mobKills: count('mob_kills'),
    playerKills: count('player_kills'),
    distanceKm: Math.round(travel(count) / 10000) / 10,
    jumps: count('jump'),
  };
}

async function changePlayer(server, { action, name }) {
  if (await server.state() === 'online') return sendCommand(server, action, name);
  if (action === 'kick') throw new Refused('SERVER_STOPPED');

  // Off: edit the files the server reads at its next start.
  return server.lock.hold('player', async () => {
    await server.mustBeOff();
    if ('turnsAllowlist' in ACTIONS[action]) await turnAllowlist(server, ACTIONS[action].turnsAllowlist);
    else await changeList(server, action, name);
    return { done: true, via: 'file' };
  });
}

async function sendCommand(server, action, name) {
  const { command } = ACTIONS[action];
  await server.host.command(name ? `${command} ${name}` : command);
  if ('turnsAllowlist' in ACTIONS[action]) await server.host.command('whitelist reload');
  return { done: true, via: 'console' };
}

async function turnAllowlist(server, isOn) {
  const text = await server.text('server.properties');
  if (text === null) throw new Refused('SETTINGS_UNAVAILABLE');
  await server.files.put('server.properties', Buffer.from(setProperties(text, { 'white-list': String(isOn) })));
}

async function changeList(server, action, name) {
  const { file, adds } = ACTIONS[action];
  const found = adds ? await lookUp(name) : null;
  const entries = await server.list(file, true);

  const next = entries.filter(entry => String(entry.name).toLowerCase() !== name.toLowerCase());
  if (found) next.push({ ...found, ...detailsFor(file) });
  await server.files.put(file, Buffer.from(JSON.stringify(next, null, 2) + '\n'));
}

async function lookUp(name) {
  let found;
  try {
    const answer = await fetch(LOOKUP + name, { signal: AbortSignal.timeout(LOOKUP_WITHIN_MS), redirect: 'error' });
    found = await answer.json();
  } catch {
    throw new Refused('PLAYER_NOT_FOUND');
  }
  if (!/^[0-9a-f]{32}$/.test(found?.id) || !NAME.test(found.name)) throw new Refused('PLAYER_NOT_FOUND');

  const uuid = found.id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  return { uuid, name: found.name };
}

/** What Minecraft itself writes beside the name. */
function detailsFor(file) {
  if (file === OPERATORS) return { level: 4, bypassesPlayerLimit: false };
  if (file !== BANNED) return {};
  const created = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' +0000';
  return { created, source: 'Website', expires: 'forever', reason: 'Banned by the owner' };
}
