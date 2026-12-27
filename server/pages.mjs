// The website's files (site/public) and the security headers every page gets.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const FOLDER = path.resolve(import.meta.dirname, '../site/public');
const ROBOT_CHECK = 'https://challenges.cloudflare.com';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};
const EXAMPLE_IDENTITY = /Object\.freeze\(\{ name: 'Minecraft'.*\}\);/;

export function pageHeaders({ map, turnstile }) {
  const frames = [];
  if (map) frames.push(new URL(map.address).origin);
  if (turnstile) frames.push(ROBOT_CHECK);

  const policy = [
    "default-src 'none'",
    `script-src 'self'${turnstile ? ' ' + ROBOT_CHECK : ''}`,
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    `frame-src ${frames.join(' ') || "'none'"}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ];
  return {
    'content-security-policy': policy.join('; '),
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'cache-control': 'no-store',
  };
}

/** The website's files. identity: () => your settings, written into identity.js at every request. */
export function staticFiles({ headers, identity }) {
  return async (pathname, res) => {
    const name = pathname === '/' ? 'index.html' : pathname.slice(1);
    const extension = path.extname(name);
    // Only names found in the folder are opened, so no address can point anywhere else.
    const exists = extension && (await fileNames()).includes(name);
    if (!exists) return void res.writeHead(404, headers).end('Not found');

    let content = await readFile(path.join(FOLDER, name));
    if (name === 'identity.js') content = withIdentity(content, identity());
    if (name === 'index.html') content = withTitle(content, identity().name);
    res.writeHead(200, { ...headers, 'content-type': TYPES[extension] || 'application/octet-stream' }).end(content);
  };
}

/** Every file in the folder, written as in an address on Windows too: "app/draw.js", not "app\draw.js". */
async function fileNames() {
  const names = await readdir(FOLDER, { recursive: true });
  return names.map(name => name.split(path.sep).join('/'));
}

function withIdentity(script, identity) {
  return String(script).replace(EXAMPLE_IDENTITY, () => `Object.freeze(${JSON.stringify(identity)});`);
}

function withTitle(page, name) {
  const safeName = name.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  return String(page).replace('<title>Minecraft</title>', () => `<title>${safeName}</title>`);
}
