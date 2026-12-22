// Questions in the terminal. Keys and passwords are typed here, never given as arguments.
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { HOME, keys, load, save } from './config.mjs';
import { openDB } from './db.mjs';
import { goodName, setOwner } from './owner.mjs';
import { Wrong, serverFrom, settingsFrom, tryServer } from './choices.mjs';
import { inspect, serversOf } from './find.mjs';

function terminal() {
  let quiet = false;
  const output = new Writable({ write(part, _, done) { if (!quiet) process.stdout.write(part); done(); } });
  const rl = createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) }), lines = rl[Symbol.asyncIterator]();
  async function ask(question, { standard, ok = v => v.length > 0, hint = 'Try again.', secret = false } = {}) {
    for (;;) {
      process.stdout.write(`${question}${standard ? ` [${standard}]` : ''}: `);
      quiet = secret;
      const { value, done } = await lines.next();
      quiet = false;
      if (secret) process.stdout.write('\n');
      if (done) throw new Error('Stopped. Nothing was saved.');
      const answer = value.trim() || standard || '';
      if (ok(answer)) return answer;
      console.log(hint);
    }
  }
  return { ask, close: () => rl.close() };
}
const database = home => openDB(path.join(home, 'site.db'));

async function pickServer(ask, answers) {
  const found = await serversOf(answers).catch(() => []);
  if (!found.length) return { ...answers, server: await ask('Server ID') };
  found.forEach((s, i) => console.log(`  ${i + 1}  ${s.name}  ${s.address}`.replace(/[^\x20-\x7e]/g, '')));
  const { id, address } = found[await ask('Server', { standard: '1', ok: v => /^\d+$/.test(v) && +v >= 1 && +v <= found.length }) - 1];
  return { ...answers, server: id, address };
}
async function serverQuestions(ask) {
  console.log('\nWhere does the Minecraft server run?\n  1  exaroton\n  2  A host with a Pterodactyl panel\n  3  This computer\n  4  Another place, through RCON');
  const kind = await ask('Number', { ok: v => /^[1-4]$/.test(v) });
  if (kind === '1') return pickServer(ask, { host: 'exaroton', key: await ask('API key (exaroton.com/account)', { secret: true }) });
  if (kind === '2') {
    const a = await pickServer(ask, { host: 'pterodactyl', panel: new URL(await ask('Address of the panel', { ok: v => /^https:\/\/[^/]+/.test(v) && URL.canParse(v), hint: 'It starts with https://' })).origin, key: await ask('Client API key (Account, API credentials)', { secret: true }) });
    return { ...a, address: await ask('Address players type', { standard: a.address }) };
  }
  if (kind === '3') {
    const folder = await ask('Folder of the server', { ok: path.isAbsolute, hint: 'The full path.' }), seen = await inspect(folder);
    const run = await ask('Command that starts it', { standard: (seen?.run ?? ['java', '-Xmx4G', '-jar', 'server.jar', 'nogui']).map(w => /\s/.test(w) ? `"${w}"` : w).join(' ') });
    const eula = !seen || seen.eula || /^y/i.test(await ask('Do you agree to the Minecraft EULA (https://aka.ms/MinecraftEULA)? (y/n)'));
    return { host: 'local', folder, run, eula, address: await ask('Address', { standard: seen?.address ?? '127.0.0.1:25565' }) };
  }
  const answers = { host: 'rcon', address: await ask('Address of the server', { standard: '127.0.0.1:25565' }), rcon: await ask('Address of RCON', { standard: '127.0.0.1:25575' }), password: await ask('RCON password', { secret: true }) };
  const folder = await ask('Folder of the server on this computer, or -', { standard: '-', ok: v => v === '-' || path.isAbsolute(v), hint: 'The full path, or -' });
  return folder === '-' ? answers : { ...answers, folder };
}
async function ownerQuestions(ask, home) {
  const username = await ask('Your username', { ok: goodName, hint: '3 to 20 letters, numbers or _' });
  for (;;) {
    const password = await ask('Your password', { secret: true, ok: v => v.length >= 12, hint: 'At least 12 characters.' });
    if (await ask('Again', { secret: true }) !== password) { console.log('They were not the same.'); continue; }
    const db = database(home), what = await setOwner(db, (await keys(home)).pepper, { username, password });
    console.log(what === 'created' ? 'Owner created.' : 'Password changed. Every device was logged out.');
    return;
  }
}

export async function setup({ home = HOME } = {}) {
  const old = await load(home).catch(error => { if (error.code === 'ENOENT') return null; throw error; }), { ask, close } = terminal();
  try {
    if (old && !/^y/i.test(await ask('Settings exist. Replace the server in them? (y/n)'))) return;
    const name = await ask('Name of the server', { standard: old?.name, ok: v => v.length > 0 && v.length <= 40 }), answers = await serverQuestions(ask);
    const chosen = await serverFrom(answers), config = settingsFrom(chosen, { name, join: old?.join, origin: old?.origin }, old);
    process.stdout.write('\nAsking the server… ');
    const seen = await tryServer(chosen).catch(error => { if (error instanceof Wrong) return { state: error.message, failed: true }; throw error; });
    console.log(seen.state);
    if (seen.failed && !/^y/i.test(await ask('Save anyway? (y/n)'))) return;
    await save(path.join(home, 'config.json'), config);
    console.log(`Saved in ${home}`);
    if (!await database(home).prepare('SELECT person FROM owner').first()) await ownerQuestions(ask, home);
    console.log('\nStart the website with: npm start');
  } finally { close(); }
}
export async function password({ home = HOME } = {}) {
  await load(home);
  const { ask, close } = terminal();
  try { await ownerQuestions(ask, home); } finally { close(); }
}
/** A login from a new device waits for a yes. Without a second device, this is where it is given. */
export async function logins({ home = HOME } = {}) {
  await load(home);
  const db = database(home), now = Date.now();
  const { results } = await db.prepare('SELECT checks.id, checks.created, checks.device, checks.why, people.username FROM checks JOIN people ON people.id = checks.person WHERE checks.approved = 0 AND checks.expires > ? ORDER BY checks.created').bind(now).all();
  if (!results.length) return console.log('No login is waiting.');
  results.forEach((r, i) => console.log(`  ${i + 1}  ${r.username}  ${String(r.device ?? 'unknown device').replace(/[^\x20-\x7e]/g, '')}  ${Math.round((now - r.created) / 60000)} min ago`));
  const { ask, close } = terminal();
  try {
    const n = await ask('Number to approve, or 0', { ok: v => /^\d+$/.test(v) && +v <= results.length });
    if (+n) { await db.prepare('UPDATE checks SET approved = 1 WHERE id = ?').bind(results[n - 1].id).run(); console.log('Approved. The page continues by itself.'); }
  } finally { close(); }
}
