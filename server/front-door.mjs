// Every request from a browser comes in here: refused, answered with a file, or handed to the website's code.
import { Readable } from 'node:stream';
import worker from '../site/src/worker.js';

const LARGEST_BODY = 2 << 20;
const THIS_COMPUTER = ['localhost', '127.0.0.1', '[::1]'];
const FOR_THE_WEBSITE = /^\/(api|auth)\/|^\/discord$/;
const ONLY_WITH_DISCORD = /^\/discord$|^\/auth\/(login|callback)$/;

/** files: answers with a page. onAction: called when the website accepted a start, stop or restart. */
export function frontDoor({ config, env, files, waitUntil, onAction }) {
  const publicAddress = config.origin ? new URL(config.origin) : null;

  return async (req, res) => {
    const origin = originOf(req.headers.host, publicAddress);
    if (!origin) return res.writeHead(421).end();
    const url = URL.parse(req.url, origin);
    if (url?.origin !== origin) return res.writeHead(400).end();

    if (!FOR_THE_WEBSITE.test(url.pathname)) {
      return isReading(req) ? files(url.pathname, res) : res.writeHead(405).end();
    }
    if (isClosed(url.pathname, config)) return res.writeHead(404).end();

    const request = await websiteRequest(req, url, visitorAddress(req, publicAddress));
    const answer = await worker.fetch(request, env, { waitUntil });
    if (url.pathname === '/api/action' && answer.ok) onAction();
    passOn(answer, res);
  };
}

/** Another site's name pointed at this machine gets nothing. */
function originOf(host, publicAddress) {
  if (publicAddress && host === publicAddress.host) return publicAddress.origin;
  const url = URL.parse(`http://${host}`);
  return url && THIS_COMPUTER.includes(url.hostname) ? url.origin : null;
}

function isReading(req) {
  return ['GET', 'HEAD'].includes(req.method);
}

/** The agent is part of this program, so its door is not on the network. */
function isClosed(pathname, config) {
  if (pathname.startsWith('/api/host')) return true;
  return !config.discord && ONLY_WITH_DISCORD.test(pathname);
}

/** Behind a reverse proxy on this machine, the last address it added is the visitor. */
function visitorAddress(req, publicAddress) {
  const nearest = req.socket.remoteAddress ?? '';
  const isOnThisMachine = /^(::1|(::ffff:)?127\.)/.test(nearest);
  if (!publicAddress || !isOnThisMachine) return nearest;

  const lastAdded = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim();
  return lastAdded || nearest;
}

async function websiteRequest(req, url, visitor) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (!name.startsWith('cf-')) headers.set(name, String(value));
  }
  headers.set('cf-connecting-ip', visitor);   // the name the login code reads the address from
  return new Request(url, { method: req.method, headers, body: await bodyOf(req, url), duplex: 'half' });
}

async function bodyOf(req, url) {
  if (isReading(req)) return undefined;
  const isUpload = /\/upload$/.test(url.pathname);
  return isUpload ? Readable.toWeb(req) : readBody(req);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on('data', part => {
      size += part.length;
      if (size > LARGEST_BODY) {
        reject(new Error('large'));
        req.destroy();
      }
      parts.push(part);
    });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

function passOn(answer, res) {
  const headers = Object.fromEntries(answer.headers);
  const cookies = answer.headers.getSetCookie();
  if (cookies.length) headers['set-cookie'] = cookies;   // each cookie needs its own line
  res.writeHead(answer.status, headers);

  if (!answer.body) return res.end();
  Readable.fromWeb(answer.body).on('error', () => res.destroy()).pipe(res);
}
