// The Backups page: lists the backups, makes one, compares with one and puts one back.
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { Refused } from '../hosts/errors.mjs';
import { compare } from './backup-compare.mjs';
import { replace } from './replace.mjs';
import { unpack } from './unpack.mjs';

/** describe() tells what the server is like now. */
export function backupPages(server, backups, describe) {
  return {
    backups: () => backupsPage(server, backups),
    async 'backup-now'({ label }) {
      await backups.make({ label: label ?? null });
      return { done: true };
    },
    'backup-restore': request => restore(server, backups, request),
    async 'backup-diff'({ id }) {
      const { side } = await backups.find(id);
      return compare(id, side, await describe());
    },
  };
}

async function backupsPage(server, backups) {
  const snapshots = (await backups.notes()).map(({ side: _, ...note }) => ({
    ...note,
    id: note.id.slice(0, 8),
    keep: Boolean(note.label),
  }));
  return { snapshots, running: await server.running(), history: [], update: null, damage: [], auto: false };
}

/** full: everything in the backup, not only the world. */
async function restore(server, backups, { id, full = false }) {
  await server.mustBeOff();
  const chosen = await backups.find(id);
  const { level } = chosen.side;
  try {
    return await backups.workspace(async place => {
      const isWanted = name => full || name.split('/')[0] === level;
      await unpack(backups.archive(chosen.id), '.tar.gz', place, isWanted);
      if (!await stat(path.join(place, level, 'level.dat')).catch(() => null)) throw new Refused('NOT_IN_BACKUP');

      await backups.make({ kind: 'before-restore' });
      for (const name of settingsLast(await readdir(place))) {
        await server.mustBeOff();
        await replace(server, path.join(place, name), name);
      }
      return { done: true };
    });
  } catch (error) {
    if (error instanceof Refused) throw error;
    server.log('Restore failed:', error.message);
    throw new Refused('RESTORE_FAILED');
  }
}

/** Until server.properties is replaced, the server still points at the world it had. */
function settingsLast(names) {
  return names.sort((a, b) => (a === 'server.properties') - (b === 'server.properties'));
}
