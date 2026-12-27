// Takes a world that someone uploads, and gives the world as a download.
import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Refused } from '../hosts/errors.mjs';
import { collect, hasWorld, isLeftOut, packed } from './backup-files.mjs';
import { replace } from './replace.mjs';
import { unpack } from './unpack.mjs';

/** Unpacks the archive in the work folder and puts its world in the place of the one in use. */
export async function takeWorld(server, make, { archive, kind, place }) {
  const inside = path.join(place, 'world');
  await mkdir(inside);
  await unpack(archive, kind, inside, isWanted);
  const world = await worldIn(inside);

  const level = await server.level();
  if (await server.exists(`${level}/level.dat`)) {
    const id = await make({ kind: 'before-upload' });
    await replace(server, world, level);
    return { kept: `backup ${id.slice(0, 8)}` };
  }
  return { kept: await replaceUnfinished(server, world, level) };
}

function isWanted(name) {
  const isLock = name === 'session.lock' || name.endsWith('/session.lock');
  return !isLock && !name.startsWith('__MACOSX/');
}

/** The world lies in the archive itself, or in its only folder. */
async function worldIn(inside) {
  if (await isWorld(inside)) return inside;
  const entries = await readdir(inside, { withFileTypes: true });
  const folders = entries.filter(entry => entry.isDirectory() && !entry.name.startsWith('.'));

  const only = folders.length === 1 ? path.join(inside, folders[0].name) : null;
  if (!only || !await isWorld(only)) throw new Refused('NOT_A_WORLD');
  return only;
}

function isWorld(folder) {
  return stat(path.join(folder, 'level.dat')).catch(() => null);
}

/** Without level.dat no backup can be made, so what is there is moved aside. */
async function replaceUnfinished(server, world, level) {
  const kept = await server.exists(level) ? await server.keep(level, 'replaced') : null;
  try {
    await replace(server, world, level);
  } catch (error) {
    const isGone = kept && !await server.exists(level).catch(() => true);
    if (isGone) await server.files.move(kept, level).catch(() => {});
    throw error;
  }
  return kept;
}

/** The world as one .tar, sent while it is read. ready: called with its name when the first bytes can go. */
export async function giveWorld(server, whileStill, ready, output) {
  await whileStill(async () => {
    const level = await server.level();
    const entries = await collect(server, level, isLeftOut);
    if (!hasWorld(entries, level)) throw new Refused('NOT_A_WORLD');
    ready(`${level}-${new Date().toISOString().slice(0, 10)}.tar`);
    await pipeline(packed(server, entries), output);
  });
}
