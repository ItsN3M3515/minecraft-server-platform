// The files and the log of a server on this machine.
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Refused } from './errors.mjs';
import { isWindowsTrick, parts } from './paths.mjs';

const LOG = 'logs/latest.log';
const LOG_END = 262144;
const LARGEST_FILE = 8_000_000;
const QUIET_TIME = 60000;
/** The ending of a file that is still being written. */
const UNFINISHED = '.panel-tmp';

/** Never outside the folder. Links inside it are not followed. */
export function folderFiles(folder, { windows = process.platform === 'win32' } = {}) {
  if (!path.isAbsolute(folder ?? '')) throw new Error('"folder" must be a full path');
  const inside = name => fullPath(folder, name, windows);

  return {
    files: filesIn(inside),
    /** A server that is starting does not answer yet, but it writes its log. */
    async quiet() {
      const info = await lstat(await inside(LOG)).catch(ifMissing);
      return !info || Date.now() - info.mtimeMs > QUIET_TIME;
    },
    log: async () => endOfLog(await inside(LOG)),
  };
}

async function fullPath(folder, name, windows) {
  let full = folder;
  for (const part of parts(name)) {
    if (windows && isWindowsTrick(part)) throw new Refused('PATH_DENIED', 400);
    full = path.join(full, part);
    const info = await lstat(full).catch(ifMissing);
    if (info?.isSymbolicLink()) throw new Refused('PATH_DENIED', 400);
  }
  return full;
}

/** For catch(): nothing there is null, any other error stays an error. */
function ifMissing(error) {
  if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
  throw error;
}

function filesIn(inside) {
  return {
    entries: async name => entriesOf(await inside(name)),

    async open(name) {
      const full = await inside(name);
      const info = await lstat(full).catch(ifMissing);
      return info?.isFile() ? createReadStream(full) : null;
    },

    read: async (name, limit = LARGEST_FILE) => readUpTo(await inside(name), limit),
    put: async (name, content) => swapIn(await inside(name), content),

    async mkdir(name) {
      await mkdir(await inside(name), { recursive: true, mode: 0o750 });
    },

    async remove(name) {
      const isWholeFolder = !parts(name).length;
      if (isWholeFolder) throw new Refused('PATH_DENIED');
      await rm(await inside(name), { recursive: true, force: true });
    },

    async move(from, to) {
      await rename(await inside(from), await inside(to));
    },
  };
}

async function entriesOf(full) {
  const list = await readdir(full, { withFileTypes: true }).catch(ifMissing);
  if (!list) return null;

  const entries = [];
  for (const entry of list) {
    const isFolder = entry.isDirectory();
    const isShown = (entry.isFile() || isFolder) && !entry.name.endsWith(UNFINISHED);
    if (!isShown) continue;
    const info = await lstat(path.join(full, entry.name)).catch(ifMissing);
    if (info) entries.push({ name: entry.name, folder: isFolder, size: isFolder ? null : info.size, modified: info.mtimeMs });
  }
  return entries;
}

async function readUpTo(full, limit) {
  const file = await open(full).catch(ifMissing);
  if (!file) return null;
  try {
    const info = await file.stat();
    if (!info.isFile()) return null;
    if (info.size > limit) throw new Refused('FILE_TOO_LARGE', 502);
    return await file.readFile();
  } finally {
    await file.close();
  }
}

/** Writes a new file beside the old one and then swaps them, so nobody ever sees half a file. */
async function swapIn(full, content) {
  const temporary = `${full}.${randomBytes(6).toString('hex')}${UNFINISHED}`;
  const file = await open(temporary, 'wx', 0o640);
  try {
    await writeAndClose(file, content);
    await rename(temporary, full);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

async function writeAndClose(file, content) {
  try {
    if (content instanceof Blob) {
      for await (const part of content.stream()) await file.write(part);
    } else {
      await file.writeFile(content);
    }
    await file.sync();
  } finally {
    await file.close();
  }
}

async function endOfLog(full) {
  const file = await open(full).catch(ifMissing);
  if (!file) return { id: '0', start: 0, data: Buffer.alloc(0) };
  try {
    const info = await file.stat();
    const length = Math.min(info.size, LOG_END);
    const start = info.size - length;
    const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, start);
    return { id: String(info.ino).slice(0, 20), start, data: buffer.subarray(0, bytesRead) };
  } finally {
    await file.close();
  }
}
