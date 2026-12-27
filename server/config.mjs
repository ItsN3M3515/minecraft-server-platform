// The settings of the website (config.json in the private folder): where they are and what is allowed in them.
import path from 'node:path';
import { demo } from './hosts/demo.mjs';
import { exaroton } from './hosts/exaroton.mjs';
import { local } from './hosts/local.mjs';
import { pterodactyl } from './hosts/pterodactyl.mjs';
import { rcon } from './hosts/rcon.mjs';
import { readPrivate } from './private-files.mjs';

export const HOME = path.resolve(process.env.PANEL_HOME ?? path.join(import.meta.dirname, '../private'));
export const DEFAULT_PORT = 8790;

const HOSTS = { exaroton, pterodactyl, local, rcon };
const LOOPBACK = ['127.0.0.1', '::1'];
const DISCORD_KEYS = ['owner', 'clientId', 'clientSecret', 'publicKey', 'guild', 'channel'];
const TURNSTILE_KEYS = ['siteKey', 'secret'];
const DEFAULTS = { listen: '127.0.0.1', port: DEFAULT_PORT, origin: null, join: null, map: null, discord: null, turnstile: null };
const DEFAULT_BACKUPS = { keep: 20 };

/** What must be true, and what to say when it is not. The first problem is the one that is told. */
const RULES = [
  [settings => isText(settings.name, 40), '"name" is missing'],
  [settings => isWholeNumber(settings.port, 0, 65535), '"port" is a number up to 65535'],
  [settings => settings.origin === null || isHttpsOrigin(settings.origin), '"origin" is null or https:// and a name, without a / at the end'],
  // Passwords and session cookies never cross a network without encryption.
  [settings => LOOPBACK.includes(settings.listen), '"listen" is 127.0.0.1 or ::1. Put a reverse proxy with https in front of it'],
  [settings => settings.join === null || isJoinAddress(settings.join), '"join" is null or the address players type'],
  [settings => settings.map === null || isWebAddress(settings.map?.address), '"map.address" is the http(s) address of BlueMap'],
  [settings => settings.discord === null || hasTexts(settings.discord, DISCORD_KEYS), '"discord" needs owner, clientId, clientSecret, publicKey, guild and channel'],
  [settings => settings.turnstile === null || hasTexts(settings.turnstile, TURNSTILE_KEYS), '"turnstile" needs siteKey and secret'],
  [settings => isWholeNumber(settings.backups.keep, 2, 1000), '"backups.keep" is a number from 2 to 1000'],
  [settings => Object.hasOwn(HOSTS, settings.server?.host), `"server.host" is one of ${Object.keys(HOSTS).join(', ')}`],
];

export async function load(home = HOME) {
  return check(await readPrivate(path.join(home, 'config.json')));
}

/** The settings as they are when nobody has saved any yet: null. Damaged settings are still an error. */
export async function loadIfSaved(home) {
  try {
    return await load(home);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** The settings with the usual values filled in, or an error that names what is wrong. */
export function check(config) {
  const isObject = config && typeof config === 'object' && !Array.isArray(config);
  if (!isObject) throw new Error('The settings must be one object');

  const settings = { ...DEFAULTS, ...config, backups: { ...DEFAULT_BACKUPS, ...config.backups } };
  for (const [isRight, problem] of RULES) {
    if (!isRight(settings)) throw new Error(problem);
  }
  return settings;
}

function isText(value, longest = 200) {
  return typeof value === 'string' && value.length > 0 && value.length <= longest;
}

function isWholeNumber(value, lowest, highest) {
  return Number.isInteger(value) && value >= lowest && value <= highest;
}

function isHttpsOrigin(value) {
  if (!isText(value)) return false;
  const url = URL.parse(value);
  return url?.protocol === 'https:' && url.origin === value;
}

function isJoinAddress(value) {
  return isText(value, 100) && /^[\w.:[\]-]+$/.test(value);
}

function isWebAddress(value) {
  return /^https?:$/.test(URL.parse(value)?.protocol ?? '');
}

function hasTexts(object, names) {
  return names.every(name => isText(object[name]));
}

/** The connection to the Minecraft server that these settings describe. */
export function connect({ host, ...options }) {
  const open = host === 'demo' ? demo : HOSTS[host];
  return open(options);
}
