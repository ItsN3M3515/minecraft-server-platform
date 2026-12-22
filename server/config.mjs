import { randomBytes } from 'node:crypto';
import { mkdir, open, readFile, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { demo } from './hosts/demo.mjs';
import { exaroton } from './hosts/exaroton.mjs';
import { local } from './hosts/local.mjs';
import { pterodactyl } from './hosts/pterodactyl.mjs';
import { rcon } from './hosts/rcon.mjs';

export const HOSTS = { exaroton, pterodactyl, local, rcon };
export const HOME = path.resolve(process.env.PANEL_HOME ?? path.join(import.meta.dirname, '../private'));
const LOOPBACK = ['127.0.0.1', '::1'];
const text = (v, max = 200) => typeof v === 'string' && v.length > 0 && v.length <= max;

/** A new file beside the old one, then swapped in: a crash never leaves half a file. */
export async function save(file, content) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomBytes(6).toString('hex')}`;
  const out = await open(temporary, 'wx', 0o600);
  try {
    try { await out.writeFile(typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n'); await out.sync(); } finally { await out.close(); }
    await rename(temporary, file);
  } catch (error) { await unlink(temporary).catch(() => {}); throw error; }
}
async function readPrivate(file) {
  if (process.platform !== 'win32' && (await stat(file)).mode & 0o077) throw new Error(`${file} holds keys and others can read it. Run: chmod 600 ${file}`);
  const content = await readFile(file, 'utf8');
  // The parser's own message would quote a key.
  try { return JSON.parse(content); } catch { throw new Error(`${file} is not valid JSON`); }
}

export function check(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('The settings must be one object');
  const c = { listen: '127.0.0.1', port: 8790, origin: null, join: null, map: null, discord: null, turnstile: null, ...config, backups: { keep: 20, ...config.backups } };
  if (!text(c.name, 40)) throw new Error('"name" is missing');
  if (!Number.isInteger(c.port) || c.port < 0 || c.port > 65535) throw new Error('"port" is a number up to 65535');
  if (c.origin !== null && !(text(c.origin) && URL.parse(c.origin)?.protocol === 'https:' && new URL(c.origin).origin === c.origin)) throw new Error('"origin" is null or https:// and a name, without a / at the end');
  // Passwords and session cookies never cross a network without encryption.
  if (!LOOPBACK.includes(c.listen)) throw new Error('"listen" is 127.0.0.1 or ::1. Put a reverse proxy with https in front of it');
  if (c.join !== null && !(text(c.join, 100) && /^[\w.:[\]-]+$/.test(c.join))) throw new Error('"join" is null or the address players type');
  if (c.map !== null && !/^https?:$/.test(URL.parse(c.map?.address)?.protocol ?? '')) throw new Error('"map.address" is the http(s) address of BlueMap');
  if (c.discord !== null && !['owner', 'clientId', 'clientSecret', 'publicKey', 'guild', 'channel'].every(k => text(c.discord[k]))) throw new Error('"discord" needs owner, clientId, clientSecret, publicKey, guild and channel');
  if (c.turnstile !== null && !['siteKey', 'secret'].every(k => text(c.turnstile[k]))) throw new Error('"turnstile" needs siteKey and secret');
  if (!Number.isInteger(c.backups.keep) || c.backups.keep < 2 || c.backups.keep > 1000) throw new Error('"backups.keep" is a number from 2 to 1000');
  if (!Object.hasOwn(HOSTS, c.server?.host)) throw new Error(`"server.host" is one of ${Object.keys(HOSTS).join(', ')}`);
  return c;
}
export const load = async (home = HOME) => check(await readPrivate(path.join(home, 'config.json')));

export function connect({ host, ...options }) { return (host === 'demo' ? demo : HOSTS[host])(options); }

const newKeys = () => Object.fromEntries(['host', 'site', 'pepper'].map(k => [k, randomBytes(32).toString('hex')]));
/** The website's own keys. Losing them logs everyone out and makes every password unusable, so a damaged file stops the start. */
export async function keys(home = HOME) {
  const file = path.join(home, 'keys.json');
  const found = await readPrivate(file).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
  if (found && !['host', 'site', 'pepper'].every(k => /^[0-9a-f]{64}$/.test(found[k]))) throw new Error(`${file} is damaged`);
  if (found) return found;
  const made = newKeys(); await save(file, made); return made;
}
export const temporaryKeys = newKeys;
