// Small pieces of HTML and text that many parts of the page use.
import { sprite } from '../pixel.js';

// Keep non-affiliation visible; operator identity and contact belong on Legal.
export const LEGAL = 'NOT AN OFFICIAL MINECRAFT WEBSITE. '
  + '<span>Independent fan project; not affiliated with or endorsed by Mojang or Microsoft.</span>'
  + ' · <a href="#/legal">Legal and contact</a>';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Every text from outside goes through here before it becomes HTML. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ENTITIES[character]);
}

export function icon(name, cls = '') {
  return sprite(name, cls);
}

export function slot(content, cls = '') {
  return `<span class="slot ${cls}">${content}</span>`;
}

export function cube(cls = '') {
  return `<span class="cube3d ${cls}" aria-hidden="true">${'<i></i>'.repeat(6)}</span>`;
}

export function badge(state) {
  return `<span class="badge ${state.tone}"><span class="dot"></span>${state.short}</span>`;
}

export function aboutButton() {
  return `<button class="icon-button" id="about" aria-label="About">${icon('info')}</button>`;
}

export function hint(state) {
  return state.hint ? `<p class="world-hint">${icon('info')}<span>${state.hint}</span></p>` : '';
}

export function routeLink(section) {
  return `#/servers/survival/${section}`;
}

export function count(value) {
  return value == null ? '?' : Number(value).toLocaleString('en-US');
}

export function localTime(value) {
  return formatTime(value, { timeStyle: 'medium' });
}

export function localDateTime(value) {
  return formatTime(value, { dateStyle: 'medium', timeStyle: 'medium' });
}

// On the visitor's own clock.
function formatTime(value, styles) {
  if (!value) return null;
  return new Intl.DateTimeFormat('en-GB', { hour12: false, ...styles }).format(new Date(value));
}
