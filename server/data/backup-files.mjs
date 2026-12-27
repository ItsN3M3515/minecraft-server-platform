// The backups on this computer: one archive each, with a note about what is in it.
import { randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, open, readFile, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { save } from '../private-files.mjs';
import { Refused } from '../hosts/errors.mjs';
import { requireSpace } from './archive-rules.mjs';
import { KEEP } from './names.mjs';
import { untar } from './tar-read.mjs';
import { tar } from './tar-write.mjs';

// Everything that is not made again by itself is kept: the worlds, the mods and the settings.
const LEFT_OUT = [KEEP, 'logs', 'crash-reports', 'libraries', 'versions', 'cache', 'bluemap', 'debug'];
const SMALL = 64 << 20;
const NOTE = /^[0-9a-f]{16}\.json$/;
const LEFT_BEHIND = /^(?:[0-9a-f]{16}\.tar\.gz\.part|work-[A-Za-z0-9]{6})$/;

/** describe() tells what the server is like now; whileStill(work) keeps its files still during the work. */
export function backupFiles(server, { folder, keep, describe, whileStill }) {
  const archive = id => path.join(folder, `${id}.tar.gz`);
  const note = id => path.join(folder, `${id}.json`);

  /** The note of every backup that is really there, newest first. */
  async function notes() {
    const found = [];
    for (const name of (await namesIn(folder)).filter(each => NOTE.test(each))) {
      const id = name.slice(0, 16);
      const about = await readFile(note(id), 'utf8').then(JSON.parse).catch(() => null);
      if (about && await stat(archive(id)).catch(() => null)) found.push({ ...about, id });
    }
    return found.sort((a, b) => a.time < b.time ? 1 : -1);
  }

  async function find(id) {
    const found = (await notes()).find(each => each.id.startsWith(id));
    if (!found) throw new Refused('NOT_FOUND');
    return found;
  }

  /** Makes a backup and answers its ID. One with a label is never removed by itself. */
  async function make({ label = null, kind = null } = {}) {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const id = randomBytes(8).toString('hex');
    const part = `${archive(id)}.part`;
    try {
      const { side, ...written } = await whileStill(() => write(part));
      await mustBeReadable(part, side.level);
      const about = { ...written, label, kind, side, added: (await stat(part)).size };
      await rename(part, archive(id));
      await save(note(id), about);
      await removeOld(id);
      return id;
    } catch (error) {
      await rm(part, { force: true });
      if (error instanceof Refused) throw error;
      server.log('Backup failed:', error.message);
      throw new Refused('BACKUP_FAILED');
    }
  }

  async function write(part) {
    const entries = await collect(server, '', isLeftOut);
    const bytes = entries.reduce((total, entry) => total + (entry.size ?? 0), 0);
    await requireSpace(folder, bytes);

    const side = await describe();
    if (!hasWorld(entries, side.level)) throw new Refused('NOT_A_WORLD');
    const output = createWriteStream(part, { flags: 'wx', mode: 0o600 });
    await pipeline(packed(server, entries), createGzip({ level: 4 }), output);
    return { time: new Date().toISOString(), files: entries.filter(entry => !entry.folder).length, bytes, side };
  }

  async function removeOld(newest) {
    const others = (await notes()).filter(each => !each.label && each.id !== newest);
    for (const old of others.slice(Math.max(0, keep - 1))) {
      await rm(note(old.id));
      await rm(archive(old.id));
    }
  }

  /** A folder of its own for the work, removed afterwards. */
  async function workspace(work) {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const place = await mkdtemp(path.join(folder, 'work-'));
    try {
      return await work(place);
    } finally {
      await rm(place, { recursive: true, force: true });
    }
  }

  /** At the start: removes what a backup or a restore left behind when the website was cut off. */
  async function tidy() {
    const names = await readdir(folder).catch(() => []);
    for (const name of names.filter(each => LEFT_BEHIND.test(each))) {
      await rm(path.join(folder, name), { recursive: true, force: true });
    }
  }

  return { archive, notes, find, make, workspace, tidy };
}

async function namesIn(folder) {
  try {
    return await readdir(folder);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new Refused('BACKUPS_UNAVAILABLE');
  }
}

export function isLeftOut(name) {
  return LEFT_OUT.includes(name.split('/')[0]) || name.endsWith('/session.lock') || name.endsWith('.panel-tmp');
}

export async function collect(server, start, skip) {
  const entries = [];
  for await (const entry of server.walk(start, skip)) entries.push(entry);
  return entries;
}

export function hasWorld(entries, level) {
  return entries.some(entry => entry.name === `${level}/level.dat`);
}

/** These files of the server as one tar, read while it is sent. */
export function packed(server, entries) {
  return Readable.from(tar(tarItems(server, entries)));
}

async function* tarItems(server, entries) {
  for (const entry of entries) {
    const item = { name: entry.name, folder: entry.folder, time: entry.modified ?? undefined, size: entry.size };
    if (entry.folder || entry.size > SMALL) {
      yield { ...item, open: () => openOnServer(server, entry.name) };
      continue;
    }
    // Small files are read first, so their size is what was really there.
    const data = await server.files.read(entry.name, SMALL * 2);
    if (data) yield { ...item, size: data.length, open: () => Readable.from([data]) };
  }
}

async function openOnServer(server, name) {
  const stream = await server.files.open(name);
  if (!stream) throw new Refused('BACKUP_FAILED');
  return stream;
}

/** A backup counts only after it was read back to the end and is surely on the disk. */
async function mustBeReadable(part, level) {
  if (!await holdsWorld(part, level)) throw new Refused('BACKUP_FAILED');
  const handle = await open(part, 'r+');
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function holdsWorld(part, level) {
  const raw = createReadStream(part);
  raw.on('error', () => {});
  let isFound = false;
  try {
    for await (const entry of untar(raw.pipe(createGunzip()))) {
      if (entry.name === `${level}/level.dat`) isFound = true;
    }
    return isFound;
  } catch {
    return false;
  } finally {
    raw.destroy();
  }
}
