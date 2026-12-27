// The Settings page: the values in server.properties that the website may change.
import { isUtf8 } from 'node:buffer';
import { Refused } from '../hosts/errors.mjs';
import { version } from './names.mjs';
import { readProperties, setProperties } from './properties.mjs';

const FILE = 'server.properties';
const LONGEST_MESSAGE = 150;
const CHOICES = {
  gamemode: ['survival', 'creative', 'adventure', 'spectator'],
  difficulty: ['peaceful', 'easy', 'normal', 'hard'],
};
const RANGES = {
  'max-players': [1, 200],
  'spawn-protection': [0, 64],
  'view-distance': [3, 32],
  'simulation-distance': [3, 32],
  'player-idle-timeout': [0, 1440],
  'max-world-size': [1, 29999984],
};

export function settingPages(server) {
  return {
    settings: () => settingsPage(server),
    'settings-save': request => saveSettings(server, request),
  };
}

async function settingsPage(server) {
  const text = await settingsText(server);
  return { properties: readProperties(text), mtime: version(text), running: await server.running() };
}

export async function settingsText(server) {
  const text = await server.text(FILE);
  if (text === null) throw new Refused('SETTINGS_UNAVAILABLE');
  return text;
}

async function saveSettings(server, { values, mtime }) {
  const areValid = Object.entries(values).every(([key, value]) => isValidSetting(key, value));
  if (!areValid) throw new Refused('INVALID_SETTING');
  const text = await settingsToChange(server);
  if (version(text) !== mtime) throw new Refused('FILE_CHANGED');

  const backup = await server.keepCopy(FILE, Buffer.from(text));
  const next = setProperties(text, values);
  await server.files.put(FILE, Buffer.from(next));
  return { saved: true, mtime: version(next), backup };
}

export function isValidSetting(key, value) {
  if (key === 'motd') return value.length <= LONGEST_MESSAGE;
  if (CHOICES[key]) return CHOICES[key].includes(value);
  if (!RANGES[key]) return ['true', 'false'].includes(value);

  const [least, most] = RANGES[key];
  return /^\d{1,8}$/.test(value) && Number(value) >= least && Number(value) <= most;
}

/** The text to change. In another encoding the other lines would be damaged. */
export async function settingsToChange(server) {
  const data = await server.files.read(FILE);
  if (data === null) throw new Refused('SETTINGS_UNAVAILABLE');
  if (!isUtf8(data)) throw new Refused('EDIT_DENIED');
  return data.toString('utf8');
}
