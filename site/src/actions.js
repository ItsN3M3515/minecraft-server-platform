// Start, Stop and Restart: one at a time, refused or accepted here, and closed by what the host reports.
import { permissionsOf } from './permissions.js';
import { serverState } from './facts.js';
import { progress, ERRORS } from './messages.js';
import { Refused, invalidRequest, tooMany } from './refused.js';
import { limited } from './limits.js';
import { audit } from './activity.js';

/** Any one of these permissions is enough for the operation. */
const NEEDS = {
  start: ['server.start'],
  restart: ['server.restart'],
  'stop-empty': ['server.stop.empty', 'server.stop.players'],
  'stop-countdown': ['server.stop.players'],
  'restart-empty': ['server.restart'],
  'restart-countdown': ['server.restart'],
};
export const mayRun = (held, operation) => NEEDS[operation].some(permission => held.has(permission));

const MINUTE = 60000;
/** How long the host has to pick the request up. */
const PICKUP = { start: 6 * MINUTE, stop: MINUTE, restart: MINUTE };
const ACTION_ID = /^(?:web:[0-9a-f-]{36}|discord:\d{17,20})$/;

/** Records the request for the host to pick up. Repeating the same id gives the same action. */
export async function requestAction(env, now, request) {
  const { id, kind, actor, via } = request;
  if (!Object.keys(PICKUP).includes(kind) || !ACTION_ID.test(id)) throw invalidRequest();
  await expire(env, now);

  const old = await getAction(env, id);
  if (old) {
    if (old.actor_id !== actor.id || old.kind !== kind) throw new Refused('ID_REUSED', 400);
    return old;
  }

  if (await limited(env, 'action:' + actor.id, now)) throw tooMany();
  try {
    const operation = await queueAction(env, now, request);
    await audit(env, now, actor, via, kind, operation.endsWith('-countdown') ? 'with players online' : '');
  } catch (error) {
    // Being asked to confirm the countdown is a question, not a refusal.
    const isRefusal = error instanceof Refused && error.code !== 'CONFIRM_PLAYERS';
    if (isRefusal) await audit(env, now, actor, via, kind + ' refused', ERRORS[error.code]);
    throw error;
  }
  return getAction(env, id);
}

async function queueAction(env, now, { id, kind, actor, via, confirmed, replyToken = null }) {
  const server = await serverState(env, now);
  const operation = decide(kind, await permissionsOf(env, actor.id), server, confirmed);
  if (kind === 'start' && server.host !== 'awake') throw new Refused('HOST_SILENT', 503);

  const made = await env.DB.prepare(`INSERT INTO actions (id, kind, op, actor_id, actor_name, via, status, created, deadline, reply_token, active)
      VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, 1) ON CONFLICT DO NOTHING RETURNING id`)
    .bind(id, kind, operation, actor.id, actor.name, via, now, now + PICKUP[kind], replyToken).first();
  if (!made) throw new Refused('ACTION_IN_PROGRESS');
  return operation;
}

/** Decide which exact operation the host would be asked for, or refuse. */
export function decide(kind, held, server, confirmed) {
  return kind === 'start' ? decideStart(held, server) : decideStop(kind, held, server, confirmed);
}

function decideStart(held, server) {
  if (!mayRun(held, 'start')) throw new Refused('NOT_ALLOWED', 403);
  if (server.state === 'online') throw new Refused('ALREADY_ONLINE');
  if (server.state === 'starting') throw new Refused('ALREADY_STARTING');
  return 'start';
}

/** Stop and restart both interrupt whoever is playing. */
function decideStop(kind, held, server, confirmed) {
  if (!mayRun(held, kind === 'stop' ? 'stop-empty' : 'restart')) throw new Refused('NOT_ALLOWED', 403);
  if (server.state === 'unknown') throw new Refused('STATUS_UNKNOWN');
  if (server.state === 'starting') throw new Refused('ALREADY_STARTING');
  if (server.state !== 'online') throw new Refused('NOT_RUNNING');

  const isEmpty = server.players?.online === 0;
  if (isEmpty) {
    const mayStopEmpty = kind !== 'stop' || held.has('server.stop.empty');
    return mayStopEmpty ? kind + '-empty' : 'stop-countdown';
  }

  const operation = kind + '-countdown';
  if (!mayRun(held, operation)) throw new Refused(server.players ? 'PLAYERS_ONLINE' : 'PLAYERS_UNKNOWN', 403);
  if (confirmed !== true) throw new Refused('CONFIRM_PLAYERS');
  return operation;
}

export async function getAction(env, id) {
  return env.DB.prepare('SELECT * FROM actions WHERE id = ?').bind(id).first();
}

export async function currentAction(env) {
  return env.DB.prepare('SELECT * FROM actions WHERE active = 1').first();
}

export async function lastAction(env) {
  return env.DB.prepare('SELECT * FROM actions ORDER BY active IS NULL, created DESC LIMIT 1').first();
}

export async function expire(env, now) {
  const action = await currentAction(env);
  if (!action || action.deadline > now) return;
  await finish(env, now, action, 'failed', action.status === 'running' ? 'NO_CONFIRMATION' : 'NO_ANSWER');
}

// NO_CONFIRMATION only means the site stopped waiting: when the host does report later, its word replaces it.
export async function finish(env, now, action, status, error = null) {
  const row = await env.DB.prepare(`UPDATE actions SET status = ?2, error = ?3, finished = ?4, active = NULL WHERE id = ?1 AND (active = 1 OR error = 'NO_CONFIRMATION') RETURNING id`)
    .bind(action.id, status, error, now).first();
  if (!row) return;

  const isDone = status === 'done';
  const event = `${action.kind} ${isDone ? 'finished' : 'failed'}`;
  await audit(env, now, { name: 'The host' }, 'host', event, isDone ? '' : progress({ ...action, status, error }));
}
