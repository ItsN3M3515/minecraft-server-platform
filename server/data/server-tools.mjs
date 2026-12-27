// What every page needs from the host: its state, its files, and commands that are confirmed.
import { setTimeout as wait } from 'node:timers/promises';
import { Refused } from '../hosts/errors.mjs';
import { KEEP, join, stamp, withoutColours } from './names.mjs';
import { readNbt } from './nbt.mjs';
import { levelOf, readProperties } from './properties.mjs';

const STATE_KEPT = 5000;
const LARGEST_NBT = 8 << 20;
/** A host that is asked less often than this also gets fewer questions about its log. */
const SLOW_HOST = 5000;

export function serverTools({ host, lock, log }) {
  const reading = readingTools(host.files);
  return {
    host, lock, log,
    files: host.files,
    ...stateTools(host),
    ...reading,
    ...keepingTools(host.files, reading.exists),
    confirmed: (command, words, seconds) => confirmed(host, command, words, seconds),
  };
}

function stateTools(host) {
  let seen = null;
  let seenAt = 0;

  async function state(fresh = true) {
    if (fresh || Date.now() - seenAt > STATE_KEPT) {
      seen = (await host.status()).state;
      seenAt = Date.now();
    }
    return seen;
  }

  return {
    state,
    running: async () => await state(false).catch(() => 'unknown') !== 'offline',

    /** Files of a world only change when the server is surely off. */
    async mustBeOff(code = 'SERVER_RUNNING') {
      const now = await state();
      if (now === 'unknown') throw new Refused('STATUS_UNKNOWN');
      if (now !== 'offline') throw new Refused(code);
      if (host.settled && !await host.settled()) throw new Refused('JUST_STOPPED');
    },
  };
}

function readingTools(files) {
  async function text(path, limit) {
    const data = await files.read(path, limit);
    return data === null ? null : data.toString('utf8');
  }

  /** strict: refuse a damaged file, because a new list would replace what is in it. */
  async function list(path, strict = false) {
    const written = await text(path);
    if (written === null) return [];

    const found = parsed(written);
    if (Array.isArray(found)) return found.filter(entry => entry && typeof entry === 'object');
    if (strict) throw new Refused('FILE_DAMAGED');
    return [];
  }

  async function properties() {
    const written = await text('server.properties');
    if (written === null) throw new Refused('SETTINGS_UNAVAILABLE');
    return readProperties(written);
  }

  /** What the file holds, or null when it is missing or damaged. */
  async function nbt(path) {
    const raw = await files.read(path, LARGEST_NBT).catch(() => null);
    try {
      return raw && readNbt(raw);
    } catch {
      return null;
    }
  }

  async function exists(path) {
    const slash = path.lastIndexOf('/');
    const siblings = await files.entries(path.slice(0, Math.max(0, slash))) ?? [];
    return siblings.find(entry => entry.name === path.slice(slash + 1)) ?? null;
  }

  async function* walk(path, skip = () => false) {
    for (const entry of await files.entries(path) ?? []) {
      const name = join(path, entry.name);
      if (skip(name)) continue;
      yield { ...entry, name };
      if (entry.folder) yield* walk(name, skip);
    }
  }

  return { text, list, properties, level: async () => levelOf(await properties()), nbt, exists, walk };
}

/** The value of a JSON text, or undefined when it is damaged. */
export function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function keepingTools(files, exists) {
  /** Makes a folder and those above it. */
  async function folder(path) {
    let place = '';
    for (const part of path.split('/')) {
      place = join(place, part);
      if (!await exists(place)) await files.mkdir(place);
    }
  }

  /** Moves something out of the way into .panel-backups; answers where it is now. */
  async function keep(path, label) {
    const target = join(KEEP, `${label}-${stamp()}`, path);
    await folder(target.slice(0, target.lastIndexOf('/')));
    await files.move(path, target);
    return target;
  }

  async function keepCopy(path, data) {
    const target = `${KEEP}/${path.replaceAll('/', '__')}.${stamp()}`;
    await folder(KEEP);
    await files.put(target, data);
    return target;
  }

  return { folder, keep, keepCopy };
}

/** Sends a command and waits until the server itself confirms it. A chat line never counts. */
async function confirmed(host, command, words, seconds = 20) {
  const before = await host.log();
  const reply = await host.command(command);
  if (typeof reply === 'string' && words.test(reply.trim())) return true;
  if (!before) return false;

  const line = serverLine(words);
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    await wait(host.every > SLOW_HOST ? 1500 : 250);
    const lines = linesSince(before, await host.log());
    if (lines.some(each => line.test(withoutColours(each)))) return true;
  }
  return false;
}

/** The words as the server writes them: only times and names in brackets come before them. */
function serverLine(words) {
  const plain = words.source.replace(/^\^|\$$/g, '');
  return new RegExp(`^\\[[^\\]]+\\](?: \\[[^\\]]+\\])*: (?:${plain})$`);
}

/** A new log file is read from its start. */
function linesSince(before, now) {
  const isSameFile = now.id === before.id;
  const from = isSameFile ? before.start + before.data.length - now.start : 0;
  return now.data.subarray(Math.max(0, from)).toString('utf8').split(/\r?\n/);
}
