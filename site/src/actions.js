import { permissionsOf } from './permissions.js';
import { serverState } from './facts.js';
import { progress, ERRORS } from './messages.js';

export class Refused extends Error {
  constructor(code, status = 409) { super(code); this.code = code; this.status = status; }
}
export const NEEDS = { start: ['server.start'], restart: ['server.restart'], 'stop-empty': ['server.stop.empty', 'server.stop.players'], 'stop-countdown': ['server.stop.players'],
  'restart-empty': ['server.restart'], 'restart-countdown': ['server.restart'] };
const may = (held, op) => NEEDS[op].some(p => held.has(p));

const PICKUP = { start: 6 * 60000, stop: 60000, restart: 60000 };
export const RUN = 12 * 60000;      // a start can take 5 minutes, or longer if a damaged world is restored
const LIMIT = 10, WINDOW = 10 * 60000;

export async function audit(env, now, actor, via, event, detail = '') {
  await env.DB.prepare('INSERT INTO audit (at, actor_id, actor_name, via, event, detail) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(now, actor.id ?? null, actor.name, via, event, String(detail).slice(0, 300)).run();
}

export async function limited(env, key, now, max = LIMIT, window = WINDOW) {
  const row = await env.DB.prepare('SELECT count, resets FROM limits WHERE key = ?').bind(key).first();
  if (row && row.resets > now && row.count >= max) return true;   // costs no write, so hammering is cheap to refuse
  const after = await env.DB.prepare(`INSERT INTO limits (key, count, resets) VALUES (?1, 1, ?2)
    ON CONFLICT (key) DO UPDATE SET count = CASE WHEN resets <= ?3 THEN 1 ELSE count + 1 END, resets = CASE WHEN resets <= ?3 THEN ?2 ELSE resets END
    RETURNING count`).bind(key, now + window, now).first();
  return after.count > max;
}

/** Decide which exact operation the host would be asked for, or refuse. */
export function decide(kind, held, server, confirmed) {
  if (kind === 'start') {
    if (!may(held, 'start')) throw new Refused('NOT_ALLOWED', 403);
    if (server.state === 'online') throw new Refused('ALREADY_ONLINE');
    if (server.state === 'starting') throw new Refused('ALREADY_STARTING');
    return 'start';
  }
  if (!may(held, kind === 'stop' ? 'stop-empty' : 'restart')) throw new Refused('NOT_ALLOWED', 403);
  if (server.state === 'unknown') throw new Refused('STATUS_UNKNOWN');
  if (server.state !== 'online') throw new Refused(server.state === 'starting' ? 'ALREADY_STARTING' : 'NOT_RUNNING');
  if (server.players?.online === 0) {
    if (kind === 'stop' && !held.has('server.stop.empty')) return 'stop-countdown';
    return kind + '-empty';
  }
  if (!may(held, kind + '-countdown')) throw new Refused(server.players ? 'PLAYERS_ONLINE' : 'PLAYERS_UNKNOWN', 403);
  if (confirmed !== true) throw new Refused('CONFIRM_PLAYERS');
  return kind + '-countdown';
}

export async function requestAction(env, now, { id, kind, actor, via, confirmed, replyToken = null }) {
  if (!['start', 'stop', 'restart'].includes(kind) || !/^(?:web:[0-9a-f-]{36}|discord:\d{17,20})$/.test(id)) throw new Refused('INVALID_REQUEST', 400);
  await expire(env, now);
  const old = await getAction(env, id);
  if (old) {
    if (old.actor_id !== actor.id || old.kind !== kind) throw new Refused('ID_REUSED', 400);
    return old;
  }
  if (await limited(env, 'action:' + actor.id, now)) throw new Refused('TOO_MANY', 429);
  try {
    const server = await serverState(env, now);
    const op = decide(kind, await permissionsOf(env, actor.id), server, confirmed);
    if (kind === 'start' && server.host !== 'awake') throw new Refused('HOST_SILENT', 503);
    const made = await env.DB.prepare(`INSERT INTO actions (id, kind, op, actor_id, actor_name, via, status, created, deadline, reply_token, active)
      VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, 1) ON CONFLICT DO NOTHING RETURNING id`)
      .bind(id, kind, op, actor.id, actor.name, via, now, now + PICKUP[kind], replyToken).first();
    if (!made) throw new Refused('ACTION_IN_PROGRESS');
    await audit(env, now, actor, via, kind, op.endsWith('-countdown') ? 'with players online' : '');
  } catch (error) {
    if (error instanceof Refused && error.code !== 'CONFIRM_PLAYERS') await audit(env, now, actor, via, kind + ' refused', ERRORS[error.code]);
    throw error;
  }
  return getAction(env, id);
}

export const getAction = (env, id) => env.DB.prepare('SELECT * FROM actions WHERE id = ?').bind(id).first();
export const currentAction = env => env.DB.prepare('SELECT * FROM actions WHERE active = 1').first();
export const lastAction = env => env.DB.prepare('SELECT * FROM actions ORDER BY active IS NULL, created DESC LIMIT 1').first();

async function finish(env, now, action, status, error = null) {
  const row = await env.DB.prepare(`UPDATE actions SET status = ?2, error = ?3, finished = ?4, active = NULL WHERE id = ?1 AND (active = 1 OR error = 'NO_CONFIRMATION') RETURNING id`)
    .bind(action.id, status, error, now).first();
  if (row) await audit(env, now, { name: 'The host' }, 'host', `${action.kind} ${status === 'done' ? 'finished' : 'failed'}`, status === 'done' ? '' : progress({ ...action, status, error }));
}
export async function expire(env, now) {
  const action = await currentAction(env);
  if (!action || action.deadline > now) return;
  await finish(env, now, action, 'failed', action.status === 'running' ? 'NO_CONFIRMATION' : 'NO_ANSWER');
}

/** The host reports on the action it holds, then gets the waiting one. */
export async function hostAction(env, now, report, state) {
  if (report && typeof report === 'object' && typeof report.id === 'string') {
    const action = await getAction(env, report.id);
    if (action) {
      if (report.phase === 'running' && action.status === 'queued')
        await env.DB.prepare("UPDATE actions SET status = 'running', deadline = ?2 WHERE id = ?1 AND status = 'queued'").bind(action.id, now + RUN).run();
      // "Done" needs the state to agree; the host saying so is not enough.
      const expected = action.kind === 'stop' ? 'stopped' : 'online';
      if (report.phase === 'done') await finish(env, now, action, ...(state === expected ? ['done'] : ['failed', 'COMMAND_FAILED']));
      if (report.phase === 'failed') await finish(env, now, action, 'failed', /^[A-Z_]{1,40}$/.test(String(report.error)) ? report.error : 'COMMAND_FAILED');
    }
  }
  await expire(env, now);
  const action = await currentAction(env);
  if (!action || action.status !== 'queued') return null;
  const held = await permissionsOf(env, action.actor_id);
  if (!may(held, action.op)) { await finish(env, now, action, 'failed', 'NO_LONGER_ALLOWED'); return null; }
  // Offered until the host says "running". The host remembers IDs, so a repeat is harmless.
  return { id: action.id, op: action.op, exp: action.deadline };
}

export async function purge(env, now) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(now),
    env.DB.prepare('DELETE FROM logins WHERE at < ?').bind(now - 90 * 86400000),
    env.DB.prepare('DELETE FROM limits WHERE resets < ?').bind(now),
    env.DB.prepare('DELETE FROM checks WHERE expires < ?').bind(now),
    env.DB.prepare('DELETE FROM player_codes WHERE expires < ?').bind(now),
    env.DB.prepare('DELETE FROM audit WHERE at < ?').bind(now - 90 * 86400000),
    env.DB.prepare('DELETE FROM actions WHERE active IS NULL AND created < ?').bind(now - 90 * 86400000),
  ]);
}
