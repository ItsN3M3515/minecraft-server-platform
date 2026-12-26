// The long tasks on the host (backup, restore, mods, update): starting one, following it and saying how it went.
import { message, refusal } from './messages.js';
import { note } from './parts.js';

const ASK_AGAIN_MS = 3000;
const NOTE_STAYS_MS = 10 * 60 * 1000;

const RUNNING_TEXT = {
  'backup-now': target => (target ? `Making backup "${target}"` : 'Making a backup'),
  'backup-restore': target => `Loading backup ${target}`,
  'mod-toggle': target => `Switching ${target}`,
  'mod-install': target => `Installing ${target}`,
  'update-now': () => 'Updating',
};
const DONE_TEXT = {
  'backup-now': () => 'Backup finished',
  'backup-restore': target => `Loaded backup ${target}`,
  'mod-toggle': target => `Switched ${target}`,
  'mod-install': target => `Installed ${target}`,
  'update-now': () => 'Update installed',
};
const TONES = { failed: 'warn', done: 'ok' };

/** Tasks belong to a page, their `owner`: its `name`, its `state` for a notice, and `onJobEnd` to read again. */
export function createJobs({ connection, screen, onTask }) {
  let job = null;

  async function start(body, path, owner) {
    const result = await connection.call(path, body);
    if (!result?.ok) {
      owner.state.notice = refusal(result);
      screen.draw();
      return;
    }

    owner.state.notice = null;
    job = result.job;
    screen.draw();
    follow(owner);
  }

  /** Picks up a task that was already running when the page opened. */
  async function resume(owner) {
    if (!connection.can('jobs.view') || job || !connection.hasSession()) return;

    const result = await connection.call('/jobs');
    if (result?.job?.status !== 'running' || job) return;
    job = result.job;
    follow(owner);
  }

  async function follow(owner) {
    onTask(true);
    while (isRunning()) {
      await new Promise(resolve => setTimeout(resolve, ASK_AGAIN_MS));
      const result = await connection.call('/jobs');
      if (result?.job) job = result.job;
      // The website restarted and forgot the job: say so instead of waiting for ever.
      else if (result?.job === null) job = lost(job);
      if (screen.isShowing(owner.name)) screen.draw();
    }
    onTask(false);
    owner.onJobEnd();
  }

  function isRunning() {
    return job?.status === 'running';
  }

  function view() {
    const isRecent = job && Date.now() - Date.parse(job.finishedAt || job.startedAt) < NOTE_STAYS_MS;
    return isRecent ? note(describe(job), TONES[job.status]) : '';
  }

  return { start, resume, isRunning, view };
}

function lost(job) {
  return { ...job, status: 'failed', error: 'JOB_LOST', finishedAt: new Date().toISOString() };
}

function describe({ status, op, target, error }) {
  if (status === 'running') return `${RUNNING_TEXT[op]?.(target)}…`;
  if (status === 'done') return `${DONE_TEXT[op]?.(target)}.`;
  return message(error);
}
