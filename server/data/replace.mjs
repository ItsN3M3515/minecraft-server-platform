// Puts a file or folder from this computer in the place of the one on the server.
import { randomBytes } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { Refused } from '../hosts/errors.mjs';
import { KEEP } from './names.mjs';

/** A checked backup exists already. */
export async function replace(server, local, name) {
  const isThere = Boolean(await server.exists(name));
  if (server.files.slowMove) return replaceDirectly(server, local, name, isThere);
  return replaceBySwapping(server, local, name, isThere);
}

/** Where moving means sending everything again, the old one is removed first. */
async function replaceDirectly(server, local, name, isThere) {
  try {
    if (isThere) await server.files.remove(name);
    await upload(server, local, name);
  } catch (error) {
    server.log('Replacing failed:', error.message);
    throw new Refused('ONLY_PARTLY');
  }
}

/** The new one is complete on the server before the old one moves away. */
async function replaceBySwapping(server, local, name, isThere) {
  const mark = randomBytes(4).toString('hex');
  const next = `${KEEP}/next-${mark}`;
  const before = `${KEEP}/before-${mark}`;
  await server.folder(KEEP);
  try {
    await upload(server, local, next);
    await server.mustBeOff();
    if (isThere) await server.files.move(name, before);
    await moveIn(server, next, name, isThere ? before : null);
  } catch (error) {
    await server.files.remove(next).catch(() => {});
    throw error;
  }
  if (isThere) await server.files.remove(before).catch(() => server.log(`${before} could not be removed`));
}

/** When the new one can not move in, the old one goes back. */
async function moveIn(server, next, name, before) {
  try {
    await server.files.move(next, name);
  } catch (error) {
    if (before) await moveBack(server, before, name);
    throw error;
  }
}

async function moveBack(server, before, name) {
  try {
    await server.files.move(before, name);
  } catch {
    server.log(`The old ${name} is in ${before}`);
    throw new Refused('ONLY_PARTLY');
  }
}

async function upload(server, local, name) {
  const isFolder = (await stat(local)).isDirectory();
  if (!isFolder) return server.files.put(name, await openAsBlob(local));

  await server.files.mkdir(name);
  for (const entry of await readdir(local)) await upload(server, path.join(local, entry), `${name}/${entry}`);
}
