import { createHash } from 'node:crypto';
import { Refused } from '../hosts/errors.mjs';
import { bytes, request } from '../hosts/http.mjs';
import { JAR } from './common.mjs';
import { fromBuffer, zipText } from './archive.mjs';

const API = 'https://api.modrinth.com/v2', AGENT = { 'User-Agent': 'minecraft-server-platform' };
const JAR_LIMIT = 256 << 20;
const FAMILY = { Fabric: ['fabric'], Quilt: ['quilt', 'fabric'], NeoForge: ['neoforge'], Forge: ['forge'], Paper: ['paper', 'spigot', 'bukkit'] };

/** Which loader the server uses, from what it left in its folder. */
export async function software(x) {
  const own = x.host.about?.(), root = await x.files.entries('') ?? [], has = n => root.some(e => e.name === n);
  const libraries = has('libraries') ? (await x.files.entries('libraries/net') ?? []).map(e => e.name) : [];
  const word = Object.keys(FAMILY).sort((a, b) => b.length - a.length).find(k => own?.loader?.toLowerCase().includes(k.toLowerCase())) ?? (/purpur|spigot|bukkit|folia/i.test(own?.loader ?? '') ? 'Paper' : null);
  const loader = word ?? (has('.fabric') || libraries.includes('fabricmc') ? 'Fabric' : libraries.includes('neoforged') ? 'NeoForge' : libraries.includes('minecraftforge') ? 'Forge' : has('plugins') ? 'Paper' : 'Minecraft');
  const level = await x.level().catch(() => null), version = level && (await x.nbt(`${level}/level.dat`))?.Data?.Version?.Name;
  return { loader, version: typeof version === 'string' && /^[\w.-]{1,24}$/.test(version) ? version : own?.version ?? null, folder: loader === 'Paper' ? 'plugins' : 'mods' };
}

export async function describe(jar) {
  const source = fromBuffer(jar), cut = (v, n) => v == null ? null : String(v).slice(0, n), nothing = { name: null, version: null, id: null, description: null };
  try {
    const fabric = await zipText(source, 'fabric.mod.json');
    if (fabric) { const m = JSON.parse(fabric.replace(/[\x00-\x1f]+/g, ' ')); return { name: cut(m.name || m.id, 80), version: cut(m.version, 40), id: cut(m.id, 64), description: cut(m.description, 220) }; }
    const toml = await zipText(source, 'META-INF/neoforge.mods.toml') ?? await zipText(source, 'META-INF/mods.toml'), yaml = toml ? null : await zipText(source, 'paper-plugin.yml') ?? await zipText(source, 'plugin.yml');
    const key = k => (toml ? new RegExp(`^\\s*${k}\\s*=\\s*(?:'''|"""|["'])([^"'\\n]*)`, 'm') : new RegExp(`^${k}:\\s*["']?([^"'\\n]*)`, 'm')).exec(toml ?? yaml ?? '')?.[1].trim() || null;
    if (toml) return { name: cut(key('displayName') ?? key('modId'), 80), version: /^\$/.test(key('version') ?? '') ? null : cut(key('version'), 40), id: cut(key('modId'), 64), description: cut(key('description'), 220) };
    if (yaml) return { name: cut(key('name'), 80), version: cut(key('version'), 40), id: cut(key('name')?.toLowerCase(), 64), description: cut(key('description'), 220) };
  } catch { /* a jar without readable details is still listed */ }
  return nothing;
}

export function modPages(x, backupFirst) {
  const seen = new Map();   // a jar is opened once
  async function list() {
    const about = await software(x), mods = [];
    for (const [folder, enabled] of [[about.folder, true], [`${about.folder}/disabled`, false]]) {
      const jars = (await x.files.entries(folder) ?? []).filter(e => !e.folder && JAR.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
      for (const e of jars) {
        const key = `${e.name}:${e.size}:${e.modified}`;
        if (!seen.has(key)) { const jar = await x.files.read(`${folder}/${e.name}`, JAR_LIMIT); if (jar) seen.set(key, await describe(jar)); }
        mods.push({ file: e.name, enabled, size: e.size, ...seen.get(key) });
      }
    }
    return { ...about, mods };
  }
  const ask = async path => { try { return JSON.parse(await bytes(await request(API + path, { headers: AGENT }))); } catch (error) { throw new Refused(error.code === 'HOST_NOT_FOUND' ? 'INSTALL_FAILED: not found on Modrinth' : 'INSTALL_FAILED: Modrinth did not answer'); } };
  return {
    list,
    async mods() { const { folder, ...found } = await list(); return { ...found, running: await x.running() }; },
    async 'mod-toggle'({ file, enabled }) {
      await x.mustBeOff();
      const { folder } = await software(x), off = `${folder}/disabled`, [from, to] = enabled ? [off, folder] : [folder, off];
      const check = async () => { const there = await x.exists(`${from}/${file}`); if (!there || there.folder || await x.exists(`${to}/${file}`)) throw new Refused('INVALID_MOD'); };
      await check();
      await backupFirst();
      await x.mustBeOff(); await check();
      await x.folder(off);
      await x.files.move(`${from}/${file}`, `${to}/${file}`);
      return { done: true };
    },
    async 'mod-install'({ slug }) {
      await x.mustBeOff();
      const about = await list();
      if (!FAMILY[about.loader] || !about.version) throw new Refused('INSTALL_FAILED: this server has no mod loader');
      const query = `?loaders=${encodeURIComponent(JSON.stringify(FAMILY[about.loader]))}&game_versions=${encodeURIComponent(JSON.stringify([about.version]))}`;
      const files = [], asked = new Set(), ids = new Set(about.mods.map(m => m.id).filter(Boolean));
      async function collect(project, needed) {
        if (asked.has(project) || asked.size > 20) return;
        asked.add(project);
        const versions = await ask(`/project/${encodeURIComponent(project)}/version${query}`);
        const pick = Array.isArray(versions) && (versions.find(v => v.version_type === 'release') ?? versions[0]), file = pick && (pick.files.find(f => f.primary) ?? pick.files[0]);
        if (!file) throw new Refused(`INSTALL_FAILED: no version of ${needed ? 'a needed mod' : slug} for ${about.loader} ${about.version}`);
        if (!JAR.test(file.filename) || URL.parse(file.url)?.origin !== 'https://cdn.modrinth.com' || !/^[0-9a-f]{128}$/.test(file.hashes?.sha512)) throw new Refused('INSTALL_FAILED: unexpected file');
        const jar = await bytes(await request(file.url, { headers: AGENT, minutes: 5 }), JAR_LIMIT);
        if (createHash('sha512').update(jar).digest('hex') !== file.hashes.sha512) throw new Refused('INSTALL_FAILED: the download was damaged');
        const { id } = await describe(jar);
        if (id && ids.has(id)) { if (!needed) throw new Refused('INSTALL_FAILED: already installed'); return; }
        if (id) ids.add(id);
        files.push([file.filename, jar]);
        for (const d of pick.dependencies ?? []) if (d.dependency_type === 'required' && d.project_id) await collect(d.project_id, true);
      }
      await collect(slug, false);
      await backupFirst();
      await x.mustBeOff();
      await x.folder(about.folder);
      for (const [name, jar] of files) { if (await x.exists(`${about.folder}/${name}`)) throw new Refused('NAME_TAKEN'); await x.files.put(`${about.folder}/${name}`, jar); }
      return { done: true };
    },
  };
}
