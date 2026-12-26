// The small square map on Overview that fills with chunks. An example drawing, not the real terrain.
import { currentState, exampleMode, readings } from './state.js';

const SIZE = 41;
const CELL = 6;
const FILL_MS = 2200;
const NEXT_CHUNKS = 12; // the glowing ones

const BACKGROUND = '#1b1b1f';
const UNKNOWN_COLORS = ['#2b2b2b', '#3a3a3a'];
const WAITING_COLORS = ['#2e2e34', '#26262b'];

const order = spiral();
const stillPreference = matchMedia('(prefers-reduced-motion: reduce)');
let latestDrawing = 0;

// The map is a square spiral, the order the pre-generator actually walks chunks.
function spiral() {
  const middle = (SIZE - 1) / 2;
  const cells = [];
  let [x, y] = [middle, middle];
  let [stepX, stepY] = [1, 0];
  let side = 1;
  let walked = 0;
  let turns = 0;

  while (cells.length < SIZE * SIZE) {
    cells.push([x, y]);
    x += stepX;
    y += stepY;
    walked++;
    if (walked < side) continue;

    walked = 0;
    [stepX, stepY] = [-stepY, stepX];
    turns++;
    if (turns % 2 === 0) side++;
  }
  return cells;
}

/** Stops drawing while the page is hidden or its visitor wants less motion. */
export function watchMotion() {
  document.addEventListener('visibilitychange', syncMotion);
  stillPreference.addEventListener('change', syncMotion);
  syncMotion();
}

function syncMotion() {
  document.documentElement.classList.toggle('paused', document.hidden);
  if (!document.hidden) return drawChunkMap();
  latestDrawing++;
  document.querySelector('#world-events').replaceChildren();
}

export function drawChunkMap() {
  startDrawing(0);
}

export function fillChunkMap() {
  startDrawing(isStill() ? 0 : FILL_MS);
}

function isStill() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function startDrawing(fillTime) {
  const canvas = document.querySelector('#chunk-map');
  if (!canvas || document.hidden) return;

  const context = canvas.getContext('2d');
  const { progress } = currentState();
  const target = progress === null ? 0 : Math.round(order.length * progress / 100);
  const still = isStill();
  const drawing = ++latestDrawing;
  const started = performance.now();
  requestAnimationFrame(drawFrame);

  function drawFrame(now) {
    if (document.hidden || drawing !== latestDrawing || !canvas.isConnected) return;

    const filled = fillTime ? Math.min(1, (now - started) / fillTime) : 1;
    const done = Math.round(target * filled);
    drawChunks(context, done, progress === null ? UNKNOWN_COLORS : WAITING_COLORS);
    if (readings.scenario === 'generating') drawNextChunks(context, done, chunk => still ? 1 : glowAt(now, chunk));

    const isMoving = isGenerating() || filled < 1;
    if (!still && isMoving) requestAnimationFrame(drawFrame);
  }
}

function isGenerating() {
  return (exampleMode ? readings.scenario : currentState().id) === 'generating';
}

function drawChunks(context, done, waitingColors) {
  context.fillStyle = BACKGROUND;
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  order.forEach(([x, y], index) => {
    drawChunk(context, [x, y], index < done ? biome(x, y) : waitingColors[(x + y) % 2]);
  });
}

function drawNextChunks(context, done, glowOf) {
  order.slice(done, done + NEXT_CHUNKS).forEach((chunk, i) => {
    const glow = glowOf(i);
    drawChunk(context, chunk, `rgb(255,${Math.round(190 + 65 * glow)},${Math.round(60 + 60 * glow)})`);
  });
}

function glowAt(now, chunk) {
  return .5 + .5 * Math.sin(now / 190 + chunk * .75);
}

function drawChunk(context, [x, y], color) {
  context.fillStyle = color;
  context.fillRect(x * CELL, y * CELL, CELL, CELL);
}

function biome(x, y) {
  const large = Math.sin(x * .52 + 1.7) + Math.cos(y * .44 - .6) + Math.sin((x - y) * .23);
  const small = Math.sin(x * 1.13 + y * .71) * .45;
  const height = large + small;

  if (height < -1.45) return '#3f76e4'; // water
  if (height < -1.2) return '#dbcf8e';  // sand
  if (height > 1.5) return '#e6edf2';   // snow
  if (height > .7) return '#2f7a25';    // forest
  return (x * 7 + y * 13) % 5 === 0 ? '#5f9f35' : '#6fb03f';
}
