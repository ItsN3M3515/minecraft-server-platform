// The Ranks page: logins on hold, the people, and what each rank can do.
import { esc, heading, noteText, when } from '../friends/page-parts.js';
import { personRow } from '../friends/person-row.js';
import { mayGive } from '../friends/rank-fields.js';

/** `page` has ranks (the site's answer), has (own permissions), example, disabled, notice, openPerson and reset. */
export function ranksView(page) {
  const { ranks } = page;
  return `${ranks.waiting?.length ? waitingPanel(page) : ''}${peoplePanel(page)}
      <section class="panel">${heading('What each rank can do', tag(page, `${ranks.roles.length} RANKS`))}
      ${rankTable(page)}
      <h3 class="sub-heading">Your own ranks</h3>
      ${ownRanks(page)}</section>`;
}

function tag({ example }, text) {
  return example ? 'EXAMPLE DATA' : text;
}

function waitingPanel(page) {
  const { waiting } = page.ranks;
  return `<section class="panel">${heading('Logins on hold', tag(page, `${waiting.length} WAITING`))}
      <div class="rank-people">${waiting.map(login => waitingLogin(login, page.disabled)).join('')}</div></section>`;
}

function waitingLogin(login, disabled) {
  const facts = [login.why, login.device, login.country || 'Unknown country', when(login.created)].map(esc);
  const buttons = [
    answerButton(login, { answer: 'approve', tone: 'primary', text: 'Let in', disabled }),
    answerButton(login, { answer: 'refuse', tone: 'danger', text: 'Refuse', disabled }),
  ].join('');
  return '<div class="rank-person"><div class="rank-person-row">'
    + `<span><strong>${esc(login.name)}</strong><small>${facts.join(' · ')}</small></span>
        ${login.locked ? '<span class="badge">Owner decides</span>' : buttons}</div></div>`;
}

function answerButton(login, { answer, tone, text, disabled }) {
  const label = answer === 'approve' ? `Let ${esc(login.name)} in` : `Refuse ${esc(login.name)}`;
  const data = `data-login="${answer}" data-check="${esc(login.id)}"`;
  return `<button class="mc-button small ${tone}" ${data} aria-label="${label}" ${disabled}>${text}</button>`;
}

function peoplePanel(page) {
  const { people } = page.ranks;
  return `<section class="panel">${heading('People', tag(page, `${people.length} PEOPLE`))}
      ${noteText(page.notice)}
      <div class="rank-people">${people.map(person => personRow(person, page)).join('')}</div></section>`;
}

function rankTable(page) {
  const { roles, permissions } = page.ranks;
  const names = roles.map(role => `<th>${esc(role.name)}</th>`).join('');
  const rows = permissions.map(permission => {
    const cells = roles.map(role => `<td>${permissionToggle(role, permission, page)}</td>`).join('');
    return `<tr><td>${esc(permission.label)}</td>${cells}</tr>`;
  });
  return [
    '<div class="friends-table-wrap"><table class="friends-table rank-table">',
    `<thead><tr><th>Permission</th>${names}</tr></thead>`,
    `<tbody>${rows.join('')}</tbody>`,
    '</table></div>',
  ].join('');
}

function permissionToggle(role, permission, page) {
  const isOn = role.permissions.includes(permission.id);
  const isFixed = role.locked || !mayGive([permission.id], page);
  return [
    `<button type="button" class="mc-button small toggle ${isOn ? 'on' : ''}"`,
    `data-role="${esc(role.id)}" data-perm="${esc(permission.id)}"`,
    `aria-pressed="${isOn}" aria-label="${esc(role.name)}: ${esc(permission.label)}"`,
    `${page.disabled || (isFixed ? 'disabled' : '')}>${isOn ? 'ON' : 'OFF'}</button>`,
  ].join(' ');
}

function ownRanks({ ranks, disabled }) {
  const own = ranks.roles.filter(role => !role.builtin && !role.locked);
  return `<div class="rank-custom">${own.map(role => renameForm(role, disabled)).join('')}
      ${createForm(disabled)}</div>`;
}

function renameForm(role, disabled) {
  const id = esc(role.id);
  const name = esc(role.name);
  return [
    `<form class="add-player" data-rename="${id}" autocomplete="off">`,
    `<label for="rename-${id}">Rename ${name}</label>`,
    `<span><input id="rename-${id}" maxlength="30" value="${name}" required ${disabled}>`,
    `<button class="mc-button" ${disabled}>Rename</button>`,
    `<button type="button" class="mc-button danger" data-delete-role="${id}" ${disabled}>Delete</button></span>`,
    '</form>',
  ].join('');
}

function createForm(disabled) {
  return [
    '<form class="add-player" id="rank-create" autocomplete="off">',
    '<label for="rank-new">Create a rank</label>',
    `<span><input id="rank-new" maxlength="30" placeholder="New rank" required ${disabled}>`,
    `<button class="mc-button" ${disabled}>Create</button></span>`,
    '</form>',
  ].join('');
}
