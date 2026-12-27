// The Compare page: what changed on the server since a backup.
import { Refused } from '../hosts/errors.mjs';
import { savedRules } from './game-rules.mjs';
import { known } from './player-records.mjs';
import { readProperties } from './properties.mjs';

const TICKS_PER_DAY = 24000;
const MOST_CHANGES = 40;

/** The server as it is now. Written down with every backup, to compare with later. */
export async function describeServer(server, listMods) {
  const properties = readProperties(await server.text('server.properties') ?? '');
  const level = await server.level();
  const { mods, loader } = await listMods();
  const data = (await server.nbt(`${level}/level.dat`))?.Data;
  const rules = await savedRules(server, level);
  const players = await known(server);
  return {
    mods: mods.filter(mod => mod.enabled).map(mod => mod.file),
    disabled: mods.filter(mod => !mod.enabled).map(mod => mod.file),
    properties,
    level,
    loader,
    version: data?.Version?.Name ?? null,
    days: Number.isSafeInteger(data?.Time) ? Math.floor(data.Time / TICKS_PER_DAY) : null,
    rules: rules && Object.fromEntries(rules.map(rule => [rule.name, rule.value])),
    players: players.map(player => player.name).sort(),
  };
}

export function compare(id, then, now) {
  if (!then) throw new Refused('BACKUP_UNREADABLE');
  const both = key => ({ then: then[key], now: now[key] });
  return {
    id,
    version: both('version'),
    loader: both('loader'),
    world: both('level'),
    days: both('days'),
    modsAdded: without(now.mods, then.mods),
    modsRemoved: without(then.mods, now.mods),
    modsDisabled: without(now.disabled, then.disabled),
    settings: changes('key', then.properties, now.properties),
    rules: then.rules && now.rules ? changes('name', then.rules, now.rules) : null,
    newPlayers: without(now.players, then.players),
  };
}

function without(list, others) {
  return list.filter(value => !others.includes(value));
}

function changes(label, then, now) {
  const keys = [...new Set([...Object.keys(then), ...Object.keys(now)])];
  return keys
    .filter(key => then[key] !== now[key])
    .sort()
    .slice(0, MOST_CHANGES)
    .map(key => ({ [label]: key, then: then[key] ?? null, now: now[key] ?? null }));
}
