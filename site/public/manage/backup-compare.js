// What differs between a backup and the server running now.
import { ruleLabel } from '../gamerules.js';
import { esc } from './format.js';
import { message } from './messages.js';
import { note } from './parts.js';
import { errorOf } from './reading.js';

export function createBackupCompare({ connection, screen }) {
  let open = null;   // the backup being compared: { id, data, error }

  async function toggle(id) {
    if (isOpen(id)) {
      open = null;
      return screen.draw();
    }

    open = { id, data: null, error: null };
    screen.draw();
    const result = await connection.call(`/backups/diff?id=${encodeURIComponent(id)}`);
    if (!isOpen(id)) return;

    if (result?.ok) open.data = result;
    else open.error = errorOf(result);
    if (screen.isShowing('backups')) screen.draw();
  }

  function isOpen(id) {
    return open?.id === id;
  }

  function view() {
    if (open.error) return `<div class="backup-glance">${note(message(open.error), 'warn')}</div>`;
    if (!open.data) return '<div class="backup-glance"><p class="text-muted">Comparing…</p></div>';
    return differences(open.data);
  }

  return { toggle, isOpen, view };
}

function differences(data) {
  return `<div class="backup-glance" role="region" aria-label="Backup compared with now"><ul>
      ${pair('Minecraft', data.version)}${pair('Loader', data.loader)}${pair('World', data.world)}${pair('In-game days', data.days)}
      ${list('Mods added since', data.modsAdded)}${list('Mods removed since', data.modsRemoved)}${list('Mods turned off since', data.modsDisabled)}
      ${list('Settings changed', data.settings, change)}${changedRules(data.rules)}
      ${list('New players since', data.newPlayers)}</ul>
      ${isSame(data) ? '<p class="text-muted">Same versions, mods, settings and rules.</p>' : ''}</div>`;
}

function pair(label, { then, now }) {
  if (then === now) return `<li><span>${label}</span><strong>${value(now)}</strong><small>same</small></li>`;
  return `<li class="diff"><span>${label}</span><strong>${value(then)} → ${value(now)}</strong>`
    + '<small>backup → now</small></li>';
}

function list(label, items, describe = esc) {
  if (!items?.length) return '';
  const text = items.map(item => describe(item)).join(', ');
  return `<li class="diff wide"><span>${label}</span><strong>${text}</strong></li>`;
}

function changedRules(rules) {
  if (rules !== null) return list('Game rules changed', rules, change);
  return '<li class="wide"><span>Game rules</span><strong>?</strong><small>not readable in one of the two</small></li>';
}

function change({ key, name, then, now }) {
  return `${esc(key ?? ruleLabel(name))}: ${value(then)} → ${value(now)}`;
}

function value(reading) {
  return reading == null ? '?' : esc(String(reading));
}

function isSame({ version, loader, modsAdded, modsRemoved, modsDisabled, settings, rules }) {
  const hasChanges = [modsAdded, modsRemoved, modsDisabled, settings].some(items => items.length) || rules?.length;
  return !hasChanges && version.then === version.now && loader.then === loader.now;
}
