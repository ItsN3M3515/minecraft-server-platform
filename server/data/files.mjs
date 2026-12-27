// The Files page: lists, reads, changes and uploads the server's files.
import { isUtf8 } from 'node:buffer';
import { gunzipSync } from 'node:zlib';
import { Refused } from '../hosts/errors.mjs';
import { KEEP, join, redact, version } from './names.mjs';
import { HIDDEN, SECRET_KEYS } from './properties.mjs';
import { parsed } from './server-tools.mjs';

const MOST_LISTED = 600;
const LONGEST_TEXT = 524288;
const LARGEST_READ = 8 << 20;
const LARGEST_UNPACKED = 64 << 20;
const BINARY_LOOKED_FOR_IN = 8192;

const TEXT = /\.(properties|json5?|toml|txt|ya?ml|conf|cfg|ini|mcmeta|hocon|md|mcfunction|snbt|csv|xml|js|sh|lang|list)$/;
// Logs show addresses hidden, so they are never saved back or downloaded raw.
const REDACTED = ['logs', 'crash-reports'];
/** A line with a secret. Java also reads "key = value" and "key: value". */
const SECRET_NAMES = SECRET_KEYS.map(key => key.replaceAll('.', '\\.')).join('|');
const SECRET_LINE = new RegExp(`^([ \\t\\f]*(${SECRET_NAMES})[ \\t\\f]*[=:][ \\t\\f]*)(.+)$`, 'gm');

export function filePages(server) {
  return {
    files: request => listFolder(server, request),
    read: request => readFile(server, request),
    write: request => writeFile(server, request),
    file: request => changeEntry(server, request),
  };
}

export function clean(path) {
  return path.split('/').filter(Boolean).join('/');
}

export function isDownloadable(path) {
  return !hasSecrets(path) && !isRedacted(path);
}

/** server.properties and its copies hold the RCON password. */
function hasSecrets(path) {
  return path.split('/').at(-1).toLowerCase().includes('server.properties');
}

/** A deleted folder keeps its old place inside .panel-backups/deleted-…, and stays as private as it was. */
function isRedacted(path) {
  const oldPlace = isKept(path) ? path.split('/').slice(2).join('/') : path;
  return REDACTED.includes(firstFolder(oldPlace));
}

function isKept(path) {
  return firstFolder(path) === KEEP;
}

// Windows and macOS open LOGS and logs as the same folder, so names are compared without capitals.
function firstFolder(path) {
  return path.split('/')[0].toLowerCase();
}

/** Refuses a change inside the world while the server runs; answers the world's folder. */
async function guardWorld(server, ...paths) {
  const level = (await server.level()).toLowerCase();
  if (paths.some(path => firstFolder(path) === level)) await server.mustBeOff('WORLD_IN_USE');
  return level;
}

async function listFolder(server, request) {
  const path = clean(request.path);
  const found = await server.files.entries(path);
  if (!found) throw new Refused('NOT_A_FOLDER');

  const entries = found.map(entry => describe(path, entry)).sort(foldersFirst);
  return {
    path,
    entries: entries.slice(0, MOST_LISTED),
    truncated: entries.length > MOST_LISTED,
    ...(path ? {} : { level: await server.level().catch(() => null) }),
  };
}

function describe(folder, entry) {
  const path = join(folder, entry.name);
  const isEditable = TEXT.test(path) && !isRedacted(path) && !isKept(path);
  return {
    name: entry.name,
    folder: entry.folder,
    size: entry.folder ? null : entry.size,
    modified: entry.modified ? new Date(entry.modified).toISOString() : null,
    viewable: !entry.folder,
    editable: !entry.folder && isEditable,
  };
}

function foldersFirst(a, b) {
  return b.folder - a.folder || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
}

async function readFile(server, request) {
  const path = clean(request.path);
  const entry = path && await server.exists(path);
  if (!entry || entry.folder) throw new Refused('NOT_A_FILE');

  const about = { path, size: entry.size, downloadable: isDownloadable(path) };
  const isPacked = path.endsWith('.gz');
  if (entry.size > (isPacked ? LARGEST_READ : LONGEST_TEXT)) return { ...about, tooLarge: true };

  const stored = await server.files.read(path, LARGEST_READ);
  if (!stored) throw new Refused('NOT_FOUND');
  const data = isPacked ? unpacked(stored) : stored;
  const isBinary = !data || data.subarray(0, BINARY_LOOKED_FOR_IN).includes(0);
  if (isBinary) return { ...about, binary: true };

  const isWhole = data.length <= LONGEST_TEXT;
  return {
    ...about,
    content: visibleText(path, data.subarray(0, LONGEST_TEXT).toString('utf8')),
    mtime: version(stored),
    truncated: !isWhole,
    editable: !isPacked && isWhole && isUtf8(data) && !isRedacted(path) && !isKept(path),
  };
}

