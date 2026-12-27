// The Mods page: lists the mods or plugins and turns them on and off.
import { Refused } from '../hosts/errors.mjs';
import { LARGEST_JAR, jarDetails } from './jar-details.mjs';
import { installMod } from './mod-install.mjs';
import { JAR } from './names.mjs';
import { software } from './software.mjs';

/** Lists every mod, also those that are off. Each jar is opened only once. */
export function modList(server) {
  const opened = new Map();

  async function describe(folder, entry, enabled) {
    const key = `${entry.name}:${entry.size}:${entry.modified}`;
    if (!opened.has(key)) {
      const jar = await server.files.read(`${folder}/${entry.name}`, LARGEST_JAR);
      if (jar) opened.set(key, await jarDetails(jar));
    }
    return { file: entry.name, enabled, size: entry.size, ...opened.get(key) };
  }

  return async () => {
    const about = await software(server);
    const mods = [];
    for (const [folder, enabled] of [[about.folder, true], [offFolder(about.folder), false]]) {
      for (const entry of await jarsIn(server, folder)) mods.push(await describe(folder, entry, enabled));
    }
    return { ...about, mods };
  };
}

function offFolder(folder) {
  return `${folder}/disabled`;
}

async function jarsIn(server, folder) {
  const entries = await server.files.entries(folder) ?? [];
  return entries
    .filter(entry => !entry.folder && JAR.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** backupFirst makes a backup; every change to the mods waits for it. */
export function modPages(server, listMods, backupFirst) {
  return {
    mods: () => modsPage(server, listMods),
    'mod-toggle': request => toggleMod(server, request, backupFirst),
    'mod-install': request => installMod(server, request.slug, { listMods, backupFirst }),
  };
}

async function modsPage(server, listMods) {
  const { folder: _, ...found } = await listMods();
  return { ...found, running: await server.running() };
}

async function toggleMod(server, { file, enabled }, backupFirst) {
  await server.mustBeOff();
  const { folder } = await software(server);
  const off = offFolder(folder);
  const from = `${enabled ? off : folder}/${file}`;
  const to = `${enabled ? folder : off}/${file}`;

  await mustBeMovable(server, from, to);
  await backupFirst();
  // The backup takes a while, so everything is checked again.
  await server.mustBeOff();
  await mustBeMovable(server, from, to);

  await server.folder(off);
  await server.files.move(from, to);
  return { done: true };
}

async function mustBeMovable(server, from, to) {
  const entry = await server.exists(from);
  if (!entry || entry.folder || await server.exists(to)) throw new Refused('INVALID_MOD');
}
