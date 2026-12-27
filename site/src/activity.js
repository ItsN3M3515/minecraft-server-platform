// The activity list: who did what, and when.
import { readFact } from './facts.js';

const LONGEST_DETAIL = 300;
const LIST_LENGTH = 100;

export async function audit(env, now, actor, via, event, detail = '') {
  await env.DB.prepare('INSERT INTO audit (at, actor_id, actor_name, via, event, detail) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(now, actor.id ?? null, actor.name, via, event, String(detail).slice(0, LONGEST_DETAIL)).run();
}

export async function listActivity(env) {
  const { results } = await env.DB.prepare(`SELECT at, actor_name AS who, via, event, detail FROM audit ORDER BY id DESC LIMIT ${LIST_LENGTH}`).all();
  const updates = (await readFact(env, 'updates'))?.value.history ?? [];

  // An update older than the list's last line would look like a gap.
  const isCutOff = results.length === LIST_LENGTH;
  const since = isCutOff ? results.at(-1).at : 0;
  const shownUpdates = updates.filter(update => update.at >= since).map(updateEntry);
  return [...results, ...shownUpdates].sort((a, b) => b.at - a.at);
}

const UPDATE_EVENTS = {
  installed: 'update installed',
  undone: 'update undone, the server did not start',
  'undo-failed': 'update failed and could not be undone',
  'test-failed': 'update not installed, its test failed',
  interrupted: 'update cut off',
};

// Automatic updates have nobody who clicked, so they are not in the audit table: the host reports them.
function updateEntry(update) {
  const versions = [
    ['Minecraft', update.game],
    ['Loader', update.loader],
    ...update.mods.map(mod => [mod.name, mod]),
  ];
  const detail = versions
    .filter(([, version]) => version.from !== version.to)
    .map(([name, version]) => `${name} ${version.from || '?'} → ${version.to || '?'}`)
    .join(', ');
  return { at: update.at, who: 'Updater', via: 'host', event: UPDATE_EVENTS[update.event], detail };
}
