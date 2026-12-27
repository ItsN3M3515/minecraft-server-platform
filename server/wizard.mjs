// Setup in the browser. It runs only until the settings are saved, only for this computer, and
// only for the browser that was opened: its link works once and is traded for a cookie.
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { randomHex, same, sha256 } from '../site/src/crypto.js';
import { DEFAULT_PORT, HOME } from './config.mjs';
import { openSiteDB } from './db.mjs';
import { findServers } from './find.mjs';
import { hasOwner } from './owner.mjs';
import { pageHeaders } from './pages.mjs';
import { setupAnswers } from './setup-answers.mjs';
import { Wrong } from './wrong.mjs';

const COOKIE = 'setup';
const LARGEST_BODY = 65536;
const PORTS_TO_TRY = 10;
const HEADERS = pageHeaders({});
const SETUP_PAGES = path.join(import.meta.dirname, 'setup-page');
const SITE_PAGES = path.join(import.meta.dirname, '../site/public');
const START_PAGE = [path.join(SETUP_PAGES, 'index.html'), 'text/html; charset=utf-8'];
const FILES = {
  '/setup.js': [path.join(SETUP_PAGES, 'setup.js'), 'text/javascript; charset=utf-8'],
  '/setup.css': [path.join(SETUP_PAGES, 'setup.css'), 'text/css; charset=utf-8'],
  '/styles.css': [path.join(SITE_PAGES, 'styles.css'), 'text/css; charset=utf-8'],
  '/fonts/Monocraft.ttf': [path.join(SITE_PAGES, 'fonts/Monocraft.ttf'), 'font/ttf'],
  '/icon.svg': [path.join(SITE_PAGES, 'icon.svg'), 'image/svg+xml'],
  '/art/stone.png': [path.join(SITE_PAGES, 'art/stone.png'), 'image/png'],
  '/art/dirt.png': [path.join(SITE_PAGES, 'art/dirt.png'), 'image/png'],
  '/art/deep.png': [path.join(SITE_PAGES, 'art/deep.png'), 'image/png'],
};
const LINK_REFUSED = 'This setup link was already used or is not complete. Close the setup window and start it again.';

/** Answers { address, done, close }; done is fulfilled when everything is saved. */
export async function startWizard({ home = HOME, old = null, port = old?.port ?? DEFAULT_PORT, find = findServers } = {}) {
  const db = openSiteDB(home);
  const owned = await hasOwner(db);
  const door = createDoor();
  const saved = Promise.withResolvers();
  let usedPort = null;

  const answers = setupAnswers({ home, db, old, owned, find, port: () => usedPort });
  const runAction = oneAtATime(saved.resolve);
  const server = http.createServer(async (req, res) => {
    try {
      await handle(req, res, { port: usedPort, door, answers, runAction });
    } catch (error) {
      sendError(res, error);
    }
  });
  // Settings that exist name the port, so only a first setup may take another one.
  usedPort = await listenNear(server, port, old ? 1 : PORTS_TO_TRY);

  return {
    port: usedPort,
    address: `http://127.0.0.1:${usedPort}/?ticket=${door.ticket}`,
    done: saved.promise,
    async close() {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
      db.close();
    },
  };
}

async function handle(req, res, { port, door, answers, runAction }) {
  const { host } = req.headers;
  const url = URL.parse(req.url, `http://${host}`);
  if (host !== `127.0.0.1:${port}` || url?.host !== host) return res.writeHead(421).end();

  const isGet = req.method === 'GET';
  const isStart = isGet && url.pathname === '/';
  if (isGet && FILES[url.pathname]) return sendFile(res, FILES[url.pathname]);
  if (isStart && door.fits(url.searchParams.get('ticket'))) return letIn(res, await door.open());
  if (!await door.knows(req)) {
    return res.writeHead(403, { ...HEADERS, 'content-type': 'text/plain; charset=utf-8' }).end(LINK_REFUSED);
  }
  if (isStart) return sendFile(res, START_PAGE);

  const action = answers[`${req.method} ${url.pathname}`];
  if (!action) return send(res, 404, { message: 'Not found' });
  if (isGet) return send(res, 200, await action());
  const isFromPage = req.headers.origin === `http://${host}` && req.headers['content-type'] === 'application/json';
  if (!isFromPage) return send(res, 403, { message: 'Refused' });
  return runAction(req, res, action);
}

/** The ticket in the link opens the door once. After that only the browser with the cookie is known. */
function createDoor() {
  const ticket = randomHex(32);
  let isUsed = false;
  let session = null;

  return {
    ticket,
    fits: given => Boolean(!isUsed && given && same(given, ticket)),
    async open() {
      isUsed = true;
      const token = randomHex(32);
      session = await sha256(token);
      return token;
    },
    async knows(req) {
      return session !== null && same(await sha256(cookieOf(req)), session);
    },
  };
}

function cookieOf(req) {
  const start = COOKIE + '=';
  const cookies = (req.headers.cookie ?? '').split(/;\s*/);
  return cookies.find(cookie => cookie.startsWith(start))?.slice(start.length) ?? '';
}

function letIn(res, token) {
  const cookie = `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict`;
  res.writeHead(303, { ...HEADERS, location: '/', 'set-cookie': cookie }).end();
}

/** Two actions at the same time could save half of each. */
function oneAtATime(onSaved) {
  let isBusy = false;
  return async (req, res, action) => {
    if (isBusy) return send(res, 409, { message: 'Still checking.' });
    isBusy = true;
    try {
      const answer = await action(await readAnswers(req));
      send(res, 200, answer, { connection: 'close' });
      if (answer.saved) res.once('close', onSaved);
    } finally {
      isBusy = false;
    }
  };
}

async function readAnswers(req) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > LARGEST_BODY) throw new Wrong(null, 'Too much text.');
    parts.push(part);
  }

  const answers = parsed(Buffer.concat(parts));
  const isObject = answers && typeof answers === 'object' && !Array.isArray(answers);
  if (!isObject) throw new Wrong(null, 'The answers could not be read.');
  return answers;
}

function parsed(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function send(res, status, value, moreHeaders = {}) {
  res.writeHead(status, { ...HEADERS, 'content-type': 'application/json', ...moreHeaders }).end(JSON.stringify(value));
}

async function sendFile(res, [file, type]) {
  const content = await readFile(file);
  res.writeHead(200, { ...HEADERS, 'content-type': type }).end(content);
}

function sendError(res, error) {
  const isWrongAnswer = error instanceof Wrong;
  if (!isWrongAnswer) console.error('Setup:', error?.message);
  if (res.headersSent) return res.destroy();

  send(res, isWrongAnswer ? 400 : 500, {
    field: error.field ?? null,
    message: isWrongAnswer ? error.message : 'Something went wrong. The setup window says what.',
    skippable: error.skippable === true,
  });
}

/** Another program may already use the usual number; the next free one is then saved in the settings. */
async function listenNear(server, port, tries) {
  for (let attempt = 1; ; attempt++) {
    try {
      await listen(server, port && port + attempt - 1);
      return server.address().port;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || attempt === tries) throw error;
    }
  }
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
}
