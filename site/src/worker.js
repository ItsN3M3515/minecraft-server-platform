// Login, data, actions, ranks, the bot and the host's reports.
// Static files are served by server/app.mjs; only /api, /auth and /discord reach this code.
import { permissionsOf, RANKS } from './permissions.js';
import { ERRORS, progress } from './messages.js';
import { seal, unseal } from './crypto.js';
import { serverState, readFact, writeFact, cleanStatus, CLEAN } from './facts.js';
import { requestAction, lastAction, hostAction, expire, purge, Refused } from './actions.js';
import { listRanks, changeRanks } from './ranks.js';
import { interaction, notify } from './discord.js';
import { cookies, whoIs, confirmed, signup, passwordLogin, confirmPassword, discordLogin, discordCallback, heldLogin, codeLogin, passkeyQuestion, passkeyLogin, passkeyConfirm, passkeyAdd, adoptDevice, account, changeAccount, CONFIRMED } from './accounts.js';
import { relay, relayRoute } from './relay.js';
import { nextWhisper } from './players.js';

const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'" };
const json = (value, status = 200) => Response.json(value, { status, headers });
const refuse = (code, status) => json({ error: code, message: ERRORS[code] }, status);
async function body(request, max) {
  if (Number(request.headers.get('content-length')) > max) throw new Refused('INVALID_REQUEST', 413);
  const text = await request.text();
  if (text.length > max) throw new Refused('INVALID_REQUEST', 413);
  return text;
}

async function object(request, max) {
  let value;
  try { value = JSON.parse(await body(request, max)); } catch (e) { if (e instanceof Refused) throw e; throw new Refused('INVALID_REQUEST', 400); }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Refused('INVALID_REQUEST', 400);
  return value;
}
// Only this site's own pages: another site can't send this origin, nor JSON without asking first.
const ours = (request, url, type = 'application/json') => { if (request.headers.get('origin') !== url.origin || request.headers.get('content-type') !== type) throw new Refused('INVALID_REQUEST', 403); };
async function proven(request, env, url, now, type) {
  ours(request, url, type);
  const user = await whoIs(request, env, url, now);
  if (!user) throw new Refused('LOGIN_REQUIRED', 401);
  if (request.headers.get('x-csrf') !== user.csrf) throw new Refused('INVALID_REQUEST', 403);
  return user;
}
const change = async (request, env, url, now, max = 4096) => ({ user: await proven(request, env, url, now), value: await object(request, max) });
const withCookies = (extra, sets = []) => { const h = new Headers({ ...headers, ...extra }); for (const set of sets) h.append('set-cookie', set); return h; };
const done = sets => new Response(null, { status: 204, headers: withCookies({}, sets) });

async function state(request, env, url, now) {
  await expire(env, now);
  const user = await whoIs(request, env, url, now), held = await permissionsOf(env, user?.id);
  const server = await serverState(env, now), action = await lastAction(env);
  const recent = action && (action.active || now - action.finished < 10 * 60000);
  const version = server.host === 'awake' ? (await env.DB.prepare("SELECT json_extract(value, '$.version') AS version FROM facts WHERE key = 'mods'").first())?.version || null : null;
  const sets = user ? await adoptDevice(request, env, url, now, user) : [];
  return Response.json({
    now, simulation: env.SIMULATION === '1' ? new URL(env.DISCORD_AUTHORIZE).origin : null,
    server: { state: server.state, players: server.players, heard: server.heard, names: server.names, version },
    // The map is its own page. Only a plain web address is ever passed on.
    map: /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/.test(env.MAP_ORIGIN || '') ? env.MAP_ORIGIN : null,
    ...(user ? {} : { turnstile: env.TURNSTILE_SITE_KEY || null }),
    ...(held.has('address.view') ? { address: env.JOIN_ADDRESS || null } : {}),
    action: recent ? { kind: action.kind, status: action.status, active: !!action.active, text: progress(action, server.host === 'awake'), at: action.finished ?? action.created,
      ...(user ? { by: action.actor_name } : {}) } : null,
    me: user && {
      name: user.name, player: user.player, username: user.username, rank: user.rank, csrf: user.csrf, permissions: [...held], confirmedUntil: user.verified + CONFIRMED, confirmWith: user.password ? 'password' : 'discord', passkey: user.passkey,
      ...(held.has(RANKS) ? { waiting: (await env.DB.prepare('SELECT COUNT(*) AS n FROM checks WHERE approved = 0 AND expires > ?').bind(now).first()).n } : {}) },
  }, { headers: withCookies({}, sets) });
}
// Automatic updates have nobody who clicked, so they are not in the audit table: the host reports them.
const UPDATE = { installed: 'update installed', undone: 'update undone, the server did not start', 'undo-failed': 'update failed and could not be undone', 'test-failed': 'update not installed, its test failed', interrupted: 'update cut off' };
const updateEntry = h => ({ at: h.at, who: 'Updater', via: 'host', event: UPDATE[h.event],
  detail: [['Minecraft', h.game], ['Loader', h.loader], ...h.mods.map(m => [m.name, m])].filter(([, c]) => c.from !== c.to).map(([name, c]) => `${name} ${c.from || '?'} → ${c.to || '?'}`).join(', ') });
