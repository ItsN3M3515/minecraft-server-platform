// Answers become settings here, for the setup page and for the terminal alike.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { check, connect } from './config.mjs';
import { hasJava, inspect } from './find.mjs';

/** What is wrong, and which answer it is about. */
export class Wrong extends Error { constructor(field, message) { super(message); this.field = field; } }
const TEXTS = { HOST_KEY_REFUSED: ['key', 'The key or password was refused.'], HOST_NOT_FOUND: ['server', 'That server was not found.'], HOST_UNREACHABLE: [null, 'No answer from that address.'], HOST_RATE_LIMIT: [null, 'The host asks to wait. Try again in a minute.'] };
export const explain = (error, host) => { const [field, message] = TEXTS[error?.code] ?? [null, 'The host gave an answer that could not be read.']; return new Wrong(host === 'rcon' && field === 'key' ? 'password' : field, message); };

/** "C:\My server\java.exe" -jar x.jar : quotes keep a name with spaces together. */
export const words = line => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(m => m[1] ?? m[2]);
const line = v => typeof v === 'string' ? v.trim() : '';
// Windows copies a path with quotes around it.
const place = v => line(v).replace(/^"(.*)"$/, '$1');

/** old: the settings in use. An empty key means: keep the one that is saved, for the same host only. */
export async function serverFrom(answers, old = null) {
  const a = Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, line(v)])), had = old?.host === a.host ? old : {};
  const need = (field, message, value = a[field]) => { if (!value) throw new Wrong(field, message); return value; };
  switch (a.host) {
    case 'exaroton': return { host: 'exaroton', key: need('key', 'Paste the API key.', a.key || had.key), server: need('server', 'Choose the server.') };
    case 'pterodactyl': {
      if (!/^https:\/\/[^/\s]+|^http:\/\/(localhost|127\.0\.0\.1)\b/.test(a.panel)) throw new Wrong('panel', 'The address starts with https://');
      const panel = new URL(a.panel).origin, key = a.key || (had.panel === panel ? had.key : '');
      return { host: 'pterodactyl', panel, key: need('key', 'Paste the API key.', key), server: need('server', 'Choose the server.'), ...(a.address ? { address: a.address } : {}) };
    }
    case 'local': {
      const folder = place(a.folder);
      if (!path.isAbsolute(folder)) throw new Wrong('folder', 'Give the full path of the folder.');
      const seen = await inspect(folder, a.memory ? { memory: Number(a.memory) } : {}), run = a.run ? words(a.run) : seen?.run;
      if (!seen && !a.run) throw new Wrong('folder', 'There is no Minecraft server in this folder.');
      if (!run) throw new Wrong('run', 'The program was not found. Type the command that starts the server.');
      if (/^java$/i.test(run[0]) && !await hasJava()) throw new Wrong('folder', 'Java is missing. Install it from adoptium.net, then try again.');
      if (seen && !seen.eula) {
        if (answers.eula !== true) throw new Wrong('eula', 'The server only starts after you agree to the Minecraft EULA.');
        await writeFile(path.join(folder, 'eula.txt'), 'eula=true\n');
      }
      return { host: 'local', folder, run, address: a.address || seen?.address || '127.0.0.1:25565' };
    }
    case 'rcon': {
      const folder = place(a.folder);
      if (folder && !path.isAbsolute(folder)) throw new Wrong('folder', 'Give the full path of the folder.');
      return { host: 'rcon', address: need('address', 'Give the address of the server.'), rcon: need('rcon', 'Give the address of RCON.'), password: need('password', 'Give the RCON password.', a.password || (had.rcon === a.rcon ? had.password : '')), ...(folder ? { folder } : {}) };
    }
    default: throw new Wrong('host', 'Choose where the server runs.');
  }
}

export function settingsFrom(server, { name, join, origin, port }, old = null) {
  const at = line(origin).replace(/\/+$/, '');
  if (!line(name) || line(name).length > 40) throw new Wrong('name', 'Give a name of at most 40 characters.');
  try { return check({ ...old, name: line(name), join: line(join) || null, origin: at || null, ...(port ? { port } : {}), server }); }
  catch (error) { throw new Wrong(/"origin"/.test(error.message) ? 'origin' : /"join"/.test(error.message) ? 'join' : null, /"origin"/.test(error.message) ? 'The address starts with https:// and has nothing after the name.' : /"join"/.test(error.message) ? 'That is not an address players can type.' : error.message); }
}

/** Asks the server itself. Answers its state, or throws what is wrong. */
export async function tryServer(server) {
  let host;
  try { host = connect(server); } catch (error) { throw new Wrong(null, error.message); }
  try {
    const seen = await host.status();
    // The game's own answer needs no password, so RCON is asked too.
    if (server.host === 'rcon' && seen.state === 'online') await host.quiet('list');
    if (seen.state === 'unknown') throw new Wrong(null, 'The server gave no clear answer.');
    return { state: seen.state, elsewhere: seen.elsewhere === true };
  } catch (error) { throw error instanceof Wrong ? error : explain(error, server.host); }
}
