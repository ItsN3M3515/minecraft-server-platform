// Finds Minecraft servers on this computer and works out what starts them.
import { execFile } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const GB = 2 ** 30;
const MEMORY_STEPS = [1, 2, 3, 4, 6, 8, 12, 16];
const USUAL_PORT = '25565';
const FORGE_LOADERS = ['net/neoforged/neoforge', 'net/minecraftforge/forge'];
// The loader comes first: beside it there is often the plain server it needs.
const JARS = [
  /^fabric-server.*\.jar$/i,
  /^quilt-server.*\.jar$/i,
  /^(paper|purpur|folia|pufferfish|spigot|craftbukkit).*\.jar$/i,
  /^server\.jar$/i,
  /^minecraft_server.*\.jar$/i,
  /^(neo)?forge(?!.*installer).*\.jar$/i,
];
const NEVER_A_SERVER = /^(\.|\$|node_modules$|Library$|AppData$|Applications$|libraries$|Windows$|Program)/i;

/** Folders with a server.properties, near the home folder. It gives up after a few seconds, so it never hangs on a big disk. */
export async function findServers(roots = [os.homedir()], { depth = 4, seconds = 4, most = 20 } = {}) {
  const end = Date.now() + seconds * 1000;
  const found = [];
  let level = roots;

  for (let below = 0; below <= depth; below++) {
    const nextLevel = [];
    for (const folder of level) {
      if (Date.now() > end || found.length >= most) return found;
      const { isServer, subfolders } = await lookInto(folder);
      const server = isServer ? await inspect(folder) : null;
      if (server) found.push(server);
      nextLevel.push(...subfolders);
    }
    level = nextLevel;
  }
  return found;
}

/** Folders inside a server are not looked at. */
async function lookInto(folder) {
  const entries = await entriesOf(folder);
  const isServer = entries.some(entry => entry.isFile() && entry.name === 'server.properties');
  if (isServer) return { isServer, subfolders: [] };

  const subfolders = entries.filter(entry => entry.isDirectory() && !NEVER_A_SERVER.test(entry.name));
  return { isServer, subfolders: subfolders.map(entry => path.join(folder, entry.name)) };
}

/** What starts the server in this folder, or null when there is no server in it. */
export async function inspect(folder, { memory = usualMemory(), windows = process.platform === 'win32' } = {}) {
  const names = (await entriesOf(folder)).filter(entry => entry.isFile()).map(entry => entry.name);
  const program = await findForge(folder, names, windows) ?? findJar(names);
  if (!program && !names.includes('server.properties')) return null;

  const properties = await textOf(path.join(folder, 'server.properties'));
  const port = /^server-port\s*=\s*(\d{1,5})\s*$/m.exec(properties)?.[1] ?? USUAL_PORT;
  const eula = await textOf(path.join(folder, 'eula.txt'));
  return {
    folder,
    name: path.basename(folder),
    program: program?.name ?? null,
    run: program && ['java', `-Xmx${memory}G`, ...program.words, 'nogui'],
    address: `127.0.0.1:${port}`,
    eula: /^\s*eula\s*=\s*true\s*$/mi.test(eula),
  };
}

/** Forge and NeoForge start from a file with arguments, one for each installed version. The newest counts. */
async function findForge(folder, names, windows) {
  const argumentsFile = `${windows ? 'win' : 'unix'}_args.txt`;
  for (const loader of FORGE_LOADERS) {
    for (const version of await newestFirst(path.join(folder, 'libraries', loader))) {
      const file = `libraries/${loader}/${version}/${argumentsFile}`;
      const isInstalled = await textOf(path.join(folder, file)) !== '';
      if (!isInstalled) continue;

      const ownArguments = names.includes('user_jvm_args.txt') ? ['@user_jvm_args.txt'] : [];
      return { name: 'Forge', words: [...ownArguments, '@' + file] };
    }
  }
  return null;
}

async function newestFirst(folder) {
  const versions = (await entriesOf(folder)).filter(entry => entry.isDirectory()).map(entry => entry.name);
  return versions.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).reverse();
}

function findJar(names) {
  for (const pattern of JARS) {
    const jar = names.find(name => pattern.test(name));
    if (jar) return { name: jar, words: ['-jar', jar] };
  }
  return null;
}

/** The amounts to choose from, in GB: at most three quarters of what the computer has. */
export function memoryChoices(total = os.totalmem()) {
  const most = Math.max(1, Math.floor(total / GB * 0.75));
  return MEMORY_STEPS.filter(amount => amount <= most);
}

/** Half of the memory, at most 4 GB, is a start that fits most servers. */
export function usualMemory(total = os.totalmem()) {
  const half = total / GB / 2;
  const fitting = memoryChoices(total).findLast(amount => amount <= half) ?? 1;
  return Math.min(4, fitting);
}

export function hasJava(command = 'java') {
  return new Promise(resolve => {
    execFile(command, ['-version'], { timeout: 15000, windowsHide: true }, error => resolve(!error));
  });
}

/** A folder or file that cannot be read counts as empty. */
function entriesOf(folder) {
  return readdir(folder, { withFileTypes: true }).catch(() => []);
}

function textOf(file) {
  return readFile(file, 'utf8').catch(() => '');
}
