// The first page: the logo, the list of worlds and the address to join.
import { metric } from '../model.js';
import { site } from '../identity.js';
import { badge, cube, esc, LEGAL, routeLink } from './html.js';
import { friends, gameVersion, manage, worldTitle } from './state.js';
import { joinAddress } from './join-address.js';
import { splashText } from './splash.js';

const SIGNAL_BARS = [1, 2, 3, 4, 5];

// Worlds list, Add world form and buttons come from manage.js.
export function worldsPage() {
  return `<div class="logo"><h1 class="mc-title">${esc(site.name)}</h1>${splashText()}</div>
    <div id="worlds-mount" class="picker-worlds">${manage.worldsHTML()}</div>
    ${joinAddress()}
    <p class="legal">${LEGAL}</p>`;
}

// The world that runs now, as one row of that list.
export function activeWorldRow(state) {
  const label = `Open ${worldTitle()} server`;
  return [
    `<a class="server-row selected" id="survival-card" href="${routeLink('overview')}" aria-label="${label}">`,
    `<span class="row-icon">${cube('row-cube')}</span>`,
    `<span class="row-main"><strong>${worldTitle()}</strong><span class="motd">${state.description}</span>`,
    `<span class="row-meta">${versionAndLoad(state)}</span></span>`,
    '<span class="row-right">',
    `<span class="row-count">${metric(state.online)}<small>/${state.maxPlayers ?? '?'}</small></span>`,
    `${signal(state)}${badge(state)}</span></a>`,
  ].join('');
}

function versionAndLoad(state) {
  if (friends) return `${esc(site.host)} · ${esc(site.loader)} ${gameVersion()}`;
  return `${gameVersion()} · Memory ${metric(state.heap)} / ${state.heapMax ?? '?'} GiB · ${metric(state.tps)} TPS`;
}

function signal(state) {
  const level = { green: 5, amber: 3 }[state.tone] ?? 0;
  const bars = SIGNAL_BARS.map(bar => `<i class="${bar <= level ? 'on' : ''}"></i>`).join('');
  return `<span class="signal ${state.progress === null ? 'unknown' : ''}" aria-hidden="true">${bars}</span>`;
}
