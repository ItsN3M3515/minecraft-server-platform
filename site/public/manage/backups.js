// The backups page: the restore points, making a new one and going back to an old one.
import { sprite } from '../pixel.js';
import { createBackupCompare } from './backup-compare.js';
import { failed } from './connection.js';
import { esc, size, when } from './format.js';
import { refusal } from './messages.js';
import { disabledUnless, failure, heading, loading, note, noticeNote } from './parts.js';
import { readPage } from './reading.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const KINDS = {
  'before-update': 'BEFORE UPDATE',
  'before-restore': 'BEFORE RESTORE',
  'broken-world': 'DAMAGED WORLD',
};

export function createBackups({ connection, screen, jobs }) {
  const state = { data: null, error: null, notice: null, armed: null };
  const compare = createBackupCompare({ connection, screen });
  const owner = { name: 'backups', state, onJobEnd };

  function view() {
    if (state.error && !state.data) return failure(state.error, 'backups-retry');
    if (!state.data) return loading('Reading the backup repository…');

    const { snapshots, running, auto } = state.data;
    const title = connection.tag(`${snapshots.length} RESTORE POINTS`, state);
    return `<section class="panel">${heading('Backups', title)}
      ${newBackupForm()}
      ${notes()}${running ? note('Locked: server on', 'warn') : ''}
      <div class="file-list">${snapshots.map(backupRow).join('')}</div>
      <p class="panel-footnote">Auto-restore: ${auto ? 'on' : 'off'}</p>
</section>`;
  }

  function newBackupForm() {
    const off = disabledUnless(connection.can('backups.create') && !jobs.isRunning());
    return '<form class="editor-bar backup-form" id="backup-form" autocomplete="off">'
      + '<input id="backup-label" maxlength="40" placeholder="Name (optional)" aria-label="Backup name (optional)"'
      + ` spellcheck="false" ${off}><button class="mc-button primary" ${off}>${sprite('archive')} Back up now</button></form>`;
  }

  function notes() {
    const { update, history, damage } = state.data;
    return jobs.view() + noticeNote(state.notice) + updateNote(update) + restoreNote(history?.[0]) + damageNote(damage);
  }

  function backupRow(backup) {
    const isArmed = state.armed === backup.id;
    const isOpen = compare.isOpen(backup.id);
    const facts = `${esc(backup.id)} · ${size(backup.bytes)} · ${backup.files ?? '?'} files · +${size(backup.added) || '?'}`;
    return `<div class="file-row entry backup-row ${isArmed ? 'armed' : ''} ${isOpen ? 'open' : ''}">`
      + `<span class="slot">${sprite('archive')}</span>`
      + `<button type="button" class="file-name backup-open" data-glance="${esc(backup.id)}"`
      + ` aria-expanded="${isOpen}" title="Compare with what runs now">`
      + `${when(backup.time)} ${badge(backup)}<small>${facts}</small></button>`
      + `${isArmed ? restoreChoices() : restoreButton(backup.id)}</div>${isOpen ? compare.view() : ''}`;
  }

  function restoreChoices() {
    const withMods = '<button class="mc-button small danger" data-do="restore-full">World, mods and version</button>';
    return '<span class="file-tools"><span>Restore</span>'
      + '<button class="mc-button small danger" data-do="restore-go">World only</button>'
      + `${connection.can('mods.edit') ? withMods : ''}`
      + '<button class="mc-button small" data-do="restore-cancel">Cancel</button></span>';
  }

  function restoreButton(id) {
    const canRestore = connection.can('backups.restore') && !state.data.running && !jobs.isRunning();
    return `<span class="file-tools"><button class="mc-button small" data-restore="${esc(id)}"`
      + ` ${disabledUnless(canRestore)}>Restore</button></span>`;
  }

  function read() {
    return readPage('backups', state, { connection, screen });
  }

  function onJobEnd() {
    if (screen.isShowing('backups')) read();
  }

  function askWhatToRestore(id) {
    state.armed = id;
    state.notice = null;
    screen.draw();
  }

  function restore(options) {
    const id = state.armed;
    state.armed = null;
    jobs.start({ id, ...options }, '/backups', owner);
  }

  const actions = {
    'backups-retry': read,
    'restore-go': () => restore(),
    'restore-full': () => restore({ full: true }),
    'restore-cancel': () => { state.armed = null; screen.draw(); },
  };

  function onClick({ glance, restore: restored, do: action }) {
    if (glance) compare.toggle(glance);
    else if (restored) askWhatToRestore(restored);
    else actions[action]?.();
  }

  function onSubmit() {
    const label = screen.find('#backup-label').value.trim();
    if (label && !/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,39}$/.test(label)) {
      state.notice = refusal(failed('INVALID_LABEL'));
      return screen.draw();
    }
    jobs.start(label ? { label } : {}, '/backups', owner);
  }

  return { ...owner, view, open: read, onClick, onSubmit };
}

function badge({ label, kind }) {
  if (label) return `<span class="badge keep">${esc(label)}</span>`;
  return kind ? `<span class="badge">${KINDS[kind] || esc(kind)}</span>` : '';
}

function updateNote(update) {
  if (!update?.ok) return '';

  const checked = update.checked ? ` · checked ${when(update.checked)}` : '';
  if (!update.update) return `<p class="panel-footnote">Up to date${checked}</p>`;
  return note(`Update available: ${newVersions(update) || 'new versions'}${checked}`);
}

function newVersions({ game, loader, mods }) {
  const versions = [];
  if (isOutdated(game)) versions.push(`Minecraft ${game.now} → ${game.latest}`);
  if (isOutdated(loader)) versions.push(`Loader ${loader.now} → ${loader.latest}`);
  if (mods?.length) versions.push(`${mods.length} mod update${mods.length > 1 ? 's' : ''}`);
  return versions.join(' · ');
}

function isOutdated(part) {
  return part?.latest && part.latest !== part.now;
}

function restoreNote(last) {
  if (!last || !(Date.now() - Date.parse(last.time) < WEEK_MS)) return '';

  const isAutomatic = last.mode === 'auto';
  const kept = last.snapshot && last.snapshot !== '-' ? ` (${last.snapshot})` : '';
  const text = `${isAutomatic ? 'Automatic restore' : 'Restore'} ${when(last.time)}: ${last.result}${kept}.`;
  return note(text, isAutomatic ? 'warn' : 'info');
}

function damageNote(damage) {
  return damage?.length ? note(`Damaged chunks in the log: ${damage.at(-1)}.`, 'warn') : '';
}
