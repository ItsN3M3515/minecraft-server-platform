// Setup in the browser. It runs only until the settings are saved, only for this computer, and
// only for the browser that was opened: its link works once and is traded for a cookie.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { randomHex, same, sha256 } from '../site/src/crypto.js';
import { HOME, keys, load, save } from './config.mjs';
import { Wrong, explain, serverFrom, settingsFrom, tryServer } from './choices.mjs';
import { openDB } from './db.mjs';
import { findServers, memoryChoices, serversOf, usualMemory } from './find.mjs';
import { goodName, setOwner } from './owner.mjs';
import { pageHeaders } from './pages.mjs';
import { startReal } from './start.mjs';

const here = name => path.join(import.meta.dirname, 'setup-page', name), site = name => path.join(import.meta.dirname, '../site/public', name);
const FILES = { '/setup.js': [here('setup.js'), 'text/javascript; charset=utf-8'], '/setup.css': [here('setup.css'), 'text/css; charset=utf-8'], '/styles.css': [site('styles.css'), 'text/css; charset=utf-8'],
  '/fonts/Monocraft.ttf': [site('fonts/Monocraft.ttf'), 'font/ttf'], '/icon.svg': [site('icon.svg'), 'image/svg+xml'], ...Object.fromEntries(['stone', 'dirt', 'deep'].map(n => [`/art/${n}.png`, [site(`art/${n}.png`), 'image/png']])) };
const HEADERS = pageHeaders({}), COOKIE = 'setup';

/** Opens a page in the usual browser. When that fails, the address in the window is still there. */
export function openPage(url) {
  if (process.env.PANEL_NO_BROWSER) return;
  const [command, ...args] = process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', url] : process.platform === 'darwin' ? ['open', url] : ['xdg-open', url];
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', () => {}); child.unref();
}

async function body(req) {
  const parts = []; let n = 0;
  for await (const part of req) { if ((n += part.length) > 65536) throw new Wrong(null, 'Too much text.'); parts.push(part); }
  let value = null; try { value = JSON.parse(Buffer.concat(parts)); } catch { /* below */ }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Wrong(null, 'The answers could not be read.');
  return value;
}

