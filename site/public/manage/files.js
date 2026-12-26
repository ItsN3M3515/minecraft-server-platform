// The files page: the server's folder, with rename, delete and new folders. An open file is in file-editor.js.
// Files are read/write, with upload and download, and the world can be downloaded or
// replaced from an archive. Anything replaced or deleted is kept in .panel-backups first.
import { sprite } from '../pixel.js';
import { failed, fileAddress } from './connection.js';
import { createFileEditor } from './file-editor.js';
import { esc, size, when } from './format.js';
import { refusal } from './messages.js';
import { failure, heading, loading, noticeNote } from './parts.js';
import { errorOf } from './reading.js';
import { createUploads } from './uploads.js';

const KEPT_COPIES = '.panel-backups';
const SECOND_CLICK_MS = 4000;

export function createFiles({ connection, screen, link, onTask }) {
  const state = {
    path: '',
    data: null,
    error: null,
    notice: null,
    armed: null,      // the path whose Delete button waits for its second click
    renaming: null,
    isMakingFolder: false,
    file: null,       // the open file, with the text being written in `draft`
    draft: '',
    isDirty: false,
  };
  const editor = createFileEditor({ connection, screen, state, readFolder });
  const uploads = createUploads({ connection, screen, state, readFolder, onTask });

  function view() {
    if (state.file) return editor.view();
    if (state.error && !state.data) return failure(state.error, 'files-retry');
    if (!state.data) return loading('Reading the server folder…');

    const { path, entries, truncated } = state.data;
    const parts = path ? path.split('/') : [];
    const rows = entries.map(entryRow).join('') || '<p class="text-muted list-empty">Empty folder.</p>';
    return `<section class="panel">${heading('Server files', connection.tag('LIVE · HOST', state))}${toolbar()}`
      + `${uploads.fileSlot()}${noticeNote(state.notice)}<nav class="crumbs" aria-label="Folder">${crumbs(parts)}</nav>
      <div class="file-list">${path ? upButton(parts) : ''}${rows}</div>
      ${truncated ? '<p class="text-muted">First 600 entries shown.</p>' : ''}</section>
      ${connection.isGranted('worlds.manage') ? uploads.worldView() : ''}`;
  }

  function toolbar() {
    if (!connection.can('files.write')) return '';
    return `<div class="editor-bar">${uploads.fileButton()}`
      + `<button class="mc-button" data-do="mkdir-open">${sprite('folder')} New folder</button>`
      + `<button class="mc-button" data-do="files-refresh">${sprite('refresh')} Refresh</button></div>
      ${state.isMakingFolder ? NEW_FOLDER_FORM : ''}`;
  }

  function entryRow(entry) {
    const path = pathIn(state.data.path, entry.name);
    const isTopLevel = !state.data.path;
    const isWorld = isTopLevel && entry.name === state.data.level;
    const isKeptCopies = isTopLevel && entry.name === KEPT_COPIES;

    const main = entryButton(entry, path, isWorld);
    if (state.renaming === path) return `<div class="file-row entry">${main}${renameForm(entry.name, path)}</div>`;

    const tools = isWorld || isKeptCopies ? '' : entryTools(entry, path);
    return `<div class="file-row entry">${main}${tools}</div>`;
  }

  function entryTools({ name, folder }, path) {
    const canWrite = connection.can('files.write');
    if (!canWrite && !connection.can('files.read')) return '';

    const download = folder || isDownloadRefused(path) ? '' : downloadLink(name, path);
    return `<span class="file-tools">${download}${canWrite ? changeButtons(name, path) : ''}</span>`;
  }

  function changeButtons(name, path) {
    const isArmed = state.armed === path;
    return `<button class="mc-button small" data-rename="${esc(path)}" aria-label="Rename ${esc(name)}">Rename</button>`
      + `<button class="mc-button small danger ${isArmed ? 'armed' : ''}" data-delete="${esc(path)}"`
      + ` aria-label="Delete ${esc(name)}">${isArmed ? 'Delete?' : 'Delete'}</button>`;
  }

  function open() {
    if (state.file) screen.draw();
    else readFolder(state.path);
  }

  async function readFolder(path, { keepNotice = false } = {}) {
    state.path = path;
    if (!keepNotice) state.notice = null;
    state.armed = null;

    const result = await connection.call(`/files${path ? `?path=${encodeURIComponent(path)}` : ''}`);
    if (!screen.isShowing('files')) return;

    if (result?.ok) {
      state.data = result;
      state.error = null;
    } else {
      state.error = errorOf(result);
      if (state.data) state.notice = refusal(failed(state.error));
    }
    screen.draw();
  }

  /** `describe` gives the sentence for a change that worked. */
  async function change(body, describe) {
    state.notice = { tone: 'info', text: 'Working…' };
    state.renaming = null;
    state.isMakingFolder = false;
    screen.draw();

    const result = await connection.call('/files/action', body);
    state.notice = result?.ok ? { tone: 'ok', text: describe(result) } : refusal(result);
    const isOpenFileGone = result?.ok && body.action === 'delete' && state.file?.path === body.path;
    if (isOpenFileGone) editor.forgetFile();

    if (state.file) screen.draw();
    else await readFolder(state.path, { keepNotice: true });
  }

  function deleteItem(path) {
    if (state.armed !== path) return arm(path);

    state.armed = null;
    const name = nameOf(path);
    change({ action: 'delete', path }, ({ kept }) => (
      kept ? `Deleted ${name}. A copy is in ${kept}.` : `Deleted ${name} for good.`
    ));
  }

  function arm(path) {
    state.armed = path;
    screen.draw();
    setTimeout(() => {
      if (state.armed !== path) return;
      state.armed = null;
      if (screen.isShowing('files')) screen.draw();
    }, SECOND_CLICK_MS);
  }

  function rename(path, name) {
    if (name && name !== nameOf(path)) {
      change({ action: 'rename', path, name }, result => `Renamed to ${nameOf(result.path)}.`);
    } else {
      state.renaming = null;
      screen.draw();
    }
  }

  function makeFolder(name) {
    if (name) change({ action: 'mkdir', path: state.path, name }, () => `Created folder ${name}.`);
  }

  function openFolder(path) {
    state.renaming = null;
    state.isMakingFolder = false;
    uploads.forgetQuestion();
    readFolder(path);
  }

  function askNewName(path) {
    state.renaming = path;
    state.armed = null;
    screen.draw();
    screen.find('#rename-input')?.select();
  }

  function askFolderName() {
    state.isMakingFolder = true;
    state.renaming = null;
    screen.draw();
    screen.find('#mkdir-input')?.focus();
  }

  // Leaves the page the visitor is on for the full text of server.properties.
  function openProperties() {
    state.file = null;
    location.hash = link('files');
    editor.openFile('server.properties');
  }

  const actions = {
    'files-retry': () => readFolder(state.path),
    'files-refresh': () => readFolder(state.path),
    'mkdir-open': askFolderName,
    'mkdir-cancel': () => { state.isMakingFolder = false; screen.draw(); },
    'rename-cancel': () => { state.renaming = null; screen.draw(); },
    ...editor.actions,
    ...uploads.actions,
  };

  // The top folder's path is empty, so `dir` and `delete` count as soon as they are there.
  function onClick({ dir, open: file, rename: renamed, delete: deleted, do: action }, button) {
    if (dir !== undefined) openFolder(dir);
    else if (file) editor.openFile(file);
    else if (renamed) askNewName(renamed);
    else if (deleted !== undefined) deleteItem(deleted);
    else actions[action]?.(button);
  }

  function onSubmit(form) {
    if (form.id === 'rename-form') rename(form.dataset.path, screen.find('#rename-input').value);
    if (form.id === 'mkdir-form') makeFolder(screen.find('#mkdir-input').value.trim());
  }

  return {
    state,
    view,
    open,
    onClick,
    onSubmit,
    onInput: editor.onInput,
    onChange: uploads.onChange,
    openProperties,
    hasUnsavedText: () => state.isDirty,
    uploads,
    forgetFolder: () => { state.data = null; },
  };
}

