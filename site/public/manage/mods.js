// The mods page: what is installed, switching a mod on or off, and installing one from Modrinth.
import { sprite } from '../pixel.js';
import { esc, size } from './format.js';
import { disabledUnless, failure, heading, loading, note, noticeNote } from './parts.js';
import { readPage } from './reading.js';
import { createUpdates } from './updates.js';

export function createMods({ connection, screen, jobs }) {
  const state = { data: null, error: null, notice: null };
  const owner = { name: 'mods', state, onJobEnd };
  const updates = createUpdates({ connection, screen, jobs, owner });

  function view() {
    return modsPanel() + (state.data && !isReadOnly() ? updates.view() : '');
  }

  function isReadOnly() {
    return connection.isReadOnly('mods.edit', state.data);
  }

  function modsPanel() {
    if (state.error && !state.data) return failure(state.error, 'mods-retry');
    if (!state.data) return loading('Reading the mods folder…');

    const { loader, version, running, mods } = state.data;
    const on = mods.filter(mod => mod.enabled);
    const off = mods.filter(mod => !mod.enabled);
    const title = `${loader.toUpperCase()} ${esc(version ?? '?')} · ${on.length} ON`;
    return `<section class="panel">${heading('Mods', connection.tag(title, state))}
      ${running && !isReadOnly() ? note('Locked: server on', 'warn') : ''}${jobs.view()}${noticeNote(state.notice)}
      <div class="mod-list">${on.map(modCard).join('')}</div>${off.length ? disabledMods(off) : ''}
      ${isReadOnly() ? emptyText(on) : installForm()}
</section>`;
  }

  function disabledMods(mods) {
    return `<h3 class="sub-heading">Disabled</h3><div class="mod-list">${mods.map(modCard).join('')}</div>`;
  }

  function modCard(mod) {
    const version = esc(mod.version || '?');
    const facts = isReadOnly() ? `Version ${version}` : `${version} · ${esc(mod.file)} · ${size(mod.size)}`;
    return `<article class="mod-card ${mod.enabled ? '' : 'off'}"><span class="slot">${sprite('cube')}</span>`
      + `<div><strong>${esc(mod.name || mod.file)}</strong><small>${facts}</small>`
      + `${mod.description ? `<p>${esc(mod.description)}</p>` : ''}</div>`
      + `${isReadOnly() ? '' : switchButton(mod)}</article>`;
  }

  function switchButton({ file, enabled }) {
    return `<button class="mc-button small ${enabled ? '' : 'primary'}" data-mod="${esc(file)}"`
      + ` data-enable="${!enabled}" ${disabledUnless(canChange())}>${enabled ? 'Disable' : 'Enable'}</button>`;
  }

  function installForm() {
    const off = disabledUnless(canChange());
    const version = esc(state.data.version ?? '?');
    return '<form class="add-player" id="install-mod" autocomplete="off">'
      + `<label for="mod-slug">Install from Modrinth (project slug, for ${version})</label>`
      + '<span><input id="mod-slug" maxlength="64" pattern="[a-z0-9][a-z0-9_\\-]{1,63}"'
      + ` placeholder="e.g. lithium" spellcheck="false" ${off}>`
      + `<button class="mc-button" ${off}>Install</button></span></form>`;
  }

  function canChange() {
    return connection.can('mods.edit') && !state.data.running && !jobs.isRunning();
  }

  function read() {
    return readPage('mods', state, { connection, screen });
  }

  function open() {
    read();
    updates.open();
  }

  function readAll() {
    read();
    updates.read();
  }

  function onJobEnd() {
    if (screen.isShowing('mods')) read();
    updates.read();
  }

  function onClick({ mod, enable, do: action }) {
    if (mod) jobs.start({ file: mod, enabled: enable === 'true' }, '/mods', owner);
    else if (action === 'mods-retry') readAll();
    else updates.actions[action]?.();
  }

  function onSubmit() {
    const slug = screen.find('#mod-slug').value.trim().toLowerCase();
    if (/^[a-z0-9][a-z0-9_-]{1,63}$/.test(slug)) jobs.start({ slug }, '/mods', owner);
  }

  return { ...owner, updatesState: updates.state, view, open, onClick, onSubmit };
}

function emptyText(enabledMods) {
  return enabledMods.length ? '' : '<p class="text-muted">No mods reported.</p>';
}
