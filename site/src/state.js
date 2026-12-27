// What every open page asks for again and again: the server, the last action and who is looking.
import { permissionsOf, RANKS } from './permissions.js';
import { serverState } from './facts.js';
import { lastAction, expire } from './actions.js';
import { progress } from './messages.js';
import { whoIs, adoptDevice, CONFIRMED } from './sessions.js';
import { json } from './responses.js';

const ACTION_SHOWN = 10 * 60000;

export async function state(visit) {
  const { env, now } = visit;
  await expire(env, now);
  const user = await whoIs(visit);
  const held = await permissionsOf(env, user?.id);
  const server = await serverState(env, now);
  const action = await lastAction(env);
  const isAwake = server.host === 'awake';
  const version = isAwake ? await gameVersion(env) : null;
  const cookies = user ? await adoptDevice(visit, user) : [];

  return json({
    now,
    simulation: env.SIMULATION === '1' ? new URL(env.DISCORD_AUTHORIZE).origin : null,
    server: { state: server.state, players: server.players, heard: server.heard, names: server.names, version },
    map: mapAddress(env),
    ...(user ? {} : { turnstile: env.TURNSTILE_SITE_KEY || null }),
    ...(held.has('address.view') ? { address: env.JOIN_ADDRESS || null } : {}),
    action: actionPart(action, { now, isAwake, user }),
    me: user && await personPart(env, now, user, held),
  }, { cookies });
}

/** The version the host last reported, or null. */
export async function gameVersion(env) {
  const row = await env.DB.prepare("SELECT json_extract(value, '$.version') AS version FROM facts WHERE key = 'mods'").first();
  return row?.version || null;
}

// The map is its own page. Only a plain web address is ever passed on.
function mapAddress(env) {
  const isSafe = /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/.test(env.MAP_ORIGIN || '');
  return isSafe ? env.MAP_ORIGIN : null;
}

function actionPart(action, { now, isAwake, user }) {
  const isRecent = action && (action.active || now - action.finished < ACTION_SHOWN);
  if (!isRecent) return null;
  return {
    kind: action.kind,
    status: action.status,
    active: !!action.active,
    text: progress(action, isAwake),
    at: action.finished ?? action.created,
    ...(user ? { by: action.actor_name } : {}),
  };
}

async function personPart(env, now, user, held) {
  return {
    name: user.name,
    player: user.player,
    username: user.username,
    rank: user.rank,
    csrf: user.csrf,
    permissions: [...held],
    confirmedUntil: user.verified + CONFIRMED,
    confirmWith: user.password ? 'password' : 'discord',
    passkey: user.passkey,
    ...(held.has(RANKS) ? { waiting: await countWaiting(env, now) } : {}),
  };
}

async function countWaiting(env, now) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM checks WHERE approved = 0 AND expires > ?').bind(now).first();
  return row.n;
}
