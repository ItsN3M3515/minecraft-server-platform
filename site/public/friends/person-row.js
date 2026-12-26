// One person on the Ranks page: their player, rank, exceptions, and the box for a new password.
import { esc, noteText, when } from '../friends/page-parts.js';
import { exceptionRow, findRole, mayGive, rankOptions } from '../friends/rank-fields.js';
import { head } from '../skins.js';

/** `page` has ranks, has (own permissions), disabled, openPerson and reset. */
export function personRow(person, page) {
  const isOpen = page.openPerson === person.id;
  const isFixed = person.owner || person.locked;
  const isResetting = page.reset?.id === person.id;

  return `<div class="rank-person ${isOpen ? 'open' : ''}"><div class="rank-person-row">`
    + `<span class="slot">${head(person.player || '')}</span>${personName(person)}${playerPicker(person, page)}
        ${isFixed ? fixedRank(person, page.ranks) : rankAndButtons(person, page, isOpen)}</div>
        ${isResetting && !isFixed ? resetBox(person, page) : ''}
        ${isOpen && !isFixed ? exceptions(person, page) : ''}</div>`;
}

function personName(person) {
  const count = Object.keys(person.overrides).length;
  const facts = [
    person.username ? `${esc(person.username)} · ` : '',
    person.lastLogin ? `Last login ${esc(when(person.lastLogin))}` : 'Never logged in',
    count ? ` · ${count} exception${count > 1 ? 's' : ''}` : '',
  ].join('');
  return `<span><strong>${esc(person.name)}</strong><small class="text-muted">${facts}</small></span>`;
}

function playerPicker(person, { ranks, disabled }) {
  if (!person.mayPick) return '';

  const id = `player-${esc(person.id)}`;
  const own = person.player ? [person.player] : [];
  const names = [...new Set([...own, ...ranks.players])];
  const options = names.map(name => {
    const isTaken = belongsToAnother(name, person, ranks.people);
    const isChosen = name === person.player ? 'selected' : '';
    return `<option ${isChosen} ${isTaken ? 'disabled' : ''}>${esc(name)}</option>`;
  });
  return [
    `<label class="visually-hidden" for="${id}">Minecraft player of ${esc(person.name)}</label>`,
    `<select id="${id}" data-person-player="${esc(person.id)}" ${disabled}>`,
    `<option value="">No player</option>${options.join('')}</select>`,
  ].join('');
}

// One account per player: someone else's is greyed, as the Worker would refuse it.
function belongsToAnother(name, person, people) {
  return people.some(other => other.id !== person.id && other.player?.toLowerCase() === name.toLowerCase());
}

function fixedRank(person, ranks) {
  const rank = person.owner ? 'Owner' : findRole(ranks, person.role)?.name || 'Visitor';
  return `<span class="badge ${person.owner ? 'green' : ''}"><span class="dot"></span>${esc(rank)}</span>`;
}

function rankAndButtons(person, page, isOpen) {
  const { ranks, disabled } = page;
  const id = esc(person.id);
  const name = esc(person.name);
  const exceptionsButton = `<button class="mc-button small" data-person="${id}" `
    + `aria-expanded="${isOpen}">${isOpen ? 'Close' : 'Exceptions'}</button>`;
  const deleteButton = `<button class="mc-button small" data-delete-person="${id}" `
    + `aria-label="Delete website account of ${name}" ${disabled}>Delete</button>`;

  return `<label class="visually-hidden" for="rank-${id}">Rank of ${name}</label>`
    + `<select id="rank-${id}" data-person-role="${id}" ${disabled}>${rankOptions(person.role, page)}</select>
        ${exceptionsButton}
        ${person.username ? resetButton(person, page) : ''}
        ${ranks.owner ? deleteButton : ''}`;
}

function resetButton(person, page) {
  const isAllowed = mayGive(permissionsOf(person, page.ranks), page);
  const refused = isAllowed ? '' : 'disabled title="Only the owner can reset this"';
  return [
    `<button class="mc-button small" data-reset="${esc(person.id)}"`,
    `aria-expanded="${page.reset?.id === person.id}"`,
    `aria-label="Reset the password of ${esc(person.name)}"`,
    `${page.disabled || refused}>Reset password</button>`,
  ].join(' ');
}

/** What this person may do now: an exception counts before the rank. */
function permissionsOf(person, ranks) {
  const role = findRole(ranks, person.role);
  return ranks.permissions.map(permission => permission.id).filter(id => {
    const exception = person.overrides[id];
    return exception ? exception === 'allow' : role?.permissions.includes(id);
  });
}

function exceptions(person, page) {
  const role = findRole(page.ranks, person.role);
  const rows = page.ranks.permissions.map(permission => exceptionRow(permission, {
    id: `ov-${esc(person.id)}-${esc(permission.id)}`,
    data: `data-override="${esc(permission.id)}" data-who="${esc(person.id)}"`,
    role,
    overrides: person.overrides,
    disabled: page.disabled || (mayGive([permission.id], page) ? '' : 'disabled'),
  }));
  return `<div class="rank-exceptions">${rows.join('')}</div>`;
}

// The password is made in this browser; the site only gets its key, like at sign-up.
function resetBox(person, { reset, disabled }) {
  const content = reset.password ? newPassword(person, reset) : resetQuestion(person, disabled);
  return `<div class="rank-reset" role="group" aria-label="New password for ${esc(person.name)}">${content}</div>`;
}

function newPassword(person, { password, notice }) {
  const login = `New password for <strong>${esc(person.username)}</strong>: <code>${esc(password)}</code>`;
  return `<p>${login}</p><p>Shown only once.</p>${noteText(notice)}
      <div class="confirm-buttons">`
    + '<button class="mc-button primary" data-do="copy-reset">Copy username and password</button>'
    + '<button class="mc-button" data-do="reset-close">Done</button></div>';
}

function resetQuestion(person, disabled) {
  return `<p>Make a new password for <strong>${esc(person.name)}</strong>? The old one stops working.</p>
      <div class="confirm-buttons">`
    + `<button class="mc-button" data-do="reset-close" ${disabled}>Cancel</button>`
    + `<button class="mc-button primary" data-do="reset-go" ${disabled}>Make new password</button></div>`;
}
