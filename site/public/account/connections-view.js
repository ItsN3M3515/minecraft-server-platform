// The account page's "Connected accounts": Discord, passkeys and the authenticator app.
import { esc, when } from '../friends/page-parts.js';
import { site as settings } from '../identity.js';
import { qrPicture } from '../qr.js';
import { codeField, newPasswordFields, usernameField } from '../account/form-parts.js';
import { passkeysWork } from '../account/passkeys.js';

/** One Discord per account. The site refuses the same things again; this says why beforehand.
 *  The owner can disconnect it too and stays the owner. */
export function connectionsView(account, { disabled, choosingPassword }) {
  const discord = account.connected.find(connection => connection.provider === 'discord');
  // Without a Discord login set up, the row only shows to disconnect an old connection.
  const showsDiscord = settings.discord || discord;
  // Discord is the only way in: a username and password are chosen here first, then it goes.
  const needsPassword = discord && choosingPassword && !account.passwordAt;

  return [
    '<ul class="account-list">',
    showsDiscord ? discordRow(discord, disabled) : '',
    ...account.passkeys.map(passkey => passkeyRow(passkey, disabled)),
    addPasskeyRow(account, disabled),
    authenticatorRow(account, disabled),
    '</ul>',
    account.secret ? authenticatorForm(account, disabled) : '',
    needsPassword ? firstPasswordForm(account, disabled) : '',
    showsDiscord ? `<p class="text-muted">${aboutDiscord(discord, account)}</p>` : '',
  ].join('');
}

function row(title, detail, action) {
  return `<li><span><strong>${title}</strong>${detail ? `<small>${detail}</small>` : ''}</span>${action}</li>`;
}

function rowButton(text, label, data, disabled) {
  return `<button class="mc-button small" ${data} aria-label="${label}" ${disabled}>${text}</button>`;
}

function discordRow(discord, disabled) {
  const isSimulated = document.querySelector('.dev-label');
  const title = isSimulated ? 'Discord (simulated)' : 'Discord';
  if (!discord) {
    return row(title, 'Not connected', rowButton('Connect', 'Connect Discord', 'data-do="connect"', disabled));
  }
  const detail = `${esc(discord.name)} · since ${esc(when(discord.created, { withYear: true }))}`;
  return row(title, detail, rowButton('Disconnect', 'Disconnect Discord', 'data-disconnect="discord"', disabled));
}

function passkeyRow(passkey, disabled) {
  const used = passkey.used
    ? `last used ${esc(when(passkey.used, { withYear: true }))}`
    : `since ${esc(when(passkey.created, { withYear: true }))}`;
  const label = `Remove passkey, ${esc(passkey.name)}`;
  const button = rowButton('Remove', label, `data-passkey="${esc(passkey.id)}"`, disabled);
  return row('Passkey', `${esc(passkey.name)} · ${used}`, button);
}

function addPasskeyRow(account, disabled) {
  const hasOne = account.passkeys.length > 0;
  const add = passkeysWork()
    ? rowButton('Add', 'Add a passkey', 'data-do="passkey-add"', disabled)
    : '<small>Not supported by this browser</small>';
  return row(hasOne ? 'Another passkey' : 'Passkey', hasOne ? '' : 'Not connected', add);
}

function authenticatorRow(account, disabled) {
  const title = 'Authenticator app';
  if (account.authenticator) {
    const since = `Since ${esc(when(account.authenticator.created, { withYear: true }))}`;
    const label = 'Disconnect authenticator app';
    return row(title, since, rowButton('Disconnect', label, 'data-do="app-remove"', disabled));
  }
  const connect = rowButton('Connect', 'Connect authenticator app', 'data-do="app-start"', disabled);
  return row(title, 'Not connected', account.secret ? '' : connect);
}

function authenticatorForm(account, disabled) {
  const { secret, username } = account;
  const link = `otpauth://totp/Minecraft:${username || 'account'}?secret=${secret}&issuer=Minecraft`;
  const heading = '<p><strong>Scan with your authenticator app</strong></p>';
  return `<form class="account-form account-unlink" id="app-form">${heading}
      ${qrPicture(link, 'QR code for your authenticator app')}${openAppLink(link)}
      ${typedKey(secret)}${codeField('app-code')}
      ${twoButtons('app-cancel', 'Connect', disabled)}</form>`;
}

/** For a phone that cannot scan: the same secret in groups of four. */
function typedKey(secret) {
  const inFours = esc(secret.replace(/.{4}(?=.)/g, '$& '));
  return `<div class="account-field"><span>Or type this key</span><code class="account-key">${inFours}</code></div>`;
}

function openAppLink(link) {
  return `<a class="mc-button account-open" href="${esc(link)}">Open authenticator app</a>`;
}

function firstPasswordForm(account, disabled) {
  const heading = '<p><strong>Choose a username and password first.</strong></p>';
  return `<form class="account-form account-unlink" id="unlink-form">${heading}
      ${usernameOnce(account.username, 'unlink')}${newPasswordFields('unlink')}
      ${twoButtons('keep', 'Set password and disconnect', disabled)}</form>`;
}

/** A username is permanent: who has one only tells it to the browser's password manager. */
export function usernameOnce(username, form = 'account') {
  if (!username) return usernameField('Permanent', form);
  const hidden = 'class="visually-hidden" tabindex="-1" aria-hidden="true"';
  return `<input ${hidden} autocomplete="username" value="${esc(username)}" readonly>`;
}

function twoButtons(cancelWork, send, disabled) {
  return [
    '<div class="confirm-buttons">',
    `<button type="button" class="mc-button" data-do="${cancelWork}">Cancel</button>`,
    `<button class="mc-button primary" ${disabled}>${send}</button>`,
    '</div>',
  ].join('');
}

function aboutDiscord(discord, account) {
  if (!discord) {
    return 'Connect Discord to log in without typing your password.';
  }
  const signsOut = 'Disconnecting signs out your other devices.';
  return account.rank === 'Owner' ? `You stay the owner if you disconnect it. ${signsOut}` : signsOut;
}
