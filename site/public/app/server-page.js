// The frame of every page about the server: its title on the landscape, the content on the ground, the Nether below.
import { site } from '../identity.js';
import { badge, esc, icon, LEGAL, routeLink } from './html.js';
import { controls, exampleMode, friends, gameVersion, manage, worldTitle } from './state.js';
import { isFriendsPage, sectionOf } from './routes.js';
import { joinAddress } from './join-address.js';
import { overview } from './overview.js';
import { splashText } from './splash.js';
import { friendsBadge } from './top-bar.js';

export function serverPage(route, state) {
  const isOverview = route.section === 'overview';
  return [
    `<div class="hero-wrap${isOverview ? ' overview-world-wrap' : ''}">`,
    isOverview ? overviewHero(state) : sectionHero(state, sectionOf(route.section).name),
    '</div>',
    `<div class="ground"><div class="ground-inner page-content">${sectionContent(route, state)}</div>`,
    `${bedrock()}${nether()}</div>`,
  ].join('');
}

function sectionContent(route, state) {
  if (route.section === 'overview') return overview(state);
  return isFriendsPage(route) ? friends.view(route.section) : manage.view(route.section);
}

function overviewHero(state) {
  const title = [
    eyebrow('Overview'),
    `<h1 class="mc-title">${worldTitle()}</h1>${splashText()}`,
    `<p class="hero-sub">${state.description}</p>${joinAddress('hero-join')}`,
  ].join('');
  const mapLink = site.map
    ? `<a class="sign-map" href="${routeLink('map')}">World map ${icon('arrow')}</a>` : '';
  return hero('hero-overview', title, sign(state, mapLink));
}

function sectionHero(state, name) {
  return hero('hero-small', `${eyebrow(name)}<h1 class="mc-title">${name}</h1>`, sign(state, ''));
}

function hero(cls, title, signboard) {
  return `<section class="hero ${cls}"><div class="hero-text">${title}</div>${signboard}</section>`;
}

function eyebrow(name) {
  return `<p class="eyebrow">${worldTitle().toUpperCase()} / ${name.toUpperCase()}</p>`;
}

function sign(state, mapLink) {
  return [
    `<div class="sign"><div class="sign-board">${badge(state)}`,
    `<strong>${esc(site.loader)} ${gameVersion()}</strong><span>${esc(site.host)}</span>${mapLink}</div></div>`,
  ].join('');
}

function bedrock() {
  return [
    `<div class="bedrock"><span>${esc(site.name)} / Minecraft</span><span>${panelName()}</span>`,
    `<p class="legal">${LEGAL}</p></div>`,
  ].join('');
}

function panelName() {
  if (friends) return friendsBadge();
  if (exampleMode) return 'Example data';
  return controls.connected() ? 'Dev · Owner panel' : 'Dev · Status only';
}

// Below bedrock. Decoration only: nothing here reports anything about the real server.
function nether() {
  return [
    '<section class="nether-zone" aria-label="Below bedrock, a decorative view of the whole Nether">',
    '<canvas id="nether-stage" aria-hidden="true"></canvas><div class="nether-roof" aria-hidden="true"></div>',
    `<div class="nether-text"><h2 class="mc-title nether-title">The Nether</h2>${splashText('Mind the lava!')}`,
    `<button class="mc-button" id="climb">${icon('arrow', 'up')} Climb back up</button></div></section>`,
  ].join('');
}
