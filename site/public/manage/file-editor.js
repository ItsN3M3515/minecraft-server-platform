// One open file on the files page: reading it, writing in it and saving it.
import { sprite } from '../pixel.js';
import { fileAddress } from './connection.js';
import { esc, size } from './format.js';
import { refusal } from './messages.js';
import { heading, noticeNote } from './parts.js';

const PROPERTIES_FILE = /^server\.properties/;

/** Shares the files page's `state`: `file`, `draft` and `isDirty` are the editor's own part of it. */
export function createFileEditor({ connection, screen, state, readFolder }) {
  function view() {
    const { file } = state;
    const canWrite = connection.can('files.write');
    const canEdit = file.editable && canWrite;
    return `<section class="panel">${heading(esc(file.path), canEdit ? editTag() : 'VIEW ONLY')}
      <div class="editor-bar">${toolbar(file, canWrite, canEdit)}</div>
      ${noticeNote(state.notice)}${contents(file, canEdit)}
      ${footnote(file)}</section>`;
  }

  function editTag() {
    return state.isDirty ? 'UNSAVED CHANGES' : 'EDITABLE';
  }

  function toolbar(file, canWrite, canEdit) {
    const buttons = [`<button class="mc-button" data-do="file-close">${sprite('arrow', 'back')} Back</button>`];
    if (canEdit) buttons.push(reloadButton(), saveButton());
    if (canWrite && file.downloadable) buttons.push(downloadLink(file.path));
    if (canWrite) buttons.push(deleteButton(file.path));
    return buttons.join('');
  }

  function saveButton() {
    const off = state.isDirty ? '' : 'disabled';
    return `<button class="mc-button primary" data-do="file-save" ${off}>Save</button>`;
  }

  function deleteButton(path) {
    const isArmed = state.armed === path;
    return `<button class="mc-button danger ${isArmed ? 'armed' : ''}" data-delete="${esc(path)}">`
      + `${isArmed ? 'Delete?' : 'Delete'}</button>`;
  }

  function contents(file, canEdit) {
    if (file.tooLarge) return `<p>${size(file.size)}: too large to open here.</p>`;
    if (file.binary) return `<p>Binary file · ${size(file.size)}</p>`;
    if (!canEdit) return `<pre class="file-view">${esc(file.content)}</pre>`;

    const text = state.isDirty ? state.draft : file.content;
    // A browser drops the first line break in a textarea, so one is added for a file that starts with one.
    return `<label class="visually-hidden" for="file-text">Contents of ${esc(file.path)}</label>`
      + `<textarea id="file-text" class="file-editor" spellcheck="false">\n${esc(text)}</textarea>`;
  }

  async function openFile(path, { keepNotice = false } = {}) {
    const openBefore = state.file;
    const result = await connection.call(`/files/content?path=${encodeURIComponent(path)}`);
    if (state.file !== openBefore) return;   // closed, or another file was opened meanwhile

    if (result?.ok) {
      state.file = result;
      state.isDirty = false;
      state.armed = null;
      if (!keepNotice) state.notice = null;
    } else {
      state.notice = refusal(result);
    }
    if (screen.isShowing('files')) screen.draw();
  }

  async function save() {
    const text = screen.find('#file-text')?.value;
    if (text == null) return;

    // The page draws the draft, so nothing typed is lost, whatever the answer is.
    state.draft = text;
    state.isDirty = true;
    state.notice = { tone: 'info', text: 'Saving…' };
    screen.draw();

    const { file } = state;
    const { path, mtime } = file;
    const result = await connection.call('/files/content', { path, content: text, mtime });
    const notice = result?.ok ? { tone: 'ok', text: savedText(path, result.backup) } : refusal(result);
    if (state.file !== file) {
      state.notice = { ...notice, text: `${path}: ${notice.text}` };
    } else {
      state.notice = notice;
      if (result?.ok) await showSaved(path, text);
    }
    screen.draw();
  }

  async function showSaved(path, sentText) {
    await openFile(path, { keepNotice: true });
    const isTypedSince = state.file?.path === path && state.draft !== sentText;
    if (isTypedSince) state.isDirty = true;
  }

  function savedText(path, backup) {
    const restart = PROPERTIES_FILE.test(path) ? ' Restart to apply.' : '';
    return `Saved. Previous version: ${backup}.${restart}`;
  }

  // Unsaved text needs a second click on Back.
  function close(button) {
    if (state.isDirty && !button.classList.contains('armed')) {
      button.classList.add('armed');
      button.textContent = 'Discard changes?';
      return;
    }

    forgetFile();
    state.notice = null;
    readFolder(state.path);
  }

  function forgetFile() {
    state.file = null;
    state.isDirty = false;
  }

  function onInput(field) {
    if (field.id !== 'file-text') return;

    state.draft = field.value;
    if (state.isDirty) return;

    state.isDirty = true;
    const tag = screen.find('.panel-heading .text-muted');
    if (tag) tag.textContent = 'UNSAVED CHANGES';
    const saveNow = screen.find('[data-do=file-save]');
    if (saveNow) saveNow.disabled = false;
  }

  const actions = {
    'file-close': close,
    'file-reload': () => openFile(state.file.path),
    'file-save': save,
  };

  return { view, openFile, forgetFile, onInput, actions };
}

function reloadButton() {
  return `<button class="mc-button" data-do="file-reload">${sprite('refresh')} Reload</button>`;
}

function downloadLink(path) {
  const name = path.split('/').pop();
  return `<a class="mc-button" href="${fileAddress(path)}" download="${esc(name)}">${sprite('arrow', 'down')} Download</a>`;
}

function footnote({ path, truncated }) {
  if (PROPERTIES_FILE.test(path)) return '<p class="panel-footnote">Applies at the next restart.</p>';
  return truncated ? '<p class="panel-footnote">First 512 KiB shown.</p>' : '';
}
