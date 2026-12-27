// Pretend exaroton and Pterodactyl, so those connections are tested without a real account.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { close, listen } from './fake-game.mjs';

const KEY = 'k';

// ---- exaroton, as https://developers.exaroton.com/ describes it

const EXAROTON_SERVER = 'srv1';
const EXAROTON_STATES = { offline: 0, online: 1, starting: 2, stopping: 3 };
const READINGS_PER_REFUSAL = 40;

export async function exarotonApi(game, { key = KEY } = {}) {
  let readings = 0;

  const api = http.createServer(async (request, response) => {
    const body = await bodyOf(request);
    if (request.headers.authorization !== `Bearer ${key}`) return refuseExaroton(response, 403);

    // Every 40th reading is refused, to test that it is asked again. The website never repeats a
    // start or stop, so refusing one of those would fail a test by chance.
    const isPowerRequest = /\/(start|stop)\/$/.test(request.url);
    const isReading = request.method === 'GET' && !isPowerRequest;
    if (isReading && ++readings % READINGS_PER_REFUSAL === 0) {
      return response.writeHead(429, { 'Retry-After': '0.01' }).end();
    }

    if (request.url === '/v1/servers/') {
      return answerExaroton(response, [{ id: EXAROTON_SERVER, name: 'Exa', address: 'exa.exaroton.me' }]);
    }
    const route = request.url.replace(`/v1/servers/${EXAROTON_SERVER}`, '');
    const [, kind, name] = /^\/files\/(info|data)\/(.*?)\/?$/.exec(route) ?? [];
    if (kind === 'info') return exarotonFileInfo(game, response, name);
    if (kind === 'data') return exarotonFileData(game, { request, response, body, name });
    return exarotonServer(game, response, route, body);
  });

  const port = await listen(api);
  return {
    options: { key, server: EXAROTON_SERVER, api: `http://127.0.0.1:${port}/v1` },
    close: () => close(api),
  };
}

function exarotonServer(game, response, route, body) {
  switch (route) {
    case '':
      return answerExaroton(response, {
        status: EXAROTON_STATES[game.state],
        players: { max: 20, count: game.players.length, list: game.players },
        software: { name: 'Fabric', version: '1.21.4' },
      });
    case '/start/':
      game.start();
      return answerExaroton(response, null);
    case '/stop/':
      game.stop();
      return answerExaroton(response, null);
    case '/command/':
      game.command(JSON.parse(body).command);
      return answerExaroton(response, null);
    case '/logs/':
      return answerExaroton(response, { content: readFileSync(path.join(game.folder, 'logs/latest.log'), 'utf8') });
    default:
      return refuseExaroton(response, 404);
  }
}

function exarotonFileInfo(game, response, name) {
  const file = inside(game.folder, name);
  if (!existsSync(file)) return refuseExaroton(response, 404);

  const about = describeFile(file);
  const children = about.isDirectory ? readdirSync(file).map(child => describeFile(path.join(file, child))) : null;
  return answerExaroton(response, { path: name, ...about, children });
}

function describeFile(file) {
  const stats = statSync(file);
  const isDirectory = stats.isDirectory();
  return { name: path.basename(file), isDirectory, size: isDirectory ? 0 : stats.size };
}

function exarotonFileData(game, { request, response, body, name }) {
  const file = inside(game.folder, name);
  if (request.method === 'PUT') {
    const isFolder = request.headers['content-type'] === 'inode/directory';
    if (isFolder) mkdirSync(file, { recursive: true });
    else writeWithFolders(file, body);
    return answerExaroton(response, null);
  }

  if (!existsSync(file)) return refuseExaroton(response, 404);
  if (request.method === 'DELETE') {
    rmSync(file, { recursive: true });
    return answerExaroton(response, null);
  }
  return response.end(readFileSync(file));
}

function answerExaroton(response, data) {
  response.end(JSON.stringify({ success: true, error: null, data }));
}

function refuseExaroton(response, code) {
  response.writeHead(code).end('{"success":false,"error":"no"}');
}

// ---- The client API of a Pterodactyl panel

const PTERODACTYL_SERVER = 'abcd1234';
const PTERODACTYL_STATES = { offline: 'offline', online: 'running', starting: 'starting', stopping: 'stopping' };
const ADDRESSES = [
  { ip: '10.0.0.1', ip_alias: null, port: 1, is_default: false },
  { ip: '10.0.0.2', ip_alias: 'play.example.com', port: 25570, is_default: true },
];

