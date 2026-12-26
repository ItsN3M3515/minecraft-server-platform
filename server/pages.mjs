import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const pages = path.resolve(import.meta.dirname, '../site/public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2' };
const CHECK = 'https://challenges.cloudflare.com';

export function pageHeaders({ map, turnstile }) {
  const frames = [map && new URL(map.address).origin, turnstile && CHECK].filter(Boolean).join(' ') || "'none'";
  return {
    'content-security-policy': `default-src 'none'; script-src 'self'${turnstile ? ' ' + CHECK : ''}; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src ${frames}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=(), microphone=(), geolocation=()', 'cache-control': 'no-store',
  };
}

/** The website's files. identity: () => your settings, written into identity.js at every request. */
export function staticFiles({ headers, identity }) {
  return async (pathname, res) => {
    const name = pathname === '/' ? 'index.html' : pathname.slice(1);
    // Only names found in the folder are opened, so no address can point anywhere else.
    if (!path.extname(name) || !(await fileNames()).includes(name)) return void res.writeHead(404, headers).end('Not found');
    let raw = await readFile(path.join(pages, name));
    if (name === 'identity.js') raw = String(raw).replace(/Object\.freeze\(\{ name: 'Minecraft'.*\}\);/, () => `Object.freeze(${JSON.stringify(identity())});`);
    if (name === 'index.html') raw = String(raw).replace('<title>Minecraft</title>', () => `<title>${identity().name.replace(/[&<]/g, c => c === '&' ? '&amp;' : '&lt;')}</title>`);
    res.writeHead(200, { ...headers, 'content-type': TYPES[path.extname(name)] || 'application/octet-stream' }).end(raw);
  };
}

/** Every file in the folder, written as in an address on Windows too: "app/draw.js", not "app\draw.js". */
async function fileNames() {
  const names = await readdir(pages, { recursive: true });
  return names.map(name => name.split(path.sep).join('/'));
}