const NEW_FOLDER_FORM = '<form class="inline-form" id="mkdir-form" autocomplete="off">'
  + '<label class="visually-hidden" for="mkdir-input">Folder name</label>'
  + '<input id="mkdir-input" maxlength="255" placeholder="Folder name" spellcheck="false">'
  + '<button class="mc-button small primary">Create</button>'
  + '<button type="button" class="mc-button small" data-do="mkdir-cancel">Cancel</button></form>';

function crumbs(parts) {
  const folders = parts.map((part, place) => {
    const path = parts.slice(0, place + 1).join('/');
    return `<button class="crumb" data-dir="${esc(path)}">${esc(part)}</button>`;
  });
  return ['<button class="crumb" data-dir="">minecraft</button>', ...folders].join(sprite('chevron'));
}

function upButton(parts) {
  const parent = parts.slice(0, -1).join('/');
  return `<button class="file-row" data-dir="${esc(parent)}"><span class="slot">${sprite('arrow', 'up')}</span>`
    + '<span class="file-name">Up one folder</span></button>';
}

function entryButton(entry, path, isWorld) {
  const target = entry.folder ? `data-dir="${esc(path)}"` : `data-open="${esc(path)}"`;
  return `<button class="file-main" ${target}><span class="slot">${sprite(pictureOf(entry, isWorld))}</span>`
    + `<span class="file-name">${esc(entry.name)}${isWorld ? '<small>world</small>' : ''}</span>`
    + `<span class="file-size">${entry.folder ? '' : size(entry.size)}</span>`
    + `<span class="file-time">${when(entry.modified)}</span></button>`;
}

function pictureOf({ folder, editable }, isWorld) {
  if (folder) return isWorld ? 'grass' : 'folder';
  return editable ? 'book' : 'archive';
}

function renameForm(name, path) {
  return `<form class="inline-form" id="rename-form" data-path="${esc(path)}" autocomplete="off">`
    + `<label class="visually-hidden" for="rename-input">New name for ${esc(name)}</label>`
    + `<input id="rename-input" maxlength="255" value="${esc(name)}" spellcheck="false">`
    + '<button class="mc-button small primary">Save</button>'
    + '<button type="button" class="mc-button small" data-do="rename-cancel">Cancel</button></form>';
}

function downloadLink(name, path) {
  return `<a class="mc-button small" href="${fileAddress(path)}" download="${esc(name)}"`
    + ` aria-label="Download ${esc(name)}" title="Download">${sprite('arrow', 'down')}</a>`;
}

// These hold secrets or addresses, so the host would refuse the download (DOWNLOAD_DENIED).
function isDownloadRefused(path) {
  return /^(logs|crash-reports)(\/|$)/.test(path) || /^server\.properties/.test(nameOf(path));
}

function pathIn(folder, name) {
  return folder ? `${folder}/${name}` : name;
}

function nameOf(path) {
  return path.split('/').pop();
}
