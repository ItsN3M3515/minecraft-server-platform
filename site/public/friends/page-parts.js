// Small pieces of HTML and text that the public site's own pages share.
import { sprite } from '../pixel.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Every text from outside goes through here before it becomes HTML. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ENTITIES[character]);
}

export function icon(name, cls = '') {
  return sprite(name, cls);
}

/** A date and time on the visitor's clock, such as "20 Dec, 12:00". */
export function when(time, { withYear = false } = {}) {
  const format = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear && { year: 'numeric' }),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return format.format(new Date(time));
}

export function heading(title, tag) {
  return `<div class="panel-heading"><h2>${title}</h2><span class="text-muted">${tag}</span></div>`;
}

/** `notice` is a tone ("ok", "info" or "warn") and a text, or nothing. */
export function noteText(notice) {
  if (!notice) return '';
  const [tone, text] = notice;
  const picture = icon(tone === 'warn' ? 'info' : 'check');
  return `<p class="manage-note note-${tone}" role="status">${picture}<span>${esc(text)}</span></p>`;
}

export function loadingView(text) {
  return `<section class="panel empty-state"><p class="eyebrow">HOST</p><h2>${text}</h2></section>`;
}

const FAILURES = {
  NOT_ALLOWED: "Your rank can't see this page.",
  LOGIN_REQUIRED: 'Log in first.',
  NOT_FOUND: 'Not found.',
};

export function failureView(code) {
  const text = FAILURES[code] || 'Could not reach the site.';
  return [
    `<section class="panel empty-state">${icon('info', 'big-px')}`,
    '<h2>Could not read this page</h2>',
    `<p>${esc(text)}</p>`,
    `<button class="mc-button" data-do="retry">${icon('refresh')} Try again</button>`,
    '</section>',
  ].join('');
}