export async function pterodactylApi(game, { key = KEY } = {}) {
  let port;

  const api = http.createServer(async (request, response) => {
    const body = await bodyOf(request);
    const url = new URL(request.url, 'http://x');
    const call = { game, request, response, body, url, panel: `http://127.0.0.1:${port}` };

    // Signed addresses carry their own permission: the key must not travel along.
    if (url.pathname === '/signed-download') return signedDownload(call);
    if (url.pathname === '/signed-upload') return signedUpload(call);

    if (request.headers.authorization !== `Bearer ${key}`) return response.writeHead(401).end();
    if (url.pathname === '/api/client') return answerPterodactyl(response, serverPage(Number(url.searchParams.get('page'))));

    const route = url.pathname.replace(`/api/client/servers/${PTERODACTYL_SERVER}`, '');
    if (route.startsWith('/files/')) return pterodactylFiles(call, route);
    return pterodactylServer(call, route);
  });

  port = await listen(api);
  return {
    options: { panel: `http://127.0.0.1:${port}`, key, server: PTERODACTYL_SERVER },
    close: () => close(api),
  };
}

/** Two pages, as a panel answers for an account with many servers. */
function serverPage(page) {
  const server = page === 1
    ? { identifier: 'ffff0000', name: 'Other', addresses: [] }
    : { identifier: PTERODACTYL_SERVER, name: 'Mine', addresses: ADDRESSES };
  const allocations = { data: server.addresses.map(address => ({ attributes: address })) };
  return {
    data: [{ attributes: { identifier: server.identifier, name: server.name, relationships: { allocations } } }],
    meta: { pagination: { total_pages: 2 } },
  };
}

function pterodactylServer({ game, response, body }, route) {
  switch (route) {
    case '':
      return answerPterodactyl(response, { attributes: { limits: { memory: 4096 } } });
    case '/resources':
      return answerPterodactyl(response, {
        attributes: { current_state: PTERODACTYL_STATES[game.state], resources: { memory_bytes: 2 ** 31 } },
      });
    case '/power':
      game[JSON.parse(body).signal]();
      return response.end();
    case '/command':
      if (game.state !== 'online') return response.writeHead(502).end();
      game.command(JSON.parse(body).command);
      return response.end();
    default:
      return response.writeHead(404).end();
  }
}

function pterodactylFiles({ game, response, body, url, panel }, route) {
  const file = url.searchParams.get('file');
  const inServer = (...names) => inside(game.folder, path.join(...names));

  switch (route) {
    case '/files/list':
      return answerPterodactyl(response, { data: listFolder(inServer(url.searchParams.get('directory'))) });
    case '/files/download':
      return answerPterodactyl(response, { attributes: { url: `${panel}/signed-download?f=${encodeURIComponent(file)}` } });
    case '/files/upload':
      return answerPterodactyl(response, { attributes: { url: `${panel}/signed-upload` } });
    case '/files/write':
      writeWithFolders(inServer(file), body);
      return response.end();
    case '/files/create-folder': {
      const { root, name } = JSON.parse(body);
      mkdirSync(inServer(root, name), { recursive: true });
      return response.end();
    }
    case '/files/delete': {
      const { root, files } = JSON.parse(body);
      for (const name of files) rmSync(inServer(root, name), { recursive: true, force: true });
      return response.end();
    }
    case '/files/rename': {
      const { root, files } = JSON.parse(body);
      for (const { from, to } of files) {
        if (existsSync(inServer(root, to))) return response.writeHead(400).end();
        renameSync(inServer(root, from), inServer(root, to));
      }
      return response.end();
    }
    default:
      return response.writeHead(404).end();
  }
}

function listFolder(folder) {
  const isFolder = existsSync(folder) && statSync(folder).isDirectory();
  if (!isFolder) return [];
  return readdirSync(folder).map(name => {
    const stats = statSync(path.join(folder, name));
    return { attributes: { name, size: stats.size, is_file: stats.isFile(), modified_at: stats.mtime.toISOString() } };
  });
}

function signedDownload({ game, request, response, url }) {
  if (request.headers.authorization) return response.writeHead(400).end();
  const file = inside(game.folder, url.searchParams.get('f'));
  return existsSync(file) ? response.end(readFileSync(file)) : response.writeHead(404).end();
}

async function signedUpload({ game, request, response, body, url }) {
  const upload = new Response(body, { headers: { 'content-type': request.headers['content-type'] } });
  const file = (await upload.formData()).get('files');
  const target = inside(game.folder, path.join(url.searchParams.get('directory'), file.name));
  writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  response.end();
}

function answerPterodactyl(response, value) {
  response.end(JSON.stringify(value));
}

// ---- Both

function bodyOf(request) {
  return new Promise(resolve => {
    const parts = [];
    request.on('data', part => parts.push(part));
    request.on('end', () => resolve(Buffer.concat(parts)));
  });
}

/** The pretend host refuses a way out of the server's folder, so a test would notice one. */
function inside(folder, name) {
  const file = path.join(folder, decodeURIComponent(name));
  const isInside = file === folder || file.startsWith(folder + path.sep);
  if (!isInside) throw new Error('outside');
  return file;
}

function writeWithFolders(file, content) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}
