// What the activity list says about a change made through the panel's pages.
// File contents and passwords never go in it.

const EVENTS = {
  console: 'console command',
  players: 'players',
  'files/content': 'file saved',
  'files/action': 'files',
  settings: 'settings',
  gamerules: 'game rule',
  mods: 'mods',
  updates: 'updates',
  backups: 'backup',
  worlds: 'worlds',
};

const DETAILS = {
  console: body => body.text,
  players: body => words(body.action, body.name),
  'files/content': body => body.path,
  'files/action': body => words(body.action, body.path, body.name),
  settings: body => settingsText(body.values),
  gamerules: body => words(body.name, body.value),
  mods: modText,
  updates: updateText,
  backups: backupText,
  worlds: body => 'title' in body ? words('add', body.title) : words('switch to', body.name),
};

/** Gives { event, detail }. */
export function describeRelay(url, route, body) {
  const asked = name => url.searchParams.get(name) ?? '';
  if (route.isUpload) return { event: 'upload', detail: oneLine(words(asked('path'), asked('name'))) };
  if (route.isDownload) return { event: 'download', detail: oneLine(route.name === 'world/download' ? 'the world' : asked('path')) };
  return { event: EVENTS[route.name], detail: oneLine(DETAILS[route.name](body)) };
}

function settingsText(values) {
  if (!values || typeof values !== 'object') return '';
  const isSecret = name => /pass|secret|token|seed/i.test(name);
  return Object.entries(values).map(([name, value]) => isSecret(name) ? name : `${name}=${value}`).join(', ');
}

function modText(body) {
  if ('slug' in body) return words('install', body.slug);
  return words(body.enabled ? 'turn on' : 'turn off', body.file);
}

function updateText(body) {
  if (!('auto' in body)) return 'update now';
  return words('turn', body.auto ? 'on' : 'off', 'automatic updates');
}

function backupText(body) {
  if (!('id' in body)) return words('make', body.label);
  return words(body.full === true ? 'restore world, mods and version' : 'restore', body.id);
}

/** Joins the readable parts; a list or an object sent in place of a word is left out. */
const words = (...parts) => parts.filter(part => ['string', 'number', 'boolean'].includes(typeof part)).join(' ');
const oneLine = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ');
