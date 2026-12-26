// The moving details of the land: leaves or snow on the grass, cracks where the miner digs, and the Nether portal.
import { actors } from '../actors/actors.js';
import { WORLD_COLUMNS } from '../camera.js';
import { clock } from '../clock.js';
import { BLOCK_SIZE, columnCenter, rowTop } from '../grid.js';
import { BLOCKS } from '../land/blocks.js';
import { heights } from '../land/shape.js';
import { frontLayer } from '../land/terrain.js';
import { wrap } from '../numbers.js';
import { sky } from '../sky/sky.js';
import { landTop, screenX, view } from '../view.js';

const COLUMNS_BETWEEN_FLECKS = 3;
const MOST_CRACKS = 6;
const PORTAL_LEFT_COLUMN = 411;
const PORTAL_TOP_ROW = 12;
const PORTAL_COLUMNS = 4;
const PORTAL_ROWS = 6;

// Sparse seasonal flecks on exposed grass, anchored to the terrain.
export function drawSeasonFlecks() {
  const { pen, scale } = view;
  pen.fillStyle = sky.seasonColour;
  for (let i = 0; i < view.width / (scale * BLOCK_SIZE) + 1; i++) {
    const column = wrap(Math.floor(view.left / BLOCK_SIZE) + i, WORLD_COLUMNS);
    if (column % COLUMNS_BETWEEN_FLECKS || !isExposedGrass(column)) continue;
    const x = Math.round(screenX(columnCenter(column)));
    const y = landTop() + rowTop(heights[column]) * scale;
    pen.fillRect(x, y - 3 * scale, 3 * scale, 2 * scale);
    pen.fillRect(x - 5 * scale, y, 2 * scale, scale);
  }
}

function isExposedGrass(column) {
  const row = heights[column];
  const block = frontLayer[column][row];
  const isGrass = block === BLOCKS.GRASS || block === BLOCKS.FOREST_GRASS;
  return isGrass && !frontLayer[column][row + 1];
}

export function drawMiningCracks() {
  for (const { mining } of actors) {
    if (mining) drawCracks(mining);
  }
}

function drawCracks({ column, row, progress }) {
  const { pen, scale } = view;
  const x = screenX(column * BLOCK_SIZE);
  const y = landTop() + rowTop(row) * scale;
  const size = BLOCK_SIZE * scale;
  const cracks = Math.floor(progress * MOST_CRACKS);
  pen.fillStyle = 'rgba(0,0,0,.7)';
  for (let i = 0; i < cracks; i++) {
    pen.fillRect(x + (i * 5 + 2) % 14 * scale, y + (i * 7 + 3) % 14 * scale, 2 * scale, 7 * scale);
    pen.fillRect(x + (i * 3 + 8) % 13 * scale, y + (i * 5 + 7) % 13 * scale, 6 * scale, 2 * scale);
  }
  if (progress <= .02) return;
  pen.strokeStyle = 'rgba(0,0,0,.5)';
  pen.lineWidth = 1;
  pen.strokeRect(x + .5, y + .5, size - 1, size - 1);
}

export function drawPortalSurface() {
  const { pen, scale } = view;
  const left = screenX(columnCenter(PORTAL_LEFT_COLUMN)) - 8 * scale;
  const top = landTop() + rowTop(PORTAL_TOP_ROW) * scale;
  const width = PORTAL_COLUMNS * BLOCK_SIZE * scale;
  const height = PORTAL_ROWS * BLOCK_SIZE * scale;
  if (left <= -width || left >= view.width) return;
  const cell = 4 * scale;
  for (let y = 0; y < height; y += cell) {
    for (let x = 0; x < width; x += cell) {
      pen.fillStyle = portalColour(x, y);
      pen.fillRect(left + x, top + y, cell, cell);
    }
  }
}

// Three waves in different directions make the surface swirl.
function portalColour(x, y) {
  const { scale } = view;
  const { seconds } = clock;
  const swirl = Math.sin(x / (11 * scale) + seconds * 2.1)
    + Math.cos(y / (9 * scale) - seconds * 1.7)
    + Math.sin((x + y) / (16 * scale) + seconds);
  if (swirl > .7) return '#e9d5ff';
  return swirl > -.4 ? '#a24bdc' : '#5b2594';
}