async function needs(request, env, url, now, permission) {
  const user = await whoIs(request, env, url, now);
  if (!(await permissionsOf(env, user?.id)).has(permission)) throw permission === RANKS ? new Refused('NOT_FOUND', 404) : user ? new Refused('NOT_ALLOWED', 403) : new Refused('LOGIN_REQUIRED', 401);
  return user;
}
const fact = async (env, key) => { const f = await readFact(env, key); return f && { ...f.value, observed: f.observed }; };

async function device(request, env, name, now, max, kind = name) {
  const value = await unseal(env[name + '_KEY'], kind, await body(request, max));
  if (!value || !/^[0-9a-f]{32}$/.test(String(value.n)) || !Number.isInteger(value.ts) || Math.abs(now - value.ts * 1000) > 120000) throw new Refused('NOT_ALLOWED', 403);
  // The nonce comes back inside the signed answer, so an old answer can't be replayed to the device.
  return { value, answer: async reply => new Response(await seal(env[name + '_KEY'], kind + '-REPLY', { n: value.n, ...reply }), { headers: { ...headers, 'content-type': 'text/plain' } }) };
}
async function host(request, env, now) {
  const { value, answer } = await device(request, env, 'HOST', now, 1 << 20);
  const status = cleanStatus(value), observed = Math.min(now, value.ts * 1000);
  if (!status) throw new Refused('INVALID_REQUEST', 400);
  await writeFact(env, 'status', status, observed, now, 25000);
  const facts = value.facts !== null && typeof value.facts === 'object' ? value.facts : {};
  const kept = [];
  for (const key of Object.keys(CLEAN)) {
    const clean = Object.hasOwn(facts, key) ? CLEAN[key](facts[key]) : null;
    if (clean) { await writeFact(env, key, clean, observed, now); kept.push(key); }
  }
  // What this database holds now, so the host resends at once after a reset or a restore.
  const { results } = await env.DB.prepare('SELECT key FROM facts').all();
  return answer({ kept, held: results.map(r => r.key), action: await hostAction(env, now, value.action, status.state), whisper: await nextWhisper(env, now, value.whispered) });
}

