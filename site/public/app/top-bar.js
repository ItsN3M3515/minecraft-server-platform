// The bar above every page, and the line below it that says how fresh the server reading is.
import { scenarios, scenarioFor } from '../model.js';
import { EXAMPLE_RANKS } from '../friends.js';
import { site } from '../identity.js';
import { aboutButton, esc, icon, localDateTime, localTime, routeLink } from './html.js';
import { controls, currentState, exampleMode, friends, readings, worldTitle } from './state.js';

const FRIENDS_EXAMPLES = ['running', 'starting', 'stopped', 'unavailable'];

export function toolbar(route) {
  if (route.section === 'map') return mapToolbar();
  const isServerPage = route.page === 'server';
  return [
    '<header class="toolbar">',
    isServerPage ? breadcrumb('#/servers', 'Servers', worldTitle()) : '<span></span>',
    '<div id="world-tools"></div>',
    `<div class="preview-controls"><span class="preview-badge">${accessName()}</span>${exampleSelects()}`,
    isServerPage ? '' : linksWithoutSidebar(),
    '</div></header>',
  ].join('');
}

function mapToolbar() {
  return [
    `<header class="toolbar">${breadcrumb(routeLink('overview'), worldTitle(), 'World map')}`,
    `<div class="preview-controls"><span class="preview-badge">${worldTitle()}</span></div></header>`,
  ].join('');
}

function breadcrumb(parentAddress, parent, here) {
  return `<div class="breadcrumb"><a href="${parentAddress}">${parent}</a>${icon('chevron')}<span>${here}</span></div>`;
}

function accessName() {
  if (friends) return friendsBadge();
  if (exampleMode) return 'Example data';
  return controls.connected() ? 'Owner' : 'Status only';
}

export function friendsBadge() {
  if (exampleMode) return 'Example data';
  const me = friends.me();
  return me ? esc(me.rank || 'No rank') : 'Visitor';
}

function linksWithoutSidebar() {
  return `${friends ? accountLink() : ''}${aboutButton()}`;
}

function accountLink() {
  const [address, text] = friends.me() ? ['#/account', 'Account'] : ['#/login', 'Log in'];
  return `<a class="mc-button small" href="${address}">${text}</a>`;
}

function exampleSelects() {
  if (!exampleMode) return '';
  const states = friends ? FRIENDS_EXAMPLES : Object.keys(scenarios);
  const stateOptions = states.map(id => option(id, scenarioFor(id).label || 'Status unknown', readings.scenario));
  return `${friends ? rankSelect() : ''}${select('scenario', 'Preview state', stateOptions)}`;
}

function rankSelect() {
  const chosen = friends.exampleRank();
  const options = Object.entries(EXAMPLE_RANKS).map(([id, rank]) => option(id, rank.label, chosen));
  return select('example-rank', 'Preview rank', options);
}

function select(id, name, options) {
  return `<label class="visually-hidden" for="${id}">${name}</label>`
    + `<select id="${id}" aria-label="${name}">${options.join('')}</select>`;
}

function option(id, text, chosen) {
  return `<option value="${id}" ${id === chosen ? 'selected' : ''}>${text}</option>`;
}

export function readingStatus() {
  if (exampleMode) return '';
  const { title, details } = readingText(currentState());
  const button = `<button class="mc-button" id="refresh-status" ${readings.isAsking ? 'disabled' : ''}>`
    + `${readings.isAsking ? 'Reading…' : 'Refresh status'}</button>`;
  return `<div class="reading-status" role="status"><span><b>${title}</b> · ${details}</span>${button}</div>`;
}

function readingText(state) {
  const { snapshot } = readings;
  if (!snapshot) return { title: 'Connecting', details: 'Reading server status…' };
  if (state.id === 'unavailable') return { title: state.short, details: whyUnavailable(state) };
  if (friends) return friendsReading(state);

  const gaps = snapshot.errors?.length ? ' · Some readings unavailable' : '';
  return { title: state.short, details: `The host · Updated ${localTime(snapshot.observedAt)}${gaps}` };
}

function whyUnavailable(state) {
  const { snapshot } = readings;
  const last = snapshot.lastSuccessAt || snapshot.observedAt;
  const lastRead = last ? ` Last successful read ${localTime(last)}.` : '';
  return `${state.stale ? 'Readings expired.' : failedReason(snapshot)}${lastRead}`;
}

function failedReason(snapshot) {
  if (friends) return `No recent report from ${esc(site.host)}.`;
  if (snapshot.errors?.includes('SOURCE_NOT_ENABLED')) return 'Live source is not enabled on this preview.';
  return 'Could not read the host.';
}

function friendsReading(state) {
  const heard = friends.heard();
  const isAsleep = friends.asleep() && state.id === 'stopped';
  const lastHeard = heard ? ` · Last heard ${localDateTime(heard)}` : '';
  const simulation = friends.simulation() ? ' · Simulation' : '';
  return { title: isAsleep ? 'Asleep' : state.short, details: `${esc(site.host)}${lastHeard}${simulation}` };
}
