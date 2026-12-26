// The pages before the account: log in, login on hold, create an account.
import { esc } from '../friends/page-parts.js';
import { site as settings } from '../identity.js';
import {
  BACK_BUTTON, codeField, field, newPasswordFields, noteSlot, usernameField,
} from '../account/form-parts.js';
import { passkeysWork } from '../account/passkeys.js';

const HUMAN_CHECK = '<div id="human-check" class="human-check"></div>';

export function loginView({ example, notice }) {
  const password = 'type="password" autocomplete="current-password" maxlength="200"';
  const otherWays = [
    discordButton('Log in with Discord', example),
    passkeysWork() ? '<button class="mc-button" data-do="passkey-login">Log in with a passkey</button>' : '',
    '<a class="mc-button" href="#/signup">Create an account</a>',
  ].join('');

  return `${BACK_BUTTON}<section class="panel account-entry"><h1>Log in</h1>${noteSlot(notice)}
      <form class="account-form" id="login-form">${usernameField()}
      ${field('account-password', 'Password', password)}
      ${HUMAN_CHECK}<button class="mc-button primary">Log in</button></form>
      <div class="account-other">${otherWays}</div></section>`;
}

/** `ways` says which proofs this person can give. The sentence is the owner's own. */
export function heldView({ notice, ways }) {
  const codeForm = [
    '<form class="account-form account-code" id="held-code-form">',
    codeField('held-code'),
    '<button class="mc-button primary">Verify code</button>',
    '</form>',
  ].join('');
  const buttons = [
    ways.discord ? '<button class="mc-button primary" data-do="verify">Verify with Discord</button>' : '',
    ways.passkey && passkeysWork()
      ? '<button class="mc-button primary" data-do="passkey-login">Verify with a passkey</button>' : '',
    '<button class="mc-button" data-do="held-cancel">Cancel</button>',
  ].join('');

  return `${BACK_BUTTON}<section class="panel account-entry"><h1>Login on hold</h1>${noteSlot(notice)}
      <p>Suspicious activity was detected, further verification of your identity is needed.</p>
      <p role="status">Waiting for approval</p>
      ${ways.authenticator ? codeForm : ''}
      <div class="account-buttons">${buttons}</div></section>`;
}

export function signupView({ example, notice }) {
  const username = usernameField('3 to 20 letters, numbers or underscores. Permanent.');
  const name = field('account-name', 'Name others see', 'autocomplete="nickname" maxlength="40"');
  const otherWays = discordButton('Use Discord instead', example)
    + '<a class="mc-button" href="#/login">I have an account</a>';

  return `${BACK_BUTTON}<section class="panel account-entry"><h1>Create an account</h1>${noteSlot(notice)}
      <form class="account-form" id="signup-form">${username}
      ${name}${newPasswordFields()}
      ${HUMAN_CHECK}<button class="mc-button primary">Create account</button></form>
      <div class="account-other">${otherWays}</div></section>`;
}

export function insideView(person) {
  return [
    '<section class="panel empty-state">',
    '<h1>You are logged in</h1>',
    `<p>${esc(person?.name)}</p>`,
    '<a class="mc-button primary" href="#/account">Your account</a>',
    '</section>',
  ].join('');
}

// Only when the owner set up a Discord login.
function discordButton(text, example) {
  if (!settings.discord) return '';
  return `<a class="mc-button" ${example ? 'aria-disabled="true"' : 'href="/auth/login"'}>${text}</a>`;
}
