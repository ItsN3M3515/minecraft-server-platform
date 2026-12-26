// Small pieces of HTML that every management page uses.
import { sprite } from '../pixel.js';
import { esc } from './format.js';
import { message } from './messages.js';

export function heading(title, tag) {
  return `<div class="panel-heading"><h2>${title}</h2><span class="text-muted">${tag}</span></div>`;
}

export function note(text, tone = 'info') {
  if (!text) return '';
  const picture = sprite(tone === 'warn' ? 'info' : 'check');
  return `<p class="manage-note note-${tone}" role="status">${picture}<span>${esc(text)}</span></p>`;
}

/** `notice` is what a page last said: its tone (ok, info or warn) and its text, or null. */
export function noticeNote(notice) {
  return note(notice?.text, notice?.tone);
}

export function loading(text) {
  return `<section class="panel empty-state"><p class="eyebrow">HOST</p><h2>${text}</h2></section>`;
}

/** `retry` names the action of the "Try again" button. Without an owner session trying again cannot help. */
export function failure(code, retry) {
  const isOwnerOnly = code === 'OWNER_ONLY';
  const title = isOwnerOnly ? 'Owner panel only' : 'Could not read this page';
  const button = isOwnerOnly ? '' : retryButton(retry);
  return `<section class="panel empty-state">${sprite('info', 'big-px')}<h2>${title}</h2>`
    + `<p>${esc(message(code))}</p>${button}</section>`;
}

export function retryButton(action) {
  return `<button class="mc-button" data-do="${action}">${sprite('refresh')} Try again</button>`;
}

export function fact(label, value) {
  return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
}

export function disabledUnless(isAllowed) {
  return isAllowed ? '' : 'disabled';
}
