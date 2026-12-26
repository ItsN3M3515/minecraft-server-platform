// The Create accounts page: the form, and the username and password that are shown once.
import { esc, heading, noteText } from '../friends/page-parts.js';
import { exceptionRow, findRole, mayGive, rankOptions } from '../friends/rank-fields.js';

/** `page` has ranks (the site's answer), has (own permissions), example, disabled, notice, draft and isOpen. */
export function createAccountView(page) {
  const { draft, disabled, notice } = page;
  const generate = `<button type="button" class="mc-button" data-do="generate" ${disabled}>Generate</button>`;
  const fields = [
    draftField('username', 'Username', page, {
      attributes: 'maxlength="20" autocomplete="off" required',
      hint: '3 to 20 letters, numbers or underscores. Permanent.',
    }),
    draftField('name', 'Name others see', page, {
      attributes: 'maxlength="40" autocomplete="off"',
      hint: 'Optional',
    }),
    draftField('password', 'Password', page, {
      attributes: 'maxlength="200" autocomplete="off" required',
      hint: 'At least 12 characters',
      button: generate,
    }),
    `<div class="account-field"><label for="new-role">Rank</label>`
      + `<select id="new-role" data-draft="role" ${disabled}>${rankOptions(draft.role, page)}</select></div>`,
    exceptionsButton(page),
    page.isOpen ? exceptions(page) : '',
    `${noteText(notice)}<button class="mc-button primary" ${disabled}>Create account</button>`,
  ];

  return `<section class="panel">${heading('Create an account', page.example ? 'EXAMPLE DATA' : 'NO CONNECTIONS')}
      <form class="account-form" id="create-account" autocomplete="off" novalidate>
        ${fields.join('\n        ')}</form></section>`;
}

/** `made` is the new account: username, password and rank name. */
export function accountMadeView(made, { example, notice }) {
  const facts = `<div><dt>Username</dt><dd>${esc(made.username)}</dd></div>`
    + `<div><dt>Password</dt><dd><code>${esc(made.password)}</code></dd></div>`;
  const buttons = [
    '<button class="mc-button primary" data-do="copy-account">Copy username and password</button>',
    '<button class="mc-button" data-do="another">Create another</button>',
    '<a class="mc-button" href="#/servers/survival/ranks">See ranks</a>',
  ].join('');

  return `<section class="panel">${heading('Account created', example ? 'EXAMPLE DATA' : esc(made.rank).toUpperCase())}
      <dl class="account-facts new-account">${facts}</dl>
      <p class="text-muted friends-lead">Shown only once.</p>${noteText(notice)}
      <div class="account-buttons">${buttons}</div></section>`;
}

function draftField(name, label, { draft, disabled }, { attributes, hint, button = '' }) {
  const id = `new-${name}`;
  const input = `<input id="${id}" data-draft="${name}" value="${esc(draft[name])}" spellcheck="false" `
    + `autocapitalize="none" aria-describedby="${id}-hint" ${attributes} ${disabled}>`;
  return [
    `<div class="account-field"><label for="${id}">${label}</label>`,
    `<span class="account-line">${input}${button}</span>`,
    `<small id="${id}-hint">${hint}</small></div>`,
  ].join('');
}

function exceptionsButton({ draft, isOpen }) {
  const count = Object.keys(draft.overrides).length;
  const text = isOpen ? 'Hide permissions' : 'Choose single permissions';
  return '<button type="button" class="mc-button" data-do="exceptions" '
    + `aria-expanded="${isOpen}" aria-controls="new-exceptions">${text}${count ? ` (${count})` : ''}</button>`;
}

function exceptions(page) {
  const { ranks, draft } = page;
  const role = findRole(ranks, draft.role);
  const rows = ranks.permissions.map(permission => exceptionRow(permission, {
    id: `new-ov-${esc(permission.id)}`,
    data: `data-new-override="${esc(permission.id)}"`,
    role,
    overrides: draft.overrides,
    disabled: page.disabled || (mayGive([permission.id], page) ? '' : 'disabled'),
  }));
  return `<div class="rank-person" id="new-exceptions"><div class="rank-exceptions">${rows.join('')}</div></div>`;
}
