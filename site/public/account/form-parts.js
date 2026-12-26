// The labelled fields and the note that the login, sign-up and account pages share.
import { heading, icon, noteText } from '../friends/page-parts.js';

export const BACK_BUTTON = '<a class="mc-button small account-back" href="#/servers/survival/overview">'
  + `${icon('arrow', 'flip')} Back to the server</a>`;

const SIX_DIGITS = 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" title="6 digits"';
const USERNAME_SHAPE =
  'minlength="3" maxlength="20" pattern="[A-Za-z0-9_]+" title="3 to 20 letters, numbers or underscores"';

export function field(id, label, attributes, hint = '') {
  const input = `<input id="${id}" required spellcheck="false" autocapitalize="none" ${attributes}>`;
  const hintText = hint ? `<small id="${id}-hint">${hint}</small>` : '';
  return `<div class="account-field"><label for="${id}">${label}</label>${input}${hintText}</div>`;
}

/** `form` keeps ids apart when two forms on one page ask for the same things. */
export function usernameField(hint = '', form = 'account') {
  const describedBy = hint ? `aria-describedby="${form}-username-hint"` : '';
  return field(`${form}-username`, 'Username', `autocomplete="username" ${USERNAME_SHAPE} ${describedBy}`, hint);
}

export function newPasswordFields(form = 'account') {
  const isNew = 'type="password" autocomplete="new-password"';
  const attributes = `${isNew} minlength="12" maxlength="200" aria-describedby="${form}-password-hint"`;
  return field(`${form}-password`, 'Password', attributes, 'At least 12 characters.')
    + field(`${form}-again`, 'Password again', `${isNew} maxlength="200"`);
}

export function codeField(id, label = 'Code from your authenticator app') {
  return field(id, label, SIX_DIGITS);
}

export function noteSlot(notice) {
  return `<div id="account-note">${noteText(notice)}</div>`;
}

export function panelHeading(title, tag, example) {
  return heading(title, example ? 'EXAMPLE DATA' : tag);
}
