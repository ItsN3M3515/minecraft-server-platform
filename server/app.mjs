// The whole website in one program: the pages, the login and permission code (site/src), the
// signed entrance to the server's data (site/entrance) and the agent that reports and acts.
import http from 'node:http';
import worker from '../site/src/worker.js';
import { createSiteServer } from '../site/entrance/site-service.mjs';
import { createDataService } from '../site/entrance/data-service.mjs';
import { startAgent } from './agent.mjs';
import { environment } from './environment.mjs';
import { frontDoor } from './front-door.mjs';
import { createLock } from './lock.mjs';
import { pageHeaders, staticFiles } from './pages.mjs';

const DAY = 86_400_000;
const LARGEST_UPLOAD = 4 * 2 ** 30;
const MAP_WORLDS = { overworld: 'world_overworld', nether: 'world_nether', end: 'world_end' };

/** host: a connection from server/hosts. data: { execute, stream, readStatus, cannot, about }. */
export async function startApp({ config, keys, db, host, data, lock = createLock(), step, every, log = console.error }) {
  const waitUntil = work => void Promise.resolve(work).catch(error => log('Later work failed:', error?.message));
  const entrance = await openEntrance({ key: keys.site, data });
  const env = {
    ...environment({ config, keys, db }),
    HOST_CANNOT: data.cannot ?? [],
    HOST_ORIGIN: `http://127.0.0.1:${entrance.address().port}`,
  };

  const files = staticFiles({ headers: pageHeaders(config), identity: () => identity({ config, host, data }) });
  const handle = frontDoor({ config, env, files, waitUntil, onAction: () => agent.nudge() });
  const site = createSite(handle, log);
  try {
    await listen(site, config.port, config.listen);
  } catch (error) {
    entrance.close();
    throw error.code === 'EADDRINUSE' ? new Error(`Port ${config.port} is in use. Is the website already running?`) : error;
  }

  const post = body => postReport({ body, env, waitUntil });
  const agent = startAgent({ host, execute: data.execute, lock, step, every, key: keys.host, log, post });
  const daily = everyDay(() => waitUntil(worker.scheduled({}, env)));

  return {
    env,
    port: site.address().port,
    agent,
    async close() {
      clearInterval(daily);
      await agent.stop();
      await closeServer(site);
      await closeServer(entrance);
      await host.close?.();
    },
  };
}

/** The way to the server's data: only for this program, on a port that nobody else is told. */
async function openEntrance({ key, data }) {
  const service = createDataService({ execute: data.execute, stream: data.stream });
  const entrance = createSiteServer({ key, data: service, readStatus: data.readStatus });
  await listen(entrance, 0, '127.0.0.1');
  entrance.requestTimeout = 0;
  return entrance;
}

/** What the pages say about this server. The world and the loader are known once the host answers. */
function identity({ config, host, data }) {
  const { world, loader } = data.about?.() ?? {};
  return {
    name: config.name,
    world: world || config.name,
    host: host.name,
    loader: loader || 'Minecraft',
    discord: Boolean(config.discord),
    map: config.map ? { ...MAP_WORLDS, ...config.map.maps } : null,
    uploadLimit: LARGEST_UPLOAD,
  };
}

function createSite(handle, log) {
  const site = http.createServer(async (req, res) => {
    try {
      await handle(req, res);
    } catch (error) {
      log('Request failed:', error?.message);
      if (res.headersSent) res.destroy();
      else res.writeHead(500).end();
    }
  });
  site.requestTimeout = 0;   // a world upload may take long
  site.headersTimeout = 10_000;
  return site;
}

function listen(server, ...where) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(...where, resolve);
  });
}

async function postReport({ body, env, waitUntil }) {
  const request = new Request('http://127.0.0.1/api/host', { method: 'POST', body });
  const answer = await worker.fetch(request, env, { waitUntil });
  if (!answer.ok) throw new Error('The website refused the report');
  return answer.text();
}

/** Now and then once a day. It never keeps the program open by itself. */
function everyDay(work) {
  const timer = setInterval(work, DAY);
  timer.unref();
  work();
  return timer;
}

function closeServer(server) {
  server.closeAllConnections();
  return new Promise(resolve => server.close(resolve));
}
