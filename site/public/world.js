// The living world behind the panel. Decorative only: no server data, controls or network.
// Every texture and character is drawn here from code; nothing is copied from any game.
// These files paint their pictures while they load, in this order.
import './world/land/picture.js';
import './world/characters/kinds.js';
import './world/characters/items.js';
import './world/characters/emotes.js';
import './world/characters/creeper.js';
import './world/characters/spider.js';
import './world/characters/person-drawing.js';
import './world/nether/creature-pictures.js';

import { addCast } from './world/cast.js';
import { stopFlash } from './world/effects/flash.js';
import { bolts } from './world/effects/lightning.js';
import { paintAllLand, zoomLand } from './world/land/picture.js';
import { bindNether, moveNether } from './world/nether/nether.js';
import { drawScene } from './world/scene/drawing.js';
import { paintHalos } from './world/scene/light.js';
import { moveScene } from './world/scene/movement.js';
import { bindPan } from './world/scene/pan-control.js';
import { findLayers, followMouse, stopParallax } from './world/scene/parallax.js';
import { installFixtures } from './world/scene/fixtures.js';
import { tiltCard } from './world/scene/tilt.js';
import { findSky, updateSky } from './world/sky/sky.js';
import { view } from './world/view.js';

export { addSkinnedPlayer, setOnline, setPeople } from './world/people/people.js';
export { setPets } from './world/people/pets.js';

const LONGEST_FRAME_SECONDS = .05;
const STILL_REDRAW_MS = 15000;
const LOCAL_HOSTS = ['127.0.0.1', 'localhost'];

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let lastFrameTime = 0;
let nextFrame;
let stillTimer;

// Block placing was removed, so forget anything older visits saved.
try {
  localStorage.removeItem('panel:world-edits');
} catch {
  // Without storage there is nothing to forget.
}

// False when this page has no scene.
export function start() {
  view.stage = document.querySelector('#stage');
  const hasSky = findSky();
  if (!view.stage || !hasSky) return false;

  view.pen = view.stage.getContext('2d');
  paintHalos();
  findLayers();
  paintAllLand();
  addCast();
  view.still = reducedMotion.matches;
  sync();
  listenToPage();
  if (LOCAL_HOSTS.includes(location.hostname)) installFixtures();
  resumeScene();
  return true;
}

function listenToPage() {
  document.addEventListener('pointermove', event => {
    tiltCard(event);
    followMouse(event);
  }, { passive: true });
  addEventListener('resize', sync);
  document.addEventListener('visibilitychange', resumeScene);
  reducedMotion.addEventListener('change', resumeScene);
}

// Fits the scene to the page. Called after the page was built again or changed its size.
export function sync() {
  const tools = document.querySelector('#world-tools');
  if (tools) tools.innerHTML = '<div class="clock" id="world-clock"><i></i><span>--:--</span></div>';
  const { page, section } = document.documentElement.dataset;
  zoomLand(page === 'server' && section !== 'overview' ? 1 : 2);
  resizeStage();
  updateSky(true);
  bindNether();
  bindPan();
  if (view.still) drawScene();
}

function resizeStage() {
  const box = view.stage.getBoundingClientRect();
  view.density = Math.min(devicePixelRatio || 1, 2);
  view.width = box.width;
  view.height = box.height;
  view.stage.width = Math.round(view.width * view.density);
  view.stage.height = Math.round(view.height * view.density);
  if (view.still) drawScene();
}

// Starts, stops or continues the scene when the tab is hidden or shown, or the wish for less motion changes.
function resumeScene() {
  cancelAnimationFrame(nextFrame);
  clearInterval(stillTimer);
  view.still = reducedMotion.matches;
  if (document.hidden) return;

  lastFrameTime = performance.now();
  updateSky(true);
  if (view.still) showStillScene();
  else nextFrame = requestAnimationFrame(showFrame);
}

function showStillScene() {
  stopParallax();
  stopFlash();
  bolts.length = 0;
  drawScene();
  stillTimer = setInterval(() => {
    updateSky();
    drawScene();
  }, STILL_REDRAW_MS);
}

function showFrame(time) {
  if (document.hidden || view.still) return;
  const seconds = Math.min(LONGEST_FRAME_SECONDS, (time - lastFrameTime) / 1000);
  lastFrameTime = time;
  moveScene(seconds);
  drawScene();
  moveNether(seconds);
  nextFrame = requestAnimationFrame(showFrame);
}
