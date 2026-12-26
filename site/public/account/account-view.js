// The account page: name, Minecraft player, password, connected accounts, devices and recent logins.
import { esc, icon, when as whenShort } from '../friends/page-parts.js';
import { head } from '../skins.js';
import { connectionsView, usernameOnce } from '../account/connections-view.js';
import {
  BACK_BUTTON, codeField, field, newPasswordFields, noteSlot, panelHeading,
} from '../account/form-parts.js';

const LOGIN_WAYS = { signup: 'Sign-up', password: 'Password', discord: 'Discord', passkey: 'Passkey' };
const THIS_DEVICE = '<span class="badge green"><span class="dot"></span>This device</span>';
const BETWEEN_PANELS = '\n      ';

/** `account` is null until the site answered; `error` then says why it did not. */
export function accountView({ account, error, notice, example, isBusy, choosingPassword }) {
  if (error && !account) return failedView(error);
  if (!account) return '<section class="panel empty-state"><h1>Account</h1><p>Reading…</p></section>';

  const options = { example, choosingPassword, disabled: isBusy ? 'disabled' : '' };
  const panels = [
    personPanel(account, options),
    `<section class="panel" id="account-player">${playerContent(account, options)}</section>`,
    passwordPanel(account, options),
    connectionsPanel(account, options),
    devicesPanel(account, options),
    loginsPanel(account, options),
  ];
  const top = `${BACK_BUTTON}<h1 class="visually-hidden">Account</h1>${noteSlot(notice)}`;
  return `<div class="account-page">${[top, ...panels].join(BETWEEN_PANELS)}</div>`;
}

/** The Minecraft player: proved with a code the server whispers in the game, or picked by the owner on Ranks. */
export function playerContent(account, { example, disabled }) {
  const heading = panelHeading('Minecraft player', account.player ? 'LINKED' : 'NOT LINKED', example);
  return heading + playerView(account, disabled);
}

function when(time) {
  return esc(whenShort(time, { withYear: true }));
}

function failedView(error) {
  return `<section class="panel empty-state">${icon('info', 'big-px')}<h1>Account</h1><p>${esc(error)}</p>`
    + '<button class="mc-button" data-do="retry">Try again</button></section>';
}

function personPanel(account, { example, disabled }) {
  const facts = [
    ['Username', account.username ? esc(account.username) : 'Not chosen yet'],
    ['Rank', esc(account.rank)],
    ['Member since', when(account.created)],
  ].map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');
  const nameAttributes = `maxlength="40" autocomplete="nickname" value="${esc(account.name)}"`;

  return `<section class="panel">${panelHeading('Your account', esc(account.rank).toUpperCase(), example)}
        <dl class="account-facts">${facts}</dl>
        <form class="account-form" id="name-form">${field('account-name', 'Name others see', nameAttributes)}`
    + `<button class="mc-button" ${disabled}>Save name</button></form></section>`;
}

function playerView(account, disabled) {
  if (account.player) return linkedPlayer(account.player.name, disabled);

  const code = account.playerCode;
  if (code?.state === 'sent') return playerCodeForm(code.name, disabled);
  if (code?.state === 'waiting') return `<p role="status">Whispering a code to ${esc(code.name)}…</p>`;

  const failed = code ? '<p role="status">Code not delivered.</p>' : '';
  return failed + (account.online.length ? pickPlayerForm(account.online, disabled) : nobodyOnline(disabled));
}

function linkedPlayer(name, disabled) {
  const label = `Unlink ${esc(name)}`;
  return [
    '<ul class="account-list"><li>',
    `<span class="account-player"><span class="slot">${head(name)}</span><strong>${esc(name)}</strong></span>`,
    `<button class="mc-button small" data-do="player-unlink" aria-label="${label}" ${disabled}>Unlink</button>`,
    '</li></ul>',
  ].join('');
}

