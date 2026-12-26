// Sending files to the host: into the open folder, or an archive that replaces the whole world. The settings page
// sends the server's icon through here too, because only one upload runs at a time.
import { site } from '../identity.js';
import { sprite } from '../pixel.js';
import { failed, WORLD_DOWNLOAD } from './connection.js';
import { esc, size } from './format.js';
import { refusal } from './messages.js';
import { disabledUnless, heading } from './parts.js';

const WORLD_ARCHIVE = /\.(zip|tar|tar\.gz|tgz)$/i;
const WORLD_ARCHIVE_TYPES = '.zip,.tar,.tgz,.gz,application/zip,application/x-tar,application/gzip';

/** Shares the files page's `state`: the folder on the page, the open file and the notice. */
export function createUploads({ connection, screen, state, readFolder, onTask }) {
  let question = null;   // "replace it?", waiting for an answer: { kind: 'file' or 'world', file }
  let progress = null;   // the one upload, from the click until its result: { kind ('file', 'world' or 'icon'), name, loaded, total }

  function fileButton() {
    return `<label class="mc-button ${progress ? 'disabled' : ''}">${sprite('arrow', 'up')} Upload file`
      + `<input type="file" id="upload-input" class="visually-hidden" ${progress ? 'disabled' : ''}></label>`;
  }

  function fileSlot() {
    return questionBox('file') + progressSlot('file');
  }

  function worldView() {
    const canManage = connection.can('worlds.manage');
    const level = state.data?.level;
    return `<section class="panel">${heading('World', connection.tag(level ? esc(level).toUpperCase() : 'SURVIVAL'))}
      <div class="editor-bar">${worldDownload(canManage)}${worldButton(canManage && !progress)}</div>
      ${questionBox('world')}${progressSlot('world')}</section>`;
  }

  function questionBox(kind) {
    if (question?.kind !== kind) return '';

    const { name, size: bytes } = question.file;
    const isWorld = kind === 'world';
    const text = isWorld
      ? `Replace the world with ${name} (${size(bytes)})? Old world: .panel-backups`
      : `${name} already exists here. Replace it? Old file: .panel-backups`;
    return `<div class="confirm-box" role="alert"><span>${esc(text)}</span>`
      + `<button class="mc-button danger" data-do="confirm-go">${isWorld ? 'Replace world' : 'Replace'}</button>`
      + '<button class="mc-button" data-do="confirm-cancel">Cancel</button></div>';
  }

  function progressSlot(kind) {
    const bar = progress?.kind === kind ? progressBar(progress) : '';
    return `<div class="upload-slot" data-kind="${kind}">${bar}</div>`;
  }

  function uploadFile(file) {
    if (!connection.can('files.write')) return;

    const address = `/files/upload?path=${encodeURIComponent(state.path)}&name=${encodeURIComponent(file.name)}`;
    const oldFile = ({ kept }) => (kept ? `. The old one is in ${kept}` : '');
    send({ kind: 'file', address, file }, result => {
      finish(result, () => `Uploaded ${file.name}${oldFile(result)}.`);
    });
  }

  async function replaceWorld(file) {
    if (!connection.can('worlds.manage')) return;

    claimUpload('world', file);
    // Ask first: a refusal after gigabytes have started sending looks like a network error.
    const server = await connection.call('/settings');
    if (server?.ok && server.running) {
      progress = null;
      state.notice = refusal(failed('SERVER_RUNNING'));
      return screen.draw();
    }

    onTask(true);
    const address = `/world/upload?name=${encodeURIComponent(file.name)}`;
    send({ kind: 'world', address, file }, result => {
      onTask(false);
      finish(result, () => `World replaced from ${file.name}.${previousWorld(result)}`);
    });
  }

  // Not every connection keeps the world that was there before.
  function previousWorld({ kept }) {
    return kept ? ` Previous world: ${kept}.` : '';
  }

  // Taken before anything is asked, so a second click or file cannot start another upload meanwhile.
  function claimUpload(kind, file) {
    progress = { kind, name: file.name, loaded: 0, total: file.size };
    question = null;
    state.notice = null;
    screen.draw();
  }

  /** `onDone` always gets one answer: from the host, or the reason nothing was sent. */
  async function send(upload, onDone, isConfirmed = false) {
    const { kind, address, file } = upload;
    claimUpload(kind, file);
    const reason = connection.isFriendsSite && await reasonNotToSend(file);
    if (reason) {
      progress = null;
      return onDone(failed(reason));
    }

    connection.sendFile(address, file, {
      onProgress: loaded => showProgress(kind, loaded),
      onResult: result => onAnswer(result, upload, onDone, isConfirmed),
    });
  }

  async function reasonNotToSend(file) {
    if (file.size > site.uploadLimit) return 'UPLOAD_LIMIT';
    return await connection.isRecentlyConfirmed() ? null : 'CONFIRM_REQUIRED';
  }

  function showProgress(kind, loaded) {
    if (!progress) return;
    progress.loaded = loaded;
    const slot = screen.find(`.upload-slot[data-kind=${kind}]`);
    if (slot) slot.outerHTML = progressSlot(kind);
  }

  async function onAnswer(result, upload, onDone, isConfirmed) {
    // The site's clock decides. If it says the last check is too old after all, ask and send once more.
    if (connection.isFriendsSite && !isConfirmed && result?.error === 'CONFIRM_REQUIRED') {
      showProgress(upload.kind, 0);
      if (await connection.confirm()) return send(upload, onDone, true);
    }
    progress = null;
    onDone(result);
  }

  function finish(result, describe) {
    state.notice = result?.ok ? { tone: 'ok', text: describe() } : refusal(result);
    if (screen.isShowing('files') && !state.file) readFolder(state.path, { keepNotice: true });
    else screen.draw();
  }

  function onChange({ id }, file) {
    if (progress) return;
    if (id === 'world-input') chooseWorld(file);
    if (id === 'upload-input') chooseFile(file);
  }

  function chooseWorld(file) {
    if (WORLD_ARCHIVE.test(file.name)) question = { kind: 'world', file };
    else state.notice = refusal(failed('WORLD_TYPE'));
    screen.draw();
  }

  function chooseFile(file) {
    const isTaken = state.data?.entries.some(entry => entry.name === file.name);
    if (!isTaken) return uploadFile(file);

    question = { kind: 'file', file };
    screen.draw();
  }

  function answerYes() {
    if (!question) return;
    if (question.kind === 'world') replaceWorld(question.file);
    else uploadFile(question.file);
  }

  function forgetQuestion() {
    question = null;
  }

  const actions = {
    'confirm-go': answerYes,
    'confirm-cancel': () => { forgetQuestion(); screen.draw(); },
  };

  return {
    fileButton,
    fileSlot,
    worldView,
    progressSlot,
    send,
    onChange,
    forgetQuestion,
    actions,
    isUploading: () => progress !== null,
  };
}

function worldDownload(canManage) {
  const target = canManage ? `href="${WORLD_DOWNLOAD}" download` : 'aria-disabled="true"';
  return `<a class="mc-button primary ${disabledUnless(canManage)}" ${target}>`
    + `${sprite('arrow', 'down')} Download world (.tar)</a>`;
}

function worldButton(canReplace) {
  const off = disabledUnless(canReplace);
  return `<label class="mc-button ${off}">${sprite('arrow', 'up')} Replace from archive`
    + `<input type="file" id="world-input" class="visually-hidden" accept="${WORLD_ARCHIVE_TYPES}" ${off}></label>`;
}

function progressBar({ kind, name, loaded, total }) {
  const percent = total ? Math.min(100, Math.floor(loaded * 100 / total)) : 0;
  const saving = kind === 'world' ? 'unpacking on the host…' : 'saving on the host…';
  const text = loaded >= total ? saving : `${percent}% of ${size(total)}`;
  return `<label class="upload-bar"><span>${esc(name)} · ${text}</span>`
    + `<progress max="100" value="${percent}">${percent}%</progress></label>`;
}
