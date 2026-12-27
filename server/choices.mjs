// Answers become settings here, for the setup page and for the terminal alike.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { check } from './config.mjs';
import { hasJava, inspect } from './find.mjs';
import { Wrong } from './wrong.mjs';

const LONGEST_NAME = 40;
const USUAL_ADDRESS = '127.0.0.1:25565';
const PANEL_ADDRESS = /^https:\/\/[^/\s]+|^http:\/\/(localhost|127\.0\.0\.1)\b/;
const READERS = { exaroton: exarotonFrom, pterodactyl: pterodactylFrom, local: localFrom, rcon: rconFrom };

/** What the settings check says about a field, in words for the person who filled it in. */
const FIELD_PROBLEMS = [
  [/"origin"/, 'origin', 'The address starts with https:// and has nothing after the name.'],
  [/"join"/, 'join', 'That is not an address players can type.'],
];

/** old: the settings in use. An empty key means: keep the one that is saved, for the same host only. */
export async function serverFrom(answers, old = null) {
  const texts = Object.fromEntries(Object.entries(answers).map(([field, value]) => [field, lineOf(value)]));
  if (!Object.hasOwn(READERS, texts.host ?? '')) throw new Wrong('host', 'Choose where the server runs.');

  const saved = old?.host === texts.host ? old : {};
  const agreesToEula = answers.eula === true;
  return READERS[texts.host](texts, saved, agreesToEula);
}

function exarotonFrom(texts, saved) {
  return {
    host: 'exaroton',
    key: needed(texts.key || saved.key, 'key', 'Paste the API key.'),
    server: needed(texts.server, 'server', 'Choose the server.'),
  };
}

function pterodactylFrom(texts, saved) {
  if (!PANEL_ADDRESS.test(texts.panel)) throw new Wrong('panel', 'The address starts with https://');
  const panel = new URL(texts.panel).origin;
  const savedKey = saved.panel === panel ? saved.key : '';
  const server = {
    host: 'pterodactyl',
    panel,
    key: needed(texts.key || savedKey, 'key', 'Paste the API key.'),
    server: needed(texts.server, 'server', 'Choose the server.'),
  };
  return texts.address ? { ...server, address: texts.address } : server;
}

async function localFrom(texts, saved, agreesToEula) {
  const folder = placeOf(texts.folder);
  if (!path.isAbsolute(folder)) throw new Wrong('folder', 'Give the full path of the folder.');
  const found = await inspect(folder, texts.memory ? { memory: Number(texts.memory) } : {});
  if (!found && !texts.run) throw new Wrong('folder', 'There is no Minecraft server in this folder.');

  const run = texts.run ? words(texts.run) : found.run;
  if (!run) throw new Wrong('run', 'The program was not found. Type the command that starts the server.');
  const usesPlainJava = /^java$/i.test(run[0]);
  if (usesPlainJava && !await hasJava()) throw new Wrong('folder', 'Java is missing. Install it from adoptium.net, then try again.');

  if (found && !found.eula) await agreeToEula(folder, agreesToEula);
  return { host: 'local', folder, run, address: texts.address || found?.address || USUAL_ADDRESS };
}

async function agreeToEula(folder, agrees) {
  if (!agrees) throw new Wrong('eula', 'The server only starts after you agree to the Minecraft EULA.');
  await writeFile(path.join(folder, 'eula.txt'), 'eula=true\n');
}

function rconFrom(texts, saved) {
  const folder = placeOf(texts.folder);
  if (folder && !path.isAbsolute(folder)) throw new Wrong('folder', 'Give the full path of the folder.');
  const savedPassword = saved.rcon === texts.rcon ? saved.password : '';
  const server = {
    host: 'rcon',
    address: needed(texts.address, 'address', 'Give the address of the server.'),
    rcon: needed(texts.rcon, 'rcon', 'Give the address of RCON.'),
    password: needed(texts.password || savedPassword, 'password', 'Give the RCON password.'),
  };
  return folder ? { ...server, folder } : server;
}

function needed(value, field, message) {
  if (!value) throw new Wrong(field, message);
  return value;
}

/** "C:\My server\java.exe" -jar x.jar : quotes keep a name with spaces together. */
export function words(line) {
  const matches = line.matchAll(/"([^"]*)"|(\S+)/g);
  return [...matches].map(([, quoted, plain]) => quoted ?? plain);
}

/** Windows copies a path with quotes around it. */
function placeOf(value) {
  return lineOf(value).replace(/^"(.*)"$/, '$1');
}

function lineOf(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function settingsFrom(server, { name, join, origin, port }, old = null) {
  const shownName = lineOf(name);
  if (!shownName || shownName.length > LONGEST_NAME) throw new Wrong('name', 'Give a name of at most 40 characters.');

  const settings = {
    ...old,
    name: shownName,
    join: lineOf(join) || null,
    origin: lineOf(origin).replace(/\/+$/, '') || null,
    ...(port ? { port } : {}),
    server,
  };
  try {
    return check(settings);
  } catch (error) {
    const [, field, message] = FIELD_PROBLEMS.find(([pattern]) => pattern.test(error.message)) ?? [null, null, error.message];
    throw new Wrong(field, message);
  }
}
