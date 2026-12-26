// The settings page: the form for server.properties, with the server's icon and the game rules below it.
import { site } from '../identity.js';
import { sprite } from '../pixel.js';
import { esc } from './format.js';
import { refusal } from './messages.js';
import { disabledUnless, fact, failure, heading, loading, noticeNote } from './parts.js';
import { readPage } from './reading.js';
import { createServerIcon } from './server-icon.js';
import { editRow, GROUPS, isEditable, LISTING_GROUP, problemWith, readOnlyRow } from './setting-fields.js';

/** `files` is the files page, for uploading the icon and opening the whole file; `rules` the game rules panel. */
export function createSettings({ connection, screen, files, rules }) {
  const state = { data: null, error: null, draft: {}, notice: null };
  const icon = createServerIcon({ connection, screen, settings: state, readSettings: read, files });

  function view() {
    if (state.error && !state.data) return failure(state.error, 'settings-retry');
    if (!state.data) return loading('Reading server.properties…');

    const live = state.data.running ? 'LIVE · SERVER ON' : 'LIVE · SERVER OFF';
    return `<section class="panel settings-panel">${heading('Server settings', connection.tag(live, state))}
      ${noticeNote(state.notice)}
      <div class="set-grid">${GROUPS.map(groupView).join('')}
      ${isReadOnly() ? '' : hostFacts()}</div>
      ${isReadOnly() ? '' : saveArea()}</section>
      ${rules.view()}`;
  }

  function isReadOnly() {
    return connection.isReadOnly('settings.edit', state.data);
  }

  function groupView({ title, fields }) {
    const shown = isReadOnly() ? fields.filter(({ key }) => state.data.properties[key] != null) : fields;
    if (!shown.length) return '';

    const listing = title === LISTING_GROUP && !isReadOnly() ? icon.view() : '';
    return `<fieldset class="set-group"><legend>${title}</legend>${shown.map(fieldRow).join('')}${listing}</fieldset>`;
  }

  function fieldRow(field) {
    const { key } = field;
    const value = state.draft[key] ?? savedValue(key);
    if (isReadOnly()) return readOnlyRow(field, value);

    const isAllowed = connection.can('settings.edit') && !(key === 'motd' && icon.isBusy());
    return editRow(field, value, { isChanged: isChanged(key), isAllowed });
  }

  function savedValue(key) {
    return state.data.properties[key] ?? '';
  }

  function isChanged(key) {
    return state.draft[key] !== undefined && state.draft[key] !== savedValue(key);
  }

  /** The keys and values that differ from the saved ones. */
  function changes() {
    if (!state.data) return [];
    return Object.entries(state.draft).filter(([key]) => isChanged(key));
  }

  function hostFacts() {
    const { properties } = state.data;
    const canOpenFile = connection.can('settings.edit') && connection.can('files.write');
    const openFile = '<button class="mc-button small" data-do="edit-properties">'
      + `${sprite('book')} Edit full server.properties</button>`;
    return [
      `<fieldset class="set-group facts"><legend>${esc(site.host)}</legend><dl>`,
      fact('World folder', esc(properties['level-name'] ?? '?')),
      fact('Port', esc(properties['server-port'] ?? '?')),
      `</dl>${canOpenFile ? openFile : ''}</fieldset>`,
    ].join('');
  }

  function saveArea() {
    return `<div class="save-bar" id="save-bar">${saveBar()}</div>
      <p class="panel-footnote">Applies at the next restart.</p>`;
  }

  function saveBar() {
    const count = changes().length;
    const text = count ? `${count} unsaved change${count > 1 ? 's' : ''}` : 'No unsaved changes';
    const canSave = count > 0 && connection.can('settings.edit');
    return `<span>${text}</span>`
      + `<button class="mc-button" data-do="settings-revert" ${disabledUnless(count)}>Revert</button>`
      + `<button class="mc-button primary" data-do="settings-save" ${disabledUnless(canSave)}>Save</button>`;
  }

  function open() {
    read();
    rules.read();
    icon.read();
  }

  function read() {
    return readPage('settings', state, { connection, screen });
  }

  function edit(key, value) {
    if (!isEditable(key)) return;
    state.draft[key] = value;
    showChange(key);
  }

  function toggle(key) {
    const wasOn = (state.draft[key] ?? state.data.properties[key] ?? 'false') === 'true';
    state.draft[key] = wasOn ? 'false' : 'true';

    const button = screen.find(`#set-${key}`);
    button.classList.toggle('on', !wasOn);
    button.setAttribute('aria-pressed', String(!wasOn));
    button.textContent = wasOn ? 'OFF' : 'ON';
    showChange(key);
  }

  function showChange(key) {
    screen.find(`[data-row="${key}"]`)?.classList.toggle('changed', isChanged(key));
    icon.updateResetButton();
    const bar = screen.find('#save-bar');
    if (bar) bar.innerHTML = saveBar();
  }

  async function save() {
    const values = Object.fromEntries(changes());
    const problem = Object.entries(values).map(([key, value]) => problemWith(key, value)).find(Boolean);
    if (problem) {
      state.notice = { tone: 'warn', text: problem };
      return screen.draw();
    }

    state.notice = { tone: 'info', text: 'Saving…' };
    screen.draw();
    const result = await connection.call('/settings', { values, mtime: state.data.mtime });
    if (!result?.ok) {
      state.notice = refusal(result);
      return screen.draw();
    }

    state.draft = {};
    state.notice = { tone: 'ok', text: `Saved. Previous copy: ${result.backup}. Restart the server to apply.` };
    await read();
  }

  function revert() {
    state.draft = {};
    state.notice = null;
    screen.draw();
  }

  const actions = {
    'settings-retry': read,
    'settings-save': save,
    'settings-revert': revert,
    'edit-properties': files.openProperties,
    ...icon.actions,
    ...rules.actions,
  };

  function onClick({ toggle: key, rule, ruleApply, do: action }) {
    if (key) toggle(key);
    else if (rule) rules.toggle(rule);
    else if (ruleApply) rules.applyDraft(ruleApply);
    else actions[action]?.();
  }

  function onInput(field) {
    const preview = field.id === 'set-motd' && screen.find('#motd-preview');
    if (preview) preview.textContent = field.value;

    if (field.dataset?.set) edit(field.dataset.set, field.value);
    else rules.onInput(field);
  }

  function onChange({ id }, file) {
    if (id === 'server-icon-input') icon.choose(file);
  }

  return {
    state,
    view,
    open,
    onClick,
    onInput,
    onKey: rules.onKey,
    onChange,
    hasUnsavedChanges: () => changes().length > 0,
  };
}
