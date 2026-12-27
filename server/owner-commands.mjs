// npm run password and npm run logins: what the owner does at the computer itself.
import { isUsername } from '../site/src/input.js';
import { HOME, load } from './config.mjs';
import { openSiteDB } from './db.mjs';
import { SHORTEST_PASSWORD, setOwner } from './owner.mjs';
import { siteKeys } from './site-keys.mjs';
import { openTerminal, plain } from './terminal.mjs';

const MINUTE = 60_000;
const WAITING_LOGINS = 'SELECT checks.id, checks.created, checks.device, checks.why, people.username FROM checks JOIN people ON people.id = checks.person WHERE checks.approved = 0 AND checks.expires > ? ORDER BY checks.created';

export async function password({ home = HOME } = {}) {
  await load(home);
  const terminal = openTerminal();
  try {
    await askOwner(terminal, home);
  } finally {
    terminal.close();
  }
}

export async function askOwner({ ask }, home) {
  const username = await ask('Your username', { ok: isUsername, hint: '3 to 20 letters, numbers or _' });
  const newPassword = await askNewPassword(ask);
  const { pepper } = await siteKeys(home);
  const what = await setOwner(openSiteDB(home), pepper, { username, password: newPassword });
  console.log(what === 'created' ? 'Owner created.' : 'Password changed. Every device was logged out.');
}

async function askNewPassword(ask) {
  const isLongEnough = answer => answer.length >= SHORTEST_PASSWORD;
  for (;;) {
    const first = await ask('Your password', { secret: true, ok: isLongEnough, hint: 'At least 12 characters.' });
    const second = await ask('Again', { secret: true });
    if (first === second) return first;
    console.log('They were not the same.');
  }
}

/** A login from a new device waits for a yes. Without a second device, this is where it is given. */
export async function logins({ home = HOME } = {}) {
  await load(home);
  const db = openSiteDB(home);
  const now = Date.now();
  const { results: waiting } = await db.prepare(WAITING_LOGINS).bind(now).all();
  if (!waiting.length) return console.log('No login is waiting.');

  waiting.forEach((login, index) => console.log(`  ${index + 1}  ${describe(login, now)}`));
  const number = await askNumber(waiting.length);
  if (number === 0) return;
  await db.prepare('UPDATE checks SET approved = 1 WHERE id = ?').bind(waiting[number - 1].id).run();
  console.log('Approved. The page continues by itself.');
}

function describe({ username, device, created }, now) {
  const shownDevice = plain(String(device ?? 'unknown device'));
  return `${username}  ${shownDevice}  ${Math.round((now - created) / MINUTE)} min ago`;
}

async function askNumber(highest) {
  const { ask, close } = openTerminal();
  try {
    const isInList = answer => /^\d+$/.test(answer) && Number(answer) <= highest;
    return Number(await ask('Number to approve, or 0', { ok: isInList }));
  } finally {
    close();
  }
}
