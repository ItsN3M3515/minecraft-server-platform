// Installs a mod from Modrinth, together with the mods it needs.
import { createHash } from 'node:crypto';
import { Refused } from '../hosts/errors.mjs';
import { bytes, request } from '../hosts/http.mjs';
import { LARGEST_JAR, jarDetails } from './jar-details.mjs';
import { JAR } from './names.mjs';
import { LOADERS } from './software.mjs';

const API = 'https://api.modrinth.com/v2';
const DOWNLOADS = 'https://cdn.modrinth.com';
const AGENT = { 'User-Agent': 'minecraft-server-platform' };
const MOST_PROJECTS = 20;

export async function installMod(server, slug, { listMods, backupFirst }) {
  await server.mustBeOff();
  const about = await listMods();
  if (!LOADERS[about.loader] || !about.version) throw failed('this server has no mod loader');

  const files = await downloadAll(slug, about);
  await backupFirst();
  await server.mustBeOff();
  await server.folder(about.folder);
  for (const { name, jar } of files) {
    const path = `${about.folder}/${name}`;
    if (await server.exists(path)) throw new Refused('NAME_TAKEN');
    await server.files.put(path, jar);
  }
  return { done: true };
}

function failed(reason) {
  return new Refused(`INSTALL_FAILED: ${reason}`);
}

/** The mod's jar and those of the mods it needs. Nothing reaches the server before all of them are here. */
async function downloadAll(slug, about) {
  const installed = new Set(about.mods.map(mod => mod.id).filter(Boolean));
  const asked = new Set();
  const files = [];

  async function collect(project, isNeeded) {
    if (asked.has(project) || asked.size > MOST_PROJECTS) return;
    asked.add(project);

    const release = await newestVersion(project, about);
    const file = release && (release.files.find(each => each.primary) ?? release.files[0]);
    if (!file) throw failed(`no version of ${isNeeded ? 'a needed mod' : slug} for ${about.loader} ${about.version}`);
    const jar = await download(file);

    const { id } = await jarDetails(jar);
    const isInstalled = id && installed.has(id);
    if (isInstalled && !isNeeded) throw failed('already installed');
    if (isInstalled) return;
    if (id) installed.add(id);
    files.push({ name: file.filename, jar });

    for (const needed of release.dependencies ?? []) {
      if (needed.dependency_type === 'required' && needed.project_id) await collect(needed.project_id, true);
    }
  }

  await collect(slug, false);
  return files;
}

/** The newest finished version for this server, or else the newest of any kind. */
async function newestVersion(project, { loader, version }) {
  const loaders = encodeURIComponent(JSON.stringify(LOADERS[loader]));
  const versions = encodeURIComponent(JSON.stringify([version]));
  const found = await ask(`/project/${encodeURIComponent(project)}/version?loaders=${loaders}&game_versions=${versions}`);
  if (!Array.isArray(found)) return null;
  return found.find(each => each.version_type === 'release') ?? found[0];
}

async function ask(path) {
  try {
    return JSON.parse(await bytes(await request(API + path, { headers: AGENT })));
  } catch (error) {
    throw failed(error.code === 'HOST_NOT_FOUND' ? 'not found on Modrinth' : 'Modrinth did not answer');
  }
}

async function download({ filename, url, hashes }) {
  const isExpected = JAR.test(filename)
    && URL.parse(url)?.origin === DOWNLOADS
    && /^[0-9a-f]{128}$/.test(hashes?.sha512);
  if (!isExpected) throw failed('unexpected file');

  const jar = await bytes(await request(url, { headers: AGENT, minutes: 5 }), LARGEST_JAR);
  if (createHash('sha512').update(jar).digest('hex') !== hashes.sha512) throw failed('the download was damaged');
  return jar;
}
