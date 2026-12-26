// Draws the whole page for the address in the browser and connects its buttons.
import { site } from '../identity.js';
import { MANAGED } from '../manage.js';
import { currentState, friends, manage, readings, worldName } from './state.js';
import { ACCOUNT_PAGES, currentRoute, isFriendsPage, sectionOf } from './routes.js';
import { sidebar } from './sidebar.js';
import { readingStatus, toolbar } from './top-bar.js';
import { aboutDialog, listenToAbout } from './about.js';
import { worldsPage } from './worlds-page.js';
import { gatePage, legalPage, notFoundPage } from './plain-pages.js';
import { mapPage } from './map-page.js';
import { serverPage } from './server-page.js';
import { launchbar } from './launchbar.js';
import { drawChunkMap, fillChunkMap } from './chunk-map.js';
import { syncWorld } from './living-world.js';
import { listenToRefresh, loadOverviewReadings } from './readings.js';

const ENTRANCES = { page: 'page-enter', state: 'state-enter', none: '' };

export const root = document.querySelector('#app');

// entrance: 'page' for another page, 'state' for another example, 'none' for new readings on the same page.
export function drawPage(entrance = 'none') {
  const route = currentRoute();
  const isEntering = route.page === 'server' && root.dataset.page !== 'server';
  root.dataset.gate = route.gate ?? '';
  root.dataset.page = route.page;
  document.title = `${friends ? '' : 'DEV · '}${titleOf(route)} · ${site.name}`;
  root.innerHTML = pageHTML(route, { entrance, isEntering });

  listenToPage();
  mountContent(route);
  mountAccount(route);
  if (friends && route.section === 'overview') loadOverviewReadings();
  syncWorld(route);
  if (entrance === 'none') drawChunkMap();
  else fillChunkMap();
}

export function focusHeading() {
  const heading = document.querySelector('h1');
  heading?.setAttribute('tabindex', '-1');
  heading?.focus();
  window.scrollTo(0, 0);
}

function titleOf(route) {
  if (route.page === 'server') return `${sectionOf(route.section).name} · ${worldName()}`;
  if (route.page === 'gate') return sectionOf(route.section).name;
  if (route.page === 'legal') return 'Legal and contact';
  if (route.page === 'not-found') return 'Page not found';
  return ACCOUNT_PAGES[route.page] || 'Your servers';
}

function pageHTML(route, { entrance, isEntering }) {
  const state = currentState();
  const isServerPage = route.page === 'server';
  return [
    sidebar(route, isEntering),
    `<div class="workspace ${isServerPage ? '' : 'picker-workspace'}">${toolbar(route)}${readingStatus()}`,
    `<main id="main" class="${ENTRANCES[entrance]}" tabindex="-1">${pageContent(route, state)}</main>`,
    isServerPage && route.section !== 'map' ? launchbar(state) : '',
    `</div>${aboutDialog()}`,
  ].join('');
}

function pageContent(route, state) {
  if (route.page === 'servers') return worldsPage();
  if (route.page === 'legal') return legalPage();
  if (ACCOUNT_PAGES[route.page]) return '<div id="account-page"></div>';
  if (route.page === 'gate') return gatePage(route);
  if (route.page === 'not-found') return notFoundPage();
  if (route.section === 'map') return mapPage(route);
  return serverPage(route, state);
}

function listenToPage() {
  listenToRefresh();
  listenToExampleSelects();
  listenToLogout();
  document.querySelector('#gate-login')?.addEventListener('click', rememberPageForLogin);
  listenToAbout();
  document.querySelector('.metric-link.players')?.addEventListener('click', () => manage.playersTab('online'));
  document.querySelector('#climb')?.addEventListener('click', climbToTop);
}

function listenToExampleSelects() {
  onChoice('scenario', id => { readings.scenario = id; });
  onChoice('example-rank', rank => {
    friends.setExampleRank(rank);
    manage.leave();
  });
}

function onChoice(selectId, choose) {
  document.getElementById(selectId)?.addEventListener('change', event => {
    choose(event.target.value);
    drawPage('state');
    document.getElementById(selectId).focus();
  });
}

export function listenToLogout() {
  document.querySelector('#logout')?.addEventListener('click', () => friends.logout());
}

function rememberPageForLogin() {
  try {
    sessionStorage.setItem('after-login', location.hash);
  } catch {
    // Without storage the login ends on the first page.
  }
}

function climbToTop() {
  const wantsLessMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: wantsLessMotion ? 'auto' : 'smooth' });
}

// Data pages fill themselves; whichever was open before stops its own work first.
function mountContent(route) {
  manage.loadWorlds();
  const worlds = document.querySelector('#worlds-mount');
  if (isFriendsPage(route)) {
    manage.leave();
    friends.mount(route.section, document.querySelector('#friends-page'));
  } else if (route.page === 'server' && MANAGED.includes(route.section)) {
    manage.mount(route.section, document.querySelector('#manage'));
  } else if (route.page === 'servers' && worlds) {
    manage.mount('worlds', worlds);
  } else {
    manage.leave();
  }
  if (friends && !isFriendsPage(route)) friends.leave();
}

function mountAccount(route) {
  if (ACCOUNT_PAGES[route.page]) friends.account.mount(route.page, document.querySelector('#account-page'));
  else friends?.account.leave();
}
