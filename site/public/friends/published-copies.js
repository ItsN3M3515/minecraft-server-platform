// The Worker's last copy of the host's reports. Public pages read it, so they also show (with their age)
// while the host sleeps. Answers have the same shape as the host's own.
import { exampleBoards, exampleServer } from '../friends/example-data.js';
import { site } from '../identity.js';

// Pages with a public copy, and the permission that shows the full live version instead.
const LIVE_PERMISSION = {
  players: 'players.manage',
  mods: 'mods.edit',
  settings: 'settings.edit',
  gamerules: 'settings.edit',
  worlds: 'worlds.manage',
};
// Pages only ever read from the published copy, for everyone: skins too.
const ALWAYS_COPIES = ['leaderboard', 'skins'];

const KEEP_MS = 60000;

/** `isRunning` says whether the Minecraft server runs now. */
export function createPublishedCopies({ session, get, isRunning }) {
  const kept = {};
  let observed = null;

  const readers = {
    worlds: readWorlds,
    leaderboard: readLeaderboard,
    players: readPlayers,
    skins: readSkins,
    mods: readMods,
    settings: readSettings,
    gamerules: readGamerules,
  };

  // manage.js asks for the host's addresses. An answer here is the published copy in the same
  // shape, marked `copy`; null sends the request on to the host through the Worker.
  async function copy(path, body) {
    const name = path.split(/[/?]/)[1];
    const hasLiveVersion = Object.hasOwn(LIVE_PERMISSION, name);
    const isPublished = hasLiveVersion || ALWAYS_COPIES.includes(name);
    const canAskHost = session.example || session.isAwake();

    if (body || !isPublished) return canAskHost ? null : hostAway();
    if (hasLiveVersion && session.has(LIVE_PERMISSION[name]) && canAskHost) return null;

    const result = await readCopy(name);
    return result.ok ? { ...result, copy: true } : result;
  }

  function hostAway() {
    const isAsleep = session.state?.server?.state === 'asleep';
    return { ok: false, error: isAsleep ? 'HOST_ASLEEP' : 'HOST_SILENT' };
  }

  async function readCopy(name) {
    try {
      return await readers[name]();
    } catch (error) {
      return { ok: false, error: failureCode(error) };
    }
  }

  // One read of each Worker address per minute at most; the pages share it.
  async function read(url, makeExample) {
    if (session.example) return makeExample();

    const last = kept[url];
    if (last && Date.now() - last.at < KEEP_MS) return last.promise;

    const entry = { at: Date.now(), promise: get(url) };
    kept[url] = entry;
    void forgetIfEmpty(url, entry);
    return entry.promise;
  }

  // Nothing reported yet is not kept either, so "Try again" really asks again.
  async function forgetIfEmpty(url, entry) {
    const answer = await entry.promise.catch(() => null);
    if (answer === null && kept[url] === entry) delete kept[url];
  }

  function readBoards() {
    return read('/api/boards', exampleBoards);
  }

  function readServer() {
    return read('/api/server', exampleServer);
  }

  function readWorlds() {
    const world = { name: 'survival', title: site.world, active: true, generated: true };
    return { ok: true, running: isRunning(), worlds: [world] };
  }

  async function readLeaderboard() {
    const boards = await readBoards();
    if (!boards) return noReport();
    observed = boards.observed;
    return { ok: true, world: 'survival', facts: boards.facts, players: boards.players };
  }

  async function readPlayers() {
    const boards = await readBoards();
    if (!boards) return noReport();
    observed = boards.observed;
    const people = boards.players.map(player => ({ name: player.name, stats: playerStats(player) }));
    return { ok: true, running: isRunning(), allowlist: [], ops: [], banned: [], people };
  }

  // Skins the host published: everyone who has joined, their real head where they have one.
  async function readSkins() {
    const boards = await readBoards();
    if (!boards) return noReport();
    const known = await read('/api/skins', () => ({ players: [] }));

    const byName = new Map(boards.players.map(player => [player.name, { name: player.name, skin: null }]));
    for (const player of known?.players || []) byName.set(player.name, player);
    return { ok: true, players: [...byName.values()] };
  }

  async function readMods() {
    const report = (await readServer())?.mods;
    if (!report) return noReport();
    observed = report.observed;
    return {
      ok: true,
      running: isRunning(),
      version: report.version || '?',
      loader: report.loader || '?',
      mods: report.mods.map(mod => ({ ...mod, file: '', enabled: true })),
    };
  }

  async function readSettings() {
    const report = (await readServer())?.settings;
    if (!report) return noReport();
    const { observed: reportedAt, ...properties } = report;
    observed = reportedAt;
    return { ok: true, running: isRunning(), properties };
  }

  async function readGamerules() {
    const report = (await readServer())?.rules;
    if (!report) return noReport();
    observed = report.observed;
    const rules = report.rules.map(rule => ({ ...rule, type: typeof rule.value === 'boolean' ? 'bool' : 'int' }));
    return { ok: true, running: isRunning(), rules };
  }

  function tag() {
    if (session.example) return 'EXAMPLE DATA';
    return observed ? `HOST REPORT · ${age(Date.now() - observed)}` : 'HOST REPORT';
  }

  return { copy, tag, boards: () => readBoards().catch(() => null) };
}

function noReport() {
  return { ok: false, error: 'NO_REPORT' };
}

/** Unknown hours and distance stay unknown; the other counts start at zero. */
function playerStats(player) {
  const number = key => typeof player[key] === 'number' ? player[key] : null;
  return {
    playHours: number('playHours'),
    deaths: number('deaths') ?? 0,
    mobKills: number('mobKills') ?? 0,
    playerKills: number('playerKills') ?? 0,
    distanceKm: number('travelKm'),
    jumps: number('jumps') ?? 0,
  };
}

function failureCode(error) {
  const noAnswer = error?.name === 'TimeoutError' || error instanceof TypeError;
  return noAnswer ? 'SITE_NETWORK' : error?.code || 'SITE_NETWORK';
}

function age(ms) {
  if (ms < 90000) return `${Math.max(1, Math.round(ms / 1000))} S AGO`;
  if (ms < 5400000) return `${Math.round(ms / 60000)} MIN AGO`;
  if (ms < 172800000) return `${Math.round(ms / 3600000)} H AGO`;
  return `${Math.round(ms / 86400000)} DAYS AGO`;
}
