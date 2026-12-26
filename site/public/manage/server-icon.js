// How the server looks in Minecraft's server list, on the settings page: choosing, replacing and resetting its icon.
import { fileAddress } from './connection.js';
import { esc } from './format.js';
import { cropToIcon, ICON_SIDE, readIconImage } from './icon-image.js';
import { message } from './messages.js';
import { disabledUnless } from './parts.js';

const ICON_FILE = 'server-icon.png';
const READ_LIMIT_MS = 10000;
const DEFAULT_DESCRIPTION = 'Survival';
const DEFAULT_ICON = '<img width="44" height="44" src="art/grass-side.png" alt="Grass block">';
const NO_FILE_ERRORS = ['NOT_A_FILE', 'NOT_FOUND', 'FILE_NOT_FOUND'];
const NO_ICON = { url: null, text: 'No custom icon', isMissing: true };

/** `settings` is the settings page's state (its reading and draft); `files` the files page, which uploads. */
export function createServerIcon({ connection, screen, settings, readSettings, files }) {
  let saved = null;      // the icon on the host: { url }
  let shown = null;      // the icon on the page; one that was chosen but not sent has a `file` too
  let notice = '';
  let busy = false;
  let isKnownMissing = false;   // the host said there is no icon, or it was just removed
  let lastReading = 0;          // a newer reading or choice makes the older answer useless

  function view() {
    const description = settings.draft.motd ?? settings.data.properties.motd ?? '';
    return `<div class="server-preview">
      <span class="listing-icon">${preview()}</span>
      <div>Survival<br><span id="motd-preview">${esc(description)}</span></div></div>
      <small class="listing-status">${esc(notice || 'Preview')}</small>
      ${connection.can('files.write') ? iconButtons() : ''}`;
  }

  function preview() {
    if (!shown) return DEFAULT_ICON;
    const kind = shown.file ? 'Selected' : 'Saved';
    return `<img width="${ICON_SIDE}" height="${ICON_SIDE}" src="${shown.url}" alt="${kind} server icon">`;
  }

  function iconButtons() {
    const isReady = canChange();
    return `<div class="editor-bar"><button class="mc-button small" data-do="choose-icon" ${disabledUnless(isReady)}>Choose image</button>
      <input hidden id="server-icon-input" type="file" accept="image/png,image/jpeg,image/webp">
      <button class="mc-button small primary" data-do="save-icon" ${disabledUnless(isReady && shown?.file)}>Replace icon</button>
      <button class="mc-button small" data-do="reset-icon" ${disabledUnless(canReset())}>${shown?.file ? 'Cancel preview' : 'Reset'}</button></div>
      <small>Center crop · 64×64 PNG · Restart to apply</small>${files.uploads.progressSlot('icon')}`;
  }

  function canChange() {
    return connection.can('files.write') && !busy && !files.uploads.isUploading();
  }

  function canReset() {
    if (!canChange()) return false;
    if (shown?.file) return true;
    if (!connection.can('settings.edit')) return false;
    return Boolean(saved) || (isKnownMissing && !isDefaultDescription());
  }

  function isDefaultDescription() {
    const { data, draft } = settings;
    return data?.properties.motd === DEFAULT_DESCRIPTION && (draft.motd ?? DEFAULT_DESCRIPTION) === DEFAULT_DESCRIPTION;
  }

  async function read() {
    if (connection.example || !connection.can('files.read')) return;
    if (busy || files.uploads.isUploading() || shown?.file) return;

    isKnownMissing = false;
    const reading = ++lastReading;
    const found = await askForIcon(connection);
    if (reading !== lastReading) return;

    isKnownMissing = found.isMissing;
    saved = found.url ? { url: found.url } : null;
    shown = saved;
    notice = found.text;
    if (screen.isShowing('settings')) showReading();
  }

  function showReading() {
    updateResetButton();
    const picture = screen.find('.listing-icon');
    if (!picture) return;
    picture.innerHTML = preview();
    screen.find('.listing-status').textContent = notice;
  }

  function updateResetButton() {
    const button = screen.find('[data-do=reset-icon]');
    if (button) button.disabled = !canReset();
  }

  async function choose(file) {
    if (!canChange()) return;

    lastReading++;
    busy = true;
    try {
      shown = await cropToIcon(file, ICON_FILE);
      notice = 'Preview only. Replace icon to save.';
    } catch {
      notice = 'Choose a PNG, JPEG or WebP under 8 MB.';
    } finally {
      stopBeingBusy();
    }
  }

  async function save() {
    if (!shown?.file || !canChange()) return;

    busy = true;
    try {
      const upload = { kind: 'icon', address: `/files/upload?path=&name=${ICON_FILE}`, file: shown.file };
      await files.uploads.send(upload, onSaved);
    } finally {
      stopBeingBusy();
    }
  }

  function onSaved(result) {
    if (result?.ok) {
      saved = { url: shown.url };
      shown = saved;
    }
    notice = result?.ok ? 'Icon saved. Restart to apply.' : message(result?.error);
    if (screen.isShowing('settings')) screen.draw();
  }

  async function reset() {
    if (!canChange()) return;
    if (shown?.file) return cancelPreview();
    if (!canReset() || !window.confirm('Reset to “Survival” and the default icon? PNG backup in Files.')) return;

    lastReading++;
    busy = true;
    notice = 'Resetting…';
    screen.draw();
    try {
      notice = await resetListing();
    } finally {
      stopBeingBusy();
    }
  }

  function cancelPreview() {
    shown = saved;
    notice = saved ? 'Saved icon' : 'Preview';
    screen.draw();
    return read();
  }

  /** Puts back the description, then the icon. Gives the sentence that says how far it came. */
  async function resetListing() {
    const descriptionProblem = await resetDescription();
    if (descriptionProblem) return descriptionProblem;

    const iconProblem = saved && await removeIcon();
    return iconProblem || 'Listing reset. Restart to apply.';
  }

  async function resetDescription() {
    const { data } = settings;
    if (data.properties.motd !== DEFAULT_DESCRIPTION) {
      const change = { values: { motd: DEFAULT_DESCRIPTION }, mtime: data.mtime };
      const result = await connection.call('/settings', change);
      if (!result?.ok) return message(result?.error);
      delete settings.draft.motd;
      await readSettings();
    }
    delete settings.draft.motd;
    return null;
  }

  // The old icon is renamed, not deleted, so it can be put back from the files page.
  async function removeIcon() {
    const name = `previous-icon-${crypto.randomUUID()}.png`;
    const result = await connection.call('/files/action', { action: 'rename', path: ICON_FILE, name });
    if (!result?.ok) return `Description reset. Icon: ${message(result?.error)}`;

    saved = null;
    shown = null;
    isKnownMissing = true;
    files.forgetFolder();
    return null;
  }

  function stopBeingBusy() {
    busy = false;
    if (screen.isShowing('settings')) screen.draw();
  }

  const actions = {
    'choose-icon': () => screen.find('#server-icon-input')?.click(),
    'save-icon': save,
    'reset-icon': reset,
  };

  return { view, read, choose, updateResetButton, isBusy: () => busy, actions };
}

async function askForIcon(connection) {
  try {
    if (await isNotInFolder(connection)) return NO_ICON;

    const signal = AbortSignal.timeout(READ_LIMIT_MS);
    const response = await fetch(fileAddress(ICON_FILE), { cache: 'no-store', signal });
    if (isFile(response)) return { url: await readIconImage(response), text: 'Saved icon', isMissing: false };

    const { error } = await response.json();
    if (NO_FILE_ERRORS.includes(error)) return NO_ICON;
  } catch { /* An answer that cannot be read says nothing about the icon. */ }
  return { url: null, text: 'Saved icon unavailable', isMissing: false };
}

// Asking for a file that is not there shows as an error in the browser, so look first.
async function isNotInFolder(connection) {
  const folder = await connection.call('/files?path=');
  return Boolean(folder?.ok) && !folder.entries.some(entry => entry.name === ICON_FILE);
}

function isFile(response) {
  if (!response.ok) return false;
  return response.headers.get('content-type')?.split(';')[0] === 'application/octet-stream';
}
