// The Activity page: the last 100 things done to the server and the site.
import { esc, heading, when } from '../friends/page-parts.js';

const SOURCES = { web: 'Website', discord: 'Discord', host: 'The host' };
const COLUMNS = '<th>When</th><th>Who</th><th>From</th><th>What</th>';
const EMPTY = '<tr><td colspan="4" class="text-muted">Nothing yet.</td></tr>';

export function activityView({ entries }, { example }) {
  const rows = entries.length ? entries.map(activityRow).join('') : EMPTY;
  return `<section class="panel">${heading('Activity', example ? 'EXAMPLE DATA' : 'LAST 100')}
      <div class="friends-table-wrap"><table class="friends-table">`
    + `<thead><tr>${COLUMNS}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

function activityRow(entry) {
  const detail = entry.detail ? ` <span class="text-muted">${esc(entry.detail)}</span>` : '';
  const cells = [
    esc(when(entry.at)),
    esc(entry.who),
    esc(SOURCES[entry.via] || entry.via),
    `<strong>${esc(entry.event)}</strong>${detail}`,
  ];
  return `<tr>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`;
}
