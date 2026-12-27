// The host's part in an action: it gets the waiting one, carries it out and reports.
import { permissionsOf } from './permissions.js';
import { mayRun, getAction, currentAction, expire, finish } from './actions.js';

const RUN = 12 * 60000;      // a start can take 5 minutes, or longer if a damaged world is restored

/** The host reports on the action it holds, then gets the waiting one. */
export async function hostAction(env, now, report, state) {
  await takeReport(env, now, report, state);
  await expire(env, now);

  const action = await currentAction(env);
  if (!action || action.status !== 'queued') return null;
  if (!await isStillAllowed(env, now, action)) return null;
  // Offered until the host says "running". The host remembers IDs, so a repeat is harmless.
  return { id: action.id, op: action.op, exp: action.deadline };
}

async function takeReport(env, now, report, state) {
  const action = typeof report?.id === 'string' ? await getAction(env, report.id) : null;
  if (!action) return;

  if (report.phase === 'running' && action.status === 'queued') {
    await env.DB.prepare("UPDATE actions SET status = 'running', deadline = ?2 WHERE id = ?1 AND status = 'queued'").bind(action.id, now + RUN).run();
  }
  if (report.phase === 'done') {
    // "Done" needs the state to agree; the host saying so is not enough.
    const expected = action.kind === 'stop' ? 'stopped' : 'online';
    if (state === expected) await finish(env, now, action, 'done');
    else await finish(env, now, action, 'failed', 'COMMAND_FAILED');
  }
  if (report.phase === 'failed') {
    const isReadable = /^[A-Z_]{1,40}$/.test(String(report.error));
    await finish(env, now, action, 'failed', isReadable ? report.error : 'COMMAND_FAILED');
  }
}

/** The rank is checked again at hand-over: it may have changed since the click. */
async function isStillAllowed(env, now, action) {
  const held = await permissionsOf(env, action.actor_id);
  if (mayRun(held, action.op)) return true;
  await finish(env, now, action, 'failed', 'NO_LONGER_ALLOWED');
  return false;
}