/** Answers { address, done, close }; done is fulfilled when everything is saved. */
export async function startWizard({ home = HOME, old = null, port = old?.port ?? 8790, find = findServers } = {}) {
  const db = openDB(path.join(home, 'site.db')), owned = Boolean(await db.prepare('SELECT person FROM owner').first());
  let ticket = randomHex(32), session = null, busy = false, finish;
  const done = new Promise(ok => { finish = ok; });
  const actions = {
    'GET /setup/state': async () => {
      const { key, password, run, ...server } = old?.server ?? {};
      return { owned, windows: process.platform === 'win32', memory: { choices: memoryChoices(), usual: usualMemory() },
        // Saved keys stay here; the page only learns that there is one.
        settings: old && { name: old.name, join: old.join, origin: old.origin, saved: Boolean(key || password), server: { ...server, ...(run ? { run: run.map(w => /\s/.test(w) ? `"${w}"` : w).join(' ') } : {}) } } };
    },
    'GET /setup/found': async () => ({ servers: await find() }),
    'POST /setup/servers': async a => {
      const chosen = await serverFrom({ ...a, server: 'x' }, old?.server);
      try { return { servers: await serversOf(chosen) }; } catch (error) { throw explain(error, chosen.host); }
    },
    'POST /setup/save': async a => {
      if (!owned && !goodName(a.username)) throw new Wrong('username', '3 to 20 letters, numbers or _');
      if (!owned && (typeof a.password2 !== 'string' || a.password2.length < 12)) throw new Wrong('password2', 'At least 12 characters.');
      const server = await serverFrom(a, old?.server), config = settingsFrom(server, { ...a, port: address.port }, old);
      let seen = null;
      try { seen = await tryServer(server); } catch (error) { if (a.anyway !== true || error.field) throw Object.assign(error, { skippable: !error.field }); }
      const { pepper } = await keys(home);
      await save(path.join(home, 'config.json'), config);
      if (!owned) await setOwner(db, pepper, { username: a.username, password: a.password2 });
      return { saved: true, elsewhere: seen?.elsewhere === true };
    },
  };
  const server = http.createServer(async (req, res) => {
    const send = (code, value, more = {}) => res.writeHead(code, { ...HEADERS, 'content-type': 'application/json', ...more }).end(JSON.stringify(value));
    try {
      const { host } = req.headers, url = URL.parse(req.url, `http://${host}`);
      if (host !== `127.0.0.1:${address.port}` || url?.host !== host) return res.writeHead(421).end();
      if (req.method === 'GET' && FILES[url.pathname]) { const [file, type] = FILES[url.pathname]; return res.writeHead(200, { ...HEADERS, 'content-type': type }).end(await readFile(file)); }
      const given = url.searchParams.get('ticket');
      if (req.method === 'GET' && url.pathname === '/' && ticket && given && same(given, ticket)) {
        ticket = null; const token = randomHex(32); session = await sha256(token);
        return res.writeHead(303, { ...HEADERS, location: '/', 'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict` }).end();
      }
      const token = (req.headers.cookie ?? '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) ?? '';
      if (!session || !same(await sha256(token), session)) return res.writeHead(403, { ...HEADERS, 'content-type': 'text/plain; charset=utf-8' }).end('This setup link was already used or is not complete. Close the setup window and start it again.');
      if (req.method === 'GET' && url.pathname === '/') return res.writeHead(200, { ...HEADERS, 'content-type': 'text/html; charset=utf-8' }).end(await readFile(here('index.html')));
      const action = actions[`${req.method} ${url.pathname}`];
      if (!action) return send(404, { message: 'Not found' });
      if (req.method === 'GET') return send(200, await action());
      if (req.headers.origin !== `http://${host}` || req.headers['content-type'] !== 'application/json') return send(403, { message: 'Refused' });
      if (busy) return send(409, { message: 'Still checking.' });
      busy = true;
      try {
        const answer = await action(await body(req));
        send(200, answer, { connection: 'close' });
        if (answer.saved) res.once('close', finish);
      } finally { busy = false; }
    } catch (error) {
      if (!(error instanceof Wrong)) console.error('Setup:', error?.message);
      if (!res.headersSent) send(error instanceof Wrong ? 400 : 500, { field: error.field ?? null, message: error instanceof Wrong ? error.message : 'Something went wrong. The setup window says what.', skippable: error.skippable === true });
      else res.destroy();
    }
  });
  const listen = at => new Promise((ok, bad) => server.once('error', bad).listen(at, '127.0.0.1', () => { server.off('error', bad); ok(); }));
  // Another program may already use the usual number; the next free one is then saved in the settings.
  for (let i = 0; ; i++) try { await listen(port && port + i); break; } catch (error) { if (error.code !== 'EADDRINUSE' || i === 9 || old) throw error; }
  const address = server.address();
  return { port: address.port, address: `http://127.0.0.1:${address.port}/?ticket=${ticket}`, done, close: () => new Promise(ok => { server.closeAllConnections(); server.close(() => { db.close(); ok(); }); }) };
}

const read = async home => load(home).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
async function hasOwner(home) { const db = openDB(path.join(home, 'site.db')); try { return Boolean(await db.prepare('SELECT person FROM owner').first()); } finally { db.close(); } }
/** Is it this website that already answers there? */
async function running(port) {
  try { return typeof (await (await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(3000) })).json())?.server?.state === 'string'; } catch { return false; }
}

/** What the start files do: set up when needed, then start and show the website. */
export async function go({ home = HOME, again = false, open = openPage, say = console.log, onApp = () => {} } = {}) {
  const old = await read(home);
  let setUp = false;
  if (old && await running(old.port)) {
    if (again) throw new Error('The website is running. Close its window first, then change the settings.');
    say('The website is already running.'); open(`http://127.0.0.1:${old.port}/`); return null;
  }
  if (again || !old || !await hasOwner(home)) {
    const wizard = await startWizard({ home, old });
    onApp(wizard);
    say(`Setup: ${wizard.address}`); open(wizard.address);
    await wizard.done; await wizard.close(); setUp = true;
  }
  const app = await startReal({ home });
  onApp(app);
  return { ...app, here: `http://127.0.0.1:${app.port}/`, setUp };
}
