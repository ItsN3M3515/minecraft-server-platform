// Unpacks an archive to this computer's disk.
import { createReadStream } from 'node:fs';
import { mkdir, open } from 'node:fs/promises';
import path from 'node:path';
import { createGunzip } from 'node:zlib';
import { Refused } from '../hosts/errors.mjs';
import { badArchive, requireSpace, safeName } from './archive-rules.mjs';
import { untar } from './tar-read.mjs';
import { fromFile, zipChunks, zipEntries } from './zip.mjs';

/** wanted(name): false leaves a file out. */
export async function unpack(file, kind, folder, wanted = () => true) {
  if (kind === '.zip') await unpackZip(file, folder, wanted);
  else await unpackTar(file, kind !== '.tar', folder, wanted);
}

async function unpackZip(file, folder, wanted) {
  const source = await fromFile(file);
  try {
    const entries = await zipEntries(source);
    await requireSpace(folder, entries.reduce((total, entry) => total + entry.size, 0));
    for (const entry of entries) {
      await place({ ...entry, chunks: () => zipChunks(source, entry) }, folder, wanted);
    }
  } finally {
    await source.close();
  }
}

async function unpackTar(file, isCompressed, folder, wanted) {
  const raw = createReadStream(file);
  try {
    for await (const entry of untar(isCompressed ? gunzipped(raw) : raw)) await place(entry, folder, wanted);
  } catch (error) {
    throw error instanceof Refused ? error : badArchive();
  } finally {
    raw.destroy();
  }
}

function gunzipped(raw) {
  const gunzip = createGunzip();
  raw.on('error', error => gunzip.destroy(error));
  return raw.pipe(gunzip);
}

async function place(entry, folder, wanted) {
  const parts = safeName(entry.name);
  if (!parts.length || !wanted(parts.join('/'))) return;

  const target = path.join(folder, ...parts);
  if (entry.folder) {
    await mkdir(target, { recursive: true });
    return;
  }
  await requireSpace(folder, entry.size);
  await mkdir(path.dirname(target), { recursive: true });
  const output = await open(target, 'wx', 0o600).catch(() => { throw badArchive(); });
  try {
    for await (const part of entry.chunks()) await output.write(part);
  } finally {
    await output.close();
  }
}
