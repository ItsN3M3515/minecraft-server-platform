// The rank and permission fields that Ranks and Create accounts share, and who may give what.
import { esc } from '../friends/page-parts.js';

/** The Worker decides and refuses; this only greys out what it would refuse. Nobody hands out a power they lack. */
export function mayGive(permissions, { ranks, has }) {
  return ranks.owner || permissions.every(id => id !== 'ranks.manage' && has(id));
}

export function findRole(ranks, id) {
  return ranks.roles.find(role => role.id === id);
}

export function rankOptions(chosenId, { ranks, has }) {
  const options = ranks.roles.map(role => {
    const isAllowed = mayGive(role.permissions, { ranks, has }) && !role.locked;
    const isChosen = role.id === chosenId ? 'selected' : '';
    return `<option value="${esc(role.id)}" ${isChosen} ${isAllowed ? '' : 'disabled'}>${esc(role.name)}</option>`;
  });
  return `<option value="">Visitor</option>${options.join('')}`;
}

/** One permission that can differ from the rank. `id` and `data` belong to the select. */
export function exceptionRow(permission, { id, data, role, overrides, disabled }) {
  const rankSays = `Rank says ${role?.permissions.includes(permission.id) ? 'yes' : 'no'}`;
  const chosen = overrides[permission.id] ?? '';
  const options = [['', rankSays], ['allow', 'Always'], ['deny', 'Never']]
    .map(([value, text]) => `<option value="${value}" ${value === chosen ? 'selected' : ''}>${text}</option>`);

  return [
    '<div class="set-row">',
    `<label for="${id}">${esc(permission.label)}</label>`,
    `<select id="${id}" ${data} ${disabled}>${options.join('')}</select>`,
    '</div>',
  ].join('');
}
