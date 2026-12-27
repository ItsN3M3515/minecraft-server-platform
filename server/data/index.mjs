// Everything the website's pages ask about the server. site/entrance checked the request;
// here it is carried out through the host's connection.
import { Refused } from '../hosts/errors.mjs';
import { autosavePause } from './autosave.mjs';
import { describeServer } from './backup-compare.mjs';
import { backupFiles } from './backup-files.mjs';
import { backupPages } from './backups.mjs';
import { boardPage } from './boards.mjs';
import { consolePages } from './console.mjs';
import { filePages } from './files.mjs';
import { gameRulePages } from './game-rules.mjs';
import { statusReader } from './measure.mjs';
import { modList, modPages } from './mods.mjs';
import { statistics } from './player-records.mjs';
import { playerPages } from './players.mjs';
import { serverTools } from './server-tools.mjs';
import { settingPages } from './settings.mjs';
import { skinReader } from './skins.mjs';
import { software } from './software.mjs';
import { startTransfer, transferWork } from './transfers.mjs';
import { worldPages, worldTitle } from './worlds.mjs';

/** What nobody can do when the host gives no files. */
const NEEDS_FILES = [
  'players.manage', 'files.read', 'files.write', 'settings.edit', 'mods.edit',
  'backups.view', 'backups.create', 'backups.restore', 'worlds.manage',
];
/** These change files, so nothing else may happen to the server meanwhile. */
const ALONE = new Set([
  'write', 'file', 'settings-save', 'world-create', 'world-switch', 'mod-toggle', 'mod-install',
  'backup-now', 'backup-restore', 'upload', 'world-upload', 'world-download',
]);
const CHANGES_NAMES = ['world-switch', 'mod-install', 'backup-restore'];

/** keep: how many backups without a label stay. patience: seconds the server may take to save its world. */
export function createData({ host, lock, folder, keep = 20, patience = 60, log = console.error, skins = skinReader() }) {
  const server = serverTools({ host, lock, log });
  const hasFiles = Boolean(host.files);
  const withFiles = hasFiles ? filesPart(server, { folder, keep, patience, skins }) : null;
  const pages = { ...consolePages(server), ...fixedPages(server), ...withFiles?.pages };
  const holding = (operation, work) => ALONE.has(operation) ? lock.hold(operation, work) : work();
  let about = {};

  /** The names shown on every page. Read at the start and after a world change. */
  async function learn() {
    if (!hasFiles) return;
    const world = await worldTitle(server).catch(() => null);
    const found = await software(server).catch(() => null);
    about = { world, loader: found?.loader };
  }

  async function execute(request) {
    const page = pages[request.op];
    if (!page) return { ok: false, error: request.op.startsWith('update') ? 'UPDATER_MISSING' : 'FILES_UNAVAILABLE' };
    try {
      const answer = await holding(request.op, () => page(request));
      if (CHANGES_NAMES.includes(request.op)) await learn();
      return { ok: true, ...answer };
    } catch (error) {
      return failure(error, log);
    }
  }

  function stream(request) {
    async function work(child, tell) {
      if (!hasFiles) throw new Refused('FILES_UNAVAILABLE');
      await holding(request.op, () => withFiles.transfers[request.op](request, child, tell));
    }
    return startTransfer(work, error => failure(error, log));
  }

  return {
    execute,
    stream,
    cannot: [...new Set([...(host.cannot ?? []), ...(hasFiles ? [] : NEEDS_FILES)])],
    about: () => about,
    learn,
    tidy: () => lock.hold('tidy', async () => { await withFiles?.tidy(); }),
    close: async () => { await withFiles?.close(); },
    readStatus: statusReader(server),
  };
}

/** The pages that need the server's files. */
function filesPart(server, { folder, keep, patience, skins }) {
  const stats = statistics(server);
  const listMods = modList(server);
  const describe = () => describeServer(server, listMods);
  const { whileStill, close } = autosavePause(server, patience);
  const backups = backupFiles(server, { folder, keep, describe, whileStill });

  const pages = {
    ...playerPages(server, stats, skins),
    leaderboard: boardPage(server, stats),
    ...filePages(server),
    ...settingPages(server),
    ...gameRulePages(server),
    ...worldPages(server),
    ...modPages(server, listMods, () => backups.make({ kind: 'before-mods' })),
    ...backupPages(server, backups, describe),
  };
  return { pages, transfers: transferWork(server, backups, whileStill), tidy: backups.tidy, close };
}

/** Pages this edition has no source for. The website still asks for them. */
function fixedPages(server) {
  return {
    pets: async () => ({ partial: false, pets: [] }),
    updates: async () => ({
      auto: false, busy: false, untested: false, version: null, state: null, history: [],
      running: await server.running(),
    }),
  };
}

function failure(error, log) {
  if (error instanceof Refused) return { ok: false, error: error.code };
  log('A page failed:', error?.stack ?? error);
  return { ok: false, error: 'HOST_REFUSED' };
}