function unpacked(data) {
  try {
    return gunzipSync(data, { maxOutputLength: LARGEST_UNPACKED });
  } catch {
    return null;
  }
}

function visibleText(path, text) {
  const withoutSecrets = hasSecrets(path) ? text.replace(SECRET_LINE, (_, start) => start + HIDDEN) : text;
  return isRedacted(path) ? redact(withoutSecrets) : withoutSecrets;
}

async function writeFile(server, request) {
  const path = clean(request.path);
  await guardWorld(server, path);
  const isReadOnly = isRedacted(path) || isKept(path) || path.endsWith('.gz');
  if (isReadOnly || request.content.includes('\0')) throw new Refused('EDIT_DENIED');

  const old = await server.files.read(path, LONGEST_TEXT);
  // Another encoding is shown with replacement marks; saving would keep those instead of the letters.
  if (!old || !isUtf8(old)) throw new Refused('EDIT_DENIED');
  if (version(old) !== request.mtime) throw new Refused('FILE_CHANGED');

  const content = hasSecrets(path) ? withStoredSecrets(request.content, old.toString('utf8')) : request.content;
  if (path.endsWith('.json') && parsed(content) === undefined) throw new Refused('INVALID_JSON');

  const backup = await server.keepCopy(path, old);
  const data = Buffer.from(content);
  await server.files.put(path, data);
  return { saved: true, mtime: version(data), backup };
}

/** A secret that is still hidden in the form keeps its stored value. */
function withStoredSecrets(content, oldText) {
  const stored = new Map();
  for (const [, , key, value] of oldText.matchAll(SECRET_LINE)) stored.set(key, value);

  return content.replace(SECRET_LINE, (line, start, key, value) => {
    const isStillHidden = value.trim() === HIDDEN;
    return isStillHidden ? start + (stored.get(key) ?? '') : line;
  });
}

/** Makes a folder, renames or deletes. */
async function changeEntry(server, { action, path: asked, name }) {
  const path = clean(asked);
  if (action === 'mkdir') return makeFolder(server, path, name);

  const parent = path.split('/').slice(0, -1).join('/');
  const target = name ? join(parent, name) : '';
  if (!path || entersKept(path, target)) throw new Refused('PATH_DENIED');

  const level = await guardWorld(server, path, target);
  if ([KEEP, level].includes(path.toLowerCase())) throw new Refused('PATH_DENIED');
  if (!await server.exists(path)) throw new Refused('NOT_FOUND');
  return action === 'rename' ? rename(server, path, target) : remove(server, path);
}

async function makeFolder(server, parent, name) {
  const target = name ? join(parent, name) : '';
  if (entersKept(parent, target)) throw new Refused('PATH_DENIED');

  await guardWorld(server, parent, target);
  if (!await server.files.entries(parent)) throw new Refused('NOT_A_FOLDER');
  if (await server.exists(target)) throw new Refused('NAME_TAKEN');
  await server.files.mkdir(target);
  return { path: target };
}

function entersKept(path, target) {
  return target && isKept(target) && !isKept(path);
}

async function rename(server, path, target) {
  // What a file hides goes by its name, so a new name must not uncover it.
  const uncoversSecrets = hasSecrets(path) && !hasSecrets(target);
  const uncoversAddresses = isRedacted(path) && !isRedacted(target);
  if (uncoversSecrets || uncoversAddresses) throw new Refused('PATH_DENIED');

  if (await server.exists(target)) throw new Refused('NAME_TAKEN');
  await server.files.move(path, target);
  return { path: target };
}

/** Deleting inside .panel-backups frees the space for good. */
async function remove(server, path) {
  if (isKept(path)) {
    await server.files.remove(path);
    return { deleted: true, kept: null };
  }
  return { deleted: true, kept: await server.keep(path, 'deleted') };
}

export async function uploadFile(server, request, content) {
  const folder = clean(request.path);
  const target = join(folder, request.name);
  if (isKept(target)) throw new Refused('PATH_DENIED');
  const level = await guardWorld(server, target);
  if (target.toLowerCase() === level) throw new Refused('PATH_DENIED');
  if (!await server.files.entries(folder)) throw new Refused('NOT_A_FOLDER');

  const old = await server.exists(target);
  if (old?.folder) throw new Refused('NAME_TAKEN');
  const kept = old ? await server.keep(target, 'replaced') : null;
  try {
    await server.files.put(target, content);
  } catch (error) {
    if (kept) await server.files.move(kept, target).catch(() => {});
    throw error;
  }
  return { path: target, kept };
}
