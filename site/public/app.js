// Starts the panel: connects its parts, draws the first page and then keeps it up to date.
import { parseRoute } from './model.js';
import { onChange as onPeople } from './skins.js';
import { connectPage, controls, exampleMode } from './app/state.js';
import { drawPage, focusHeading, root } from './app/draw.js';
import { updateLivePage } from './app/live-update.js';
import { activeWorldRow } from './app/worlds-page.js';
import { copyAddress } from './app/join-address.js';
import { pressPowerButton } from './app/launchbar.js';
import { playersIcon } from './app/sidebar.js';
import { watchMotion } from './app/chunk-map.js';
import { finishOpening } from './app/opening.js';
import { keepPeopleFresh, startWorld, syncWorld } from './app/living-world.js';
import { keepStatusFresh, refreshStatus, refreshStatusWhenFree } from './app/readings.js';

connectPage({
  update: updateLivePage,
  draw: drawPage,
  refreshAfterCommand: refreshStatusWhenFree,
  worldRow: activeWorldRow,
});

watchMotion();
listenToVisitor();
drawPage('page');
// Font swapping and wrapped toolbar text can change the shoreline's layout too.
new ResizeObserver(syncWorldLayout).observe(root);

// Interaction must never depend on an animation or asset settling (see app/opening.js).
root.removeAttribute('inert');
root.setAttribute('aria-busy', 'false');
finishOpening();

// The living world is decoration: if it cannot load, the panel still works.
import('./world.js').then(startWorld).catch(() => {});
keepPeopleFresh();
onPeople(showNewSkins);

if (!exampleMode) {
  refreshStatus();
  controls.initialize();
  keepStatusFresh();
}

function listenToVisitor() {
  root.addEventListener('click', pressPowerButton);
  root.addEventListener('click', copyAddress);
  document.querySelector('.skip-link').addEventListener('click', skipToContent);
  window.addEventListener('hashchange', () => {
    drawPage('page');
    focusHeading();
  });
  window.addEventListener('resize', syncWorldLayout);
}

// A skip link moves keyboard focus without changing the hash-router page.
function skipToContent(event) {
  event.preventDefault();
  document.querySelector('#main')?.focus();
}

function syncWorldLayout() {
  syncWorld(parseRoute(location.hash));
}

function showNewSkins() {
  const icon = document.querySelector('.nav-item .player-slot');
  if (icon) icon.innerHTML = playersIcon();
  const { page, section } = parseRoute(location.hash);
  if (page === 'server' && section === 'overview') updateLivePage();
}
