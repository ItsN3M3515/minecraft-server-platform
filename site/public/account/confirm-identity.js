// "Is it still you?" Dangerous actions ask when the last proof is over 15 minutes old.
import { esc } from '../friends/page-parts.js';
import { site as settings } from '../identity.js';
import { confirmWithDiscord } from '../account/confirm-with-discord.js';
import { passkeyError, passkeysWork, usePasskey } from '../account/passkeys.js';
import { passwordKey } from '../account/password.js';

/** `site` has get, post, refresh and me (who is logged in). The question answers true or false. */
export function createIdentityQuestion({ site, example }) {
  let asking = null;

  // One question at a time: everyone who needs the answer waits for the same one.
  function confirmIdentity() {
    asking ??= ask().finally(() => { asking = null; });
    return asking;
  }

  function ask() {
    const user = site.me();
    if (!user || example) return Promise.resolve(false);
    return new Promise(resolve => openDialog(user, resolve));
  }

  function openDialog(user, resolve) {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-identity';
    dialog.setAttribute('aria-labelledby', 'confirm-title');
    dialog.innerHTML = dialogContent(user);

    const question = {
      dialog,
      user,
      site,
      button: dialog.querySelector('.primary'),
      say(text) { dialog.querySelector('.confirm-note').textContent = text; },
      finish(isConfirmed) {
        dialog.close();
        dialog.remove();
        resolve(isConfirmed);
      },
    };

    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      question.finish(false);
    });
    dialog.querySelector('[data-cancel]').addEventListener('click', () => question.finish(false));
    dialog.querySelector('[data-passkey-confirm]')
      ?.addEventListener('click', event => confirmWithPasskey(question, event.currentTarget));
    dialog.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      if (hasPassword(user)) void confirmWithPassword(question);
      else confirmWithDiscord(question);
    });

    document.body.append(dialog);
    dialog.showModal();
  }

  return confirmIdentity;
}

function hasPassword(user) {
  return user.confirmWith === 'password';
}

function dialogContent(user) {
  const withPassword = hasPassword(user);
  const hidden = 'class="visually-hidden" tabindex="-1" aria-hidden="true"';
  const passwordField = [
    `<input ${hidden} autocomplete="username" value="${esc(user.username)}" readonly>`,
    '<div class="account-field"><label for="confirm-password">Password</label>',
    '<input id="confirm-password" type="password" autocomplete="current-password" maxlength="200" required></div>',
  ].join('');
  const aboutDiscord = settings.discord
    ? '<p>Discord will ask you. You come back to this page; then do the action again.</p>' : '';
  const buttons = [
    '<button type="button" class="mc-button" data-cancel>Cancel</button>',
    user.passkey && passkeysWork()
      ? '<button type="button" class="mc-button" data-passkey-confirm>Use a passkey</button>' : '',
    `<button class="mc-button primary">${withPassword ? 'Confirm' : 'Confirm with Discord'}</button>`,
  ].join('');

  return `<form class="account-form"><h2 id="confirm-title">Is it still you?</h2><p>Confirm to continue.</p>
        ${withPassword ? passwordField : aboutDiscord}
        <p class="confirm-note" role="status"></p><div class="confirm-buttons">${buttons}</div></form>`;
}

async function confirmWithPasskey({ dialog, site, say, finish }, button) {
  button.disabled = true;
  say('Waiting for your device…');
  try {
    const question = await site.post('/api/passkey/question', { for: 'confirm' });
    await site.post('/api/passkey/confirm', await usePasskey(question));
    await site.refresh();
    if (dialog.open) finish(true);
  } catch (error) {
    say(passkeyError(error));
    button.disabled = false;
  }
}

async function confirmWithPassword({ dialog, user, site, button, say, finish }) {
  const input = dialog.querySelector('#confirm-password');
  button.disabled = true;
  say('Checking…');
  try {
    await site.post('/api/confirm', { key: await passwordKey(user.username, input.value) });
    await site.refresh();
    finish(true);
  } catch (error) {
    say(error.text || 'Could not reach the site. Try again.');
    button.disabled = false;
    input.select();
  }
}
