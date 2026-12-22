// Finds what a person would otherwise have to look up: servers on this computer and at a host.
import { execFile } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { apiAddress, call, json } from './hosts/http.mjs';

const list = folder => readdir(folder, { withFileTypes: true }).catch(() => []);
const text = file => readFile(file, 'utf8').catch(() => '');
// The loader comes first: beside it there is often the plain server it needs.
const JARS = [/^fabric-server.*\.jar$/i, /^quilt-server.*\.jar$/i, /^(paper|purpur|folia|pufferfish|spigot|craftbukkit).*\.jar$/i, /^server\.jar$/i, /^minecraft_server.*\.jar$/i, /^(neo)?forge(?!.*installer).*\.jar$/i];

/** Half of the memory, at most 4 GB, is a start that fits most servers. */
export const memoryChoices = (total = os.totalmem()) => { const most = Math.max(1, Math.floor(total / 2 ** 30 * 0.75)); return [1, 2, 3, 4, 6, 8, 12, 16].filter(n => n <= most); };
export const usualMemory = (total = os.totalmem()) => Math.min(4, memoryChoices(total).findLast(n => n <= total / 2 ** 31) ?? 1);

/** What starts the server in this folder, or null when there is no server in it. */
export async function inspect(folder, { memory = usualMemory(), windows = process.platform === 'win32' } = {}) {
  const names = (await list(folder)).filter(e => e.isFile()).map(e => e.name);
  let program = null;
  for (const loader of ['net/neoforged/neoforge', 'net/minecraftforge/forge']) {
    const versions = (await list(path.join(folder, 'libraries', loader))).filter(e => e.isDirectory()).map(e => e.name).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    for (const v of versions.reverse()) {
      const file = `libraries/${loader}/${v}/${windows ? 'win' : 'unix'}_args.txt`;
      if (!program && await text(path.join(folder, file))) program = [...(names.includes('user_jvm_args.txt') ? ['@user_jvm_args.txt'] : []), '@' + file];
    }
  }
  const jar = program ? null : JARS.map(j => names.find(n => j.test(n))).find(Boolean);
  if (jar) program = ['-jar', jar];
  if (!program && !names.includes('server.properties')) return null;
  const port = /^server-port\s*=\s*(\d{1,5})\s*$/m.exec(await text(path.join(folder, 'server.properties')))?.[1] ?? '25565';
  return { folder, name: path.basename(folder), program: jar ?? (program ? 'Forge' : null), run: program && ['java', `-Xmx${memory}G`, ...program, 'nogui'],
    address: `127.0.0.1:${port}`, eula: /^\s*eula\s*=\s*true\s*$/mi.test(await text(path.join(folder, 'eula.txt'))) };
}

const SKIP = /^(\.|\$|node_modules$|Library$|AppData$|Applications$|libraries$|Windows$|Program)/i;
/** Folders with a server.properties, near the home folder. It gives up after a few seconds, so it never hangs on a big disk. */
export async function findServers(roots = [os.homedir()], { depth = 4, seconds = 4, most = 20 } = {}) {
  const end = Date.now() + seconds * 1000, found = [];
  let level = roots;
  for (let d = 0; d <= depth && level.length; d++) {
    const next = [];
    for (const folder of level) {
      if (Date.now() > end || found.length >= most) return found;
      const entries = await list(folder);
      if (entries.some(e => e.isFile() && e.name === 'server.properties')) { const seen = await inspect(folder); if (seen) found.push(seen); continue; }
      for (const e of entries) if (e.isDirectory() && !SKIP.test(e.name)) next.push(path.join(folder, e.name));
    }
    level = next;
  }
  return found;
}

export const hasJava = (command = 'java') => new Promise(ok => execFile(command, ['-version'], { timeout: 15000, windowsHide: true }, error => ok(!error)));

/** The servers a key can reach: [{ id, name, address }]. */
export async function serversOf({ host, key, panel, api = 'https://api.exaroton.com/v1' }) {
  const line = v => typeof v === 'string' ? v.slice(0, 100) : '';
  if (host === 'exaroton') {
    const answer = json(await call(`${apiAddress(api)}/servers/`, { key }));
    return (Array.isArray(answer?.data) ? answer.data : []).map(s => ({ id: line(s?.id), name: line(s?.name), address: line(s?.address) }));
  }
  const found = [];
  for (let page = 1, pages = 1; page <= pages && page <= 10; page++) {
    const answer = json(await call(`${apiAddress(panel)}/api/client?page=${page}`, { key, headers: { Accept: 'Application/vnd.pterodactyl.v1+json' } }));
    pages = Number(answer?.meta?.pagination?.total_pages) || 1;
    for (const { attributes: a } of Array.isArray(answer?.data) ? answer.data : []) {
      const places = (a?.relationships?.allocations?.data ?? []).map(p => p.attributes), at = places.find(p => p?.is_default) ?? places[0];
      found.push({ id: line(a?.identifier), name: line(a?.name), address: at ? `${line(at.ip_alias) || line(at.ip)}:${Number(at.port)}` : '' });
    }
  }
  return found;
}