async function route(request, env, ctx, now) {
  const url = new URL(request.url), key = `${request.method} ${url.pathname}`;
  const passed = relayRoute(request.method, url.pathname);
  if (passed) {
    const write = request.method === 'POST';
    // A download is a plain link, so the browser itself has to say it was followed from this site.
    if (passed.download && request.headers.get('sec-fetch-site') !== 'same-origin') throw new Refused('INVALID_REQUEST', 403);
    const user = write ? await proven(request, env, url, now, passed.upload ? 'application/octet-stream' : 'application/json') : await whoIs(request, env, url, now);
    if (!user) throw new Refused('LOGIN_REQUIRED', 401);
    return relay({ request, env, url, now, route: passed, user, held: await permissionsOf(env, user.id), confirmed: () => confirmed(user, now), headers });
  }
  switch (key) {
    case 'GET /api/console-catalog': {
      await needs(request, env, url, now, 'console.use');
      const live = await readFact(env, 'catalog');
      const data = env.CONSOLE_CATALOG;
      const mods = await env.DB.prepare("SELECT json_extract(value, '$.version') AS version FROM facts WHERE key = 'mods'").first();
      if (live && live.value.version === mods?.version && now - live.received < 75 * 60000) return json(live.value);
      return json(data && mods?.version === data.version ? data : null);
    }
    case 'GET /api/state': return state(request, env, url, now);
    case 'GET /api/boards': return json(await fact(env, 'boards'));
    case 'GET /api/skins': return json(await fact(env, 'skins'));
    case 'GET /api/server': return json({ mods: await fact(env, 'mods'), rules: await fact(env, 'rules'), settings: await fact(env, 'settings') });
    case 'GET /api/activity': {
      await needs(request, env, url, now, 'activity.view');
      const { results } = await env.DB.prepare('SELECT at, actor_name AS who, via, event, detail FROM audit ORDER BY id DESC LIMIT 100').all();
      const updates = (await readFact(env, 'updates'))?.value.history ?? [];
      // The list is the newest 100; an update older than its last line would look like a gap.
      const since = results.length === 100 ? results.at(-1).at : 0;
      return json({ entries: [...results, ...updates.filter(h => h.at >= since).map(updateEntry)].sort((a, b) => b.at - a.at) });
    }
    case 'GET /api/ranks': return json(await listRanks(env, await needs(request, env, url, now, RANKS)));
    case 'POST /api/ranks': {
      await needs(request, env, url, now, RANKS);
      const { user, value } = await change(request, env, url, now);
      confirmed(user, now);
      return json(await changeRanks(env, now, user, value));
    }
    case 'POST /api/action': {
      const { user, value } = await change(request, env, url, now);
      if (Object.keys(value).some(k => !['id', 'kind', 'countdown'].includes(k)) || typeof value.id !== 'string') throw new Refused('INVALID_REQUEST', 400);
      await requestAction(env, now, { id: 'web:' + value.id, kind: value.kind, actor: user, via: 'web', confirmed: value.countdown === true });
      return state(request, env, url, now);
    }
    case 'POST /api/signup': ours(request, url); return done(await signup(request, env, url, now, await object(request, 4096)));
    case 'POST /api/login': {
      ours(request, url);
      const r = await passwordLogin(request, env, url, now, await object(request, 4096));
      return r.held ? Response.json({ held: true }, { status: 202, headers: withCookies({}, r.cookies) }) : done(r.cookies);
    }
    // A POST: it can open a login, and another site must not be able to make a browser do that.
    case 'POST /api/login/held': { ours(request, url); await object(request, 64); const { cookies: sets, ...r } = await heldLogin(request, env, url, now); return Response.json(r, { headers: withCookies({}, sets) }); }
    case 'POST /api/login/code': ours(request, url); return done(await codeLogin(request, env, url, now, await object(request, 64)));
    // Asking first: for a login nobody is known yet, the other two need the login that asks.
    case 'POST /api/passkey/login-question': { ours(request, url); const r = await passkeyQuestion(env, url, now, null, await object(request, 64)); return Response.json(r.question, { headers: withCookies({}, r.cookies) }); }
    case 'POST /api/passkey/question': { const { user, value } = await change(request, env, url, now), r = await passkeyQuestion(env, url, now, user, value); return Response.json(r.question, { headers: withCookies({}, r.cookies) }); }
    case 'POST /api/passkey/login': ours(request, url); return done(await passkeyLogin(request, env, url, now, await object(request, 8192)));
    case 'POST /api/passkey/confirm': { const { user, value } = await change(request, env, url, now, 8192); await passkeyConfirm(request, env, url, now, user, value); return done(); }
    case 'POST /api/passkey/add': { const { user, value } = await change(request, env, url, now, 8192); await passkeyAdd(request, env, url, now, user, value); return json(await account(env, now, user)); }
    case 'POST /api/confirm': { const { user, value } = await change(request, env, url, now); await confirmPassword(env, now, user, value); return done(); }
    case 'GET /api/account': {
      const user = await whoIs(request, env, url, now);
      if (!user) throw new Refused('LOGIN_REQUIRED', 401);
      return json(await account(env, now, user));
    }
    case 'POST /api/account': {
      const { user, value } = await change(request, env, url, now);
      const once = await changeAccount(env, now, user, value);
      return json({ ...await account(env, now, user), ...once });
    }
    case 'GET /auth/login': { const r = await discordLogin(request, env, url, now); return new Response(null, { status: 302, headers: { ...headers, location: r.to, 'set-cookie': r.cookie } }); }
    case 'GET /auth/callback': {
      const r = await discordCallback(request, env, url, now), c = cookies(url);
      return new Response(null, { status: 302, headers: withCookies({ location: r.to }, [`${c.state}=; ${c.flags}; Max-Age=0`, ...(r.cookies ?? [])]) });
    }
    case 'POST /auth/logout': {
      const { user } = await change(request, env, url, now), c = cookies(url);
      await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(user.hash).run();
      return done([`${c.session}=; ${c.flags}; Max-Age=0`]);
    }
    case 'POST /discord': return interaction(request, env, now);
    case 'POST /api/host': { const r = await host(request, env, now); ctx.waitUntil(notify(env, now)); return r; }
    default: return refuse('NOT_FOUND', 404);
  }
}

export default {
  async fetch(request, env, ctx) {
    try { return await route(request, env, ctx, env.NOW?.() ?? Date.now()); } catch (error) {
      if (error instanceof Refused) return refuse(error.code, error.status);
      console.error('request failed', error?.message);
      return refuse('INTERNAL', 500);
    }
  },
  async scheduled(event, env) { await purge(env, env.NOW?.() ?? Date.now()); },
};
