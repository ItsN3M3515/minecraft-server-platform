// The whole website in one program: the pages, the login and permission code (site/src), the
// signed entrance to the server's data (site/entrance) and the agent that reports and acts.
import http from 'node:http';
import { Readable } from 'node:stream';
import worker from '../site/src/worker.js';
import { createSiteServer } from '../site/entrance/site-service.mjs';
import { createDataService } from '../site/entrance/data-service.mjs';
import { startAgent } from './agent.mjs';
import { createLock } from './lock.mjs';
import { pageHeaders, staticFiles } from './pages.mjs';

const MAX = 2 << 20;
const listen = (server, ...where) => new Promise((ok, bad) => server.once('error', bad).listen(...where, () => ok(server)));
const readBody = req => new Promise((ok, bad) => {
  const parts = []; let n = 0;
  req.on('data', c => { if ((n += c.length) > MAX) { bad(new Error('large')); req.destroy(); } parts.push(c); }).on('end', () => ok(Buffer.concat(parts))).on('error', bad);
});
const loopback = name => ['localhost', '127.0.0.1', '[::1]'].includes(name);

/** Without Discord nobody has this account, so nobody can become the owner through it. */
const NOBODY = '100000000000000000';
export function environment({ config, keys, db }) {
  const d = config.discord, t = config.turnstile;
  return { DB: db, HOST_KEY: keys.host, SITE_KEY: keys.site, PASSWORD_PEPPER: keys.pepper, CONSOLE_CATALOG: null,
    OWNER_DISCORD_ID: d?.owner ?? NOBODY, JOIN_ADDRESS: config.join ?? null, MAP_ORIGIN: config.map ? config.map.address.replace(/\/+$/, '') : null,
    ...(d ? { DISCORD_CLIENT_ID: d.clientId, DISCORD_CLIENT_SECRET: d.clientSecret, DISCORD_PUBLIC_KEY: d.publicKey, DISCORD_GUILD_ID: d.guild, DISCORD_CHANNEL_ID: d.channel } : {}),
    ...(t ? { TURNSTILE_SITE_KEY: t.siteKey, TURNSTILE_SECRET: t.secret } : {}) };
}

/** host: a connection from server/hosts. data: { execute, stream, readStatus, cannot, about }. */
export async function startApp({ config, keys, db, host, data, lock = createLock(), step, every, log = console.error }) {
  const env = { ...environment({ config, keys, db }), HOST_CANNOT: data.cannot ?? [] };
  const waitUntil = p => void Promise.resolve(p).catch(e => log('Later work failed:', e?.message));
  const service = createDataService({ execute: data.execute, stream: data.stream });
  const entrance = await listen(createSiteServer({ key: keys.site, data: service, readStatus: data.readStatus }), 0, '127.0.0.1');
  entrance.requestTimeout = 0;
  env.HOST_ORIGIN = `http://127.0.0.1:${entrance.address().port}`;

  const about = () => data.about?.() ?? {};
  const identity = () => ({ name: config.name, world: about().world || config.name, host: host.name, loader: about().loader || 'Minecraft', discord: Boolean(config.discord),
    map: config.map ? { overworld: 'world_overworld', nether: 'world_nether', end: 'world_end', ...config.map.maps } : null, uploadLimit: 4 * 2 ** 30 });
  const files = staticFiles({ headers: pageHeaders(config), identity });
  const outside = config.origin ? new URL(config.origin) : null;

  /** Behind a reverse proxy on this machine, the last address it added is the visitor. */
  function visitor(req) {
    const near = req.socket.remoteAddress ?? '', local = /^(::1|(::ffff:)?127\.)/.test(near);
    return outside && local && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() || near;
  }
  async function handle(req, res) {
    const asked = URL.parse(`http://${req.headers.host}`);
    // Another site's name pointed at this machine gets nothing.
    const origin = outside && req.headers.host === outside.host ? outside.origin : asked && loopback(asked.hostname) ? asked.origin : null;
    if (!origin) return res.writeHead(421).end();
    const url = URL.parse(req.url, origin);
    if (url?.origin !== origin) return res.writeHead(400).end();
    if (!/^\/(api|auth)\/|^\/discord$/.test(url.pathname)) return ['GET', 'HEAD'].includes(req.method) ? files(url.pathname, res) : res.writeHead(405).end();
    // The agent is part of this program, so its door is not on the network.
    if (url.pathname.startsWith('/api/host') || !config.discord && /^\/discord$|^\/auth\/(login|callback)$/.test(url.pathname)) return res.writeHead(404).end();
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) if (!name.startsWith('cf-')) headers.set(name, String(value));
    headers.set('cf-connecting-ip', visitor(req));   // the name the login code reads the address from
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : /\/upload$/.test(url.pathname) ? Readable.toWeb(req) : await readBody(req);
    const answer = await worker.fetch(new Request(url, { method: req.method, headers, body, duplex: 'half' }), env, { waitUntil });
    if (url.pathname === '/api/action' && answer.ok) agent.nudge();   // do not wait for the next turn
    const set = answer.headers.getSetCookie();
    res.writeHead(answer.status, { ...Object.fromEntries(answer.headers), ...(set.length ? { 'set-cookie': set } : {}) });
    if (answer.body) Readable.fromWeb(answer.body).on('error', () => res.destroy()).pipe(res); else res.end();
  }
  const site = http.createServer(async (req, res) => {
    try { await handle(req, res); } catch (e) { log('Request failed:', e?.message); if (!res.headersSent) res.writeHead(500).end(); else res.destroy(); }
  });
  site.requestTimeout = 0; site.headersTimeout = 10000;   // a world upload may take long
  try { await listen(site, config.port, config.listen); }
  catch (error) { entrance.close(); throw error.code === 'EADDRINUSE' ? new Error(`Port ${config.port} is in use. Is the website already running?`) : error; }

  const agent = startAgent({ host, execute: data.execute, lock, step, every, key: keys.host, log,
    post: body => worker.fetch(new Request('http://127.0.0.1/api/host', { method: 'POST', body }), env, { waitUntil }).then(r => r.ok ? r.text() : Promise.reject(new Error('The website refused the report'))) });
  const purge = () => waitUntil(worker.scheduled({}, env)), daily = setInterval(purge, 86400000); daily.unref(); purge();
  return { env, port: site.address().port, agent, async close() {
    clearInterval(daily); await agent.stop();
    for (const s of [site, entrance]) { s.closeAllConnections(); await new Promise(ok => s.close(ok)); }
    await host.close?.();
  } };
}
