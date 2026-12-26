// Shows new readings on the open page. Pages with their own inputs are not redrawn: only the parts that changed.
import { MANAGED } from '../manage.js';
import { currentState, friends, manage } from './state.js';
import { ACCOUNT_PAGES, currentRoute, isFriendsPage } from './routes.js';
import { drawPage, listenToLogout, root } from './draw.js';
import { badge } from './html.js';
import { friendsBottom } from './sidebar.js';
import { launchbar } from './launchbar.js';
import { mapCaption } from './map-page.js';
import { isAboutOpen, openAbout } from './about.js';
import { loadPeopleOnce, syncWorld } from './living-world.js';
import { showReadingStatus } from './readings.js';

export function updateLivePage() {
  loadPeopleOnce();
  const route = currentRoute();
  const isGateChanged = (route.gate ?? '') !== (root.dataset.gate || '');
  if (isGateChanged) return drawPage();

  if (isFriendsPage(route)) return updateFriendsPage(route);
  if (route.section === 'map') return updateMapPage(route);
  if (route.page === 'legal' || ACCOUNT_PAGES[route.page]) return updateTextPage(route);
  if (route.page === 'server' && MANAGED.includes(route.section)) return updateDataPage(route);
  redrawPage();
}

function updateFriendsPage(route) {
  showReadingStatus();
  updateServerState();
  replacePart('.sidebar-bottom', friendsBottom);
  document.querySelector('#about')?.addEventListener('click', openAbout);
  listenToLogout();
  syncWorld(route);
}

function updateMapPage(route) {
  // The site's first answer names the map's address; a page opened before it draws the map now.
  if (friends?.mapOrigin() && !document.querySelector('.world-map-frame')) return drawPage();
  showReadingStatus();
  replacePart('.map-caption', () => mapCaption(route));
  syncWorld(route);
}

function updateTextPage(route) {
  if (ACCOUNT_PAGES[route.page]) friends.account.sync();
  showReadingStatus();
  syncWorld(route);
}

// Data pages keep their own state and inputs; only the status bar and controls refresh.
function updateDataPage(route) {
  const focusedId = document.activeElement?.id;
  showReadingStatus();
  updateServerState();
  manage.statusChanged();
  syncWorld(route);
  const focused = focusedId && document.getElementById(focusedId);
  if (focused && !focused.matches(':focus')) focused.focus({ preventScroll: true });
}

function updateServerState() {
  replacePart('.launchbar', () => launchbar(currentState()));
  replacePart('.sign-board .badge', () => badge(currentState()));
}

function replacePart(selector, html) {
  const part = document.querySelector(selector);
  if (part) part.outerHTML = html();
}

function redrawPage() {
  const focusedId = document.activeElement?.id;
  const wasAboutOpen = isAboutOpen();
  drawPage();
  if (wasAboutOpen) openAbout();
  if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
}