function playerCodeForm(name, disabled) {
  return `<form class="account-form" id="code-form">${codeField('player-code', `Code whispered to ${esc(name)}`)}
      <div class="account-buttons"><button class="mc-button primary" ${disabled}>Link player</button>`
    + `<button type="button" class="mc-button" data-do="player-again" ${disabled}>New code</button></div></form>`;
}

function pickPlayerForm(names, disabled) {
  return [
    '<form class="account-form" id="player-form">',
    '<div class="account-field">',
    '<label for="player-name">Your player, online now</label>',
    `<select id="player-name">${names.map(name => `<option>${esc(name)}</option>`).join('')}</select>`,
    '</div>',
    `<button class="mc-button" ${disabled}>Whisper me a code</button>`,
    '</form>',
  ].join('');
}

function nobodyOnline(disabled) {
  return `<p>Nobody is online.</p><button class="mc-button" data-do="retry" ${disabled}>Check again</button>`;
}

function passwordPanel(account, { example, disabled }) {
  const tag = account.passwordAt ? `SET ${when(account.passwordAt).toUpperCase()}` : 'NOT SET';
  const button = account.passwordAt ? 'Change password' : 'Add password';

  return `<section class="panel">${panelHeading('Password', tag, example)}
        <form class="account-form" id="password-form">${usernameOnce(account.username)}${newPasswordFields()}`
    + `<button class="mc-button" ${disabled}>${button}</button></form></section>`;
}

function connectionsPanel(account, options) {
  const heading = panelHeading('Connected accounts', '', options.example);
  return `<section class="panel">${heading}${connectionsView(account, options)}</section>`;
}

function devicesPanel(account, { example, disabled }) {
  const { devices } = account;
  const hasOthers = devices.some(device => !device.here);
  const signOutOthers = `<button class="mc-button" data-do="others" ${disabled}>Sign out all other devices</button>`;

  return [
    `<section class="panel">${panelHeading('Devices', `${devices.length} LOGGED IN`, example)}`,
    `<ul class="account-list">${devices.map(device => deviceRow(device, disabled)).join('')}</ul>`,
    hasOthers ? signOutOthers : '',
    '</section>',
  ].join('');
}

function deviceRow(device, disabled) {
  const country = device.country ? ` · ${esc(device.country)}` : '';
  const signOut = signOutButton(device.id, `Sign out ${esc(device.device)}`, disabled);
  return [
    `<li><span><strong>${esc(device.device)}</strong><small>Last used ${when(device.seen)}${country}</small></span>`,
    device.here ? THIS_DEVICE : signOut,
    '</li>',
  ].join('');
}

function loginsPanel(account, { example, disabled }) {
  const columns = '<th>When</th><th>How</th><th>Device</th><th>Country</th>'
    + '<th><span class="visually-hidden">Still signed in</span></th>';
  const rows = account.logins.map(login => loginRow(login, disabled)).join('');

  return [
    `<section class="panel">${panelHeading('Recent logins', 'KEPT 90 DAYS', example)}`,
    '<div class="friends-table-wrap"><table class="friends-table">',
    `<thead><tr>${columns}</tr></thead><tbody>${rows}</tbody>`,
    '</table></div></section>',
  ].join('');
}

function loginRow(login, disabled) {
  const cells = [
    when(login.at),
    esc(LOGIN_WAYS[login.how] || login.how),
    esc(login.device),
    esc(login.country || 'Unknown'),
    loginSession(login, disabled),
  ];
  return `<tr>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`;
}

/** Empty when that login is no longer signed in. */
function loginSession(login, disabled) {
  if (!login.session) return '';
  if (login.here) return THIS_DEVICE;
  const label = `Sign out ${esc(login.device)}, logged in ${when(login.at)}`;
  return signOutButton(login.session, label, disabled);
}

function signOutButton(id, label, disabled) {
  const attributes = `data-sign-out="${esc(id)}" aria-label="${label}"`;
  return `<button class="mc-button small" ${attributes} ${disabled}>Sign out</button>`;
}
