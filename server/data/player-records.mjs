// What Minecraft's own files say about each player: names, last logins and statistics.
import { Refused } from '../hosts/errors.mjs';
import { NAME, UUID, join } from './names.mjs';
import { parsed } from './server-tools.mjs';

const MOST_KNOWN = 200;
const MOST_STATISTICS = 500;
const READ_AT_ONCE = 4;
const SLOW_HOST = 5000;

const TRAVEL = [
  'walk', 'sprint', 'swim', 'fly', 'boat', 'horse', 'aviate', 'minecart',
  'walk_on_water', 'walk_under_water', 'crouch', 'climb',
].map(way => `${way}_one_cm`);

/** Everyone who joined lately, from usercache.json. */
export async function known(server) {
  const entries = await server.list('usercache.json');
  return entries
    .filter(entry => NAME.test(entry.name) && UUID.test(entry.uuid))
    .slice(0, MOST_KNOWN)
    .map(entry => ({ name: entry.name, uuid: entry.uuid, lastSeen: lastLogin(entry.expiresOn) }));
}

/** usercache.json holds the last login plus one month. Step back; anything unreadable stays unknown. */
export function lastLogin(expires) {
  const found = /^(\d{4})-(\d\d)-(\d\d) (\d\d:\d\d:\d\d) ([+-]\d{4})$/.exec(expires ?? '');
  if (!found) return null;
  const [expiresYear, expiresMonth, expiresDay] = found.slice(1, 4).map(Number);
  const isDate = expiresMonth >= 1 && expiresMonth <= 12 && expiresDay >= 1 && expiresDay <= 31;
  if (!isDate) return null;

  const wasLastYear = expiresMonth === 1;
  const year = wasLastYear ? expiresYear - 1 : expiresYear;
  const month = wasLastYear ? 12 : expiresMonth - 1;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(expiresDay, daysInMonth);

  const [time, zone] = found.slice(4);
  return `${year}-${twoDigits(month)}-${twoDigits(day)} ${time} ${zone}`;
}

function twoDigits(number) {
  return String(number).padStart(2, '0');
}

/** Statistics are one file per player. Hosts limit how often you may ask, so they are read again after five minutes. */
export function statistics(server, minutes = server.host.every > SLOW_HOST ? 5 : 0.25) {
  let kept = null;

  return async level => {
    const isFresh = kept?.level === level && Date.now() - kept.at < minutes * 60000;
    if (isFresh) return kept.found;

    const found = readStatistics(server, level);
    kept = { level, at: Date.now(), found };
    found.catch(() => { kept = null; });
    return found;
  };
}

/** A map from player to statistics; null for a damaged file. */
async function readStatistics(server, level) {
  const waiting = await statisticsFiles(server, level);
  const found = new Map(waiting.map(({ uuid }) => [uuid, null]));

  async function readTheRest() {
    for (let next; (next = waiting.shift());) {
      const stats = await readOne(server, next.path);
      if (stats && typeof stats === 'object') found.set(next.uuid, stats);
    }
  }
  await Promise.all(Array.from({ length: READ_AT_ONCE }, readTheRest));
  return found;
}

/** Newer versions of Minecraft keep them in players/stats. */
async function statisticsFiles(server, level) {
  const files = new Map();
  for (const folder of [`${level}/players/stats`, `${level}/stats`]) {
    for (const entry of await server.files.entries(folder) ?? []) {
      const uuid = entry.name.toLowerCase().replace(/\.json$/, '');
      const isStatistics = !entry.folder && entry.name.endsWith('.json') && UUID.test(uuid);
      if (!isStatistics || files.has(uuid) || files.size >= MOST_STATISTICS) continue;
      files.set(uuid, { uuid, path: join(folder, entry.name) });
    }
  }
  return [...files.values()];
}

async function readOne(server, path) {
  try {
    return parsed(await server.text(path))?.stats;
  } catch (error) {
    if (error instanceof Refused) throw error;
    return null;
  }
}

/** Centimetres travelled in any way. count(key) gives one number of the statistics. */
export function travel(count) {
  return TRAVEL.reduce((total, key) => total + count(key), 0);
}

/** A damaged number counts as nothing. */
export function countOf(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}
