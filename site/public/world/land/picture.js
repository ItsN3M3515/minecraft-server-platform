// The finished land, painted once on a hidden canvas; after that only the blocks that change are painted again.
import { backTextures, frontTextures } from './block-textures.js';
import { BLOCKS, EDGE_COLOURS, GLOWING_BLOCKS, THIN_BLOCKS } from './blocks.js';
import { buildPlaces } from './buildings.js';
import { WORLD_COLUMNS } from '../camera.js';
import { newCanvas, shaded } from '../canvas.js';
import { carveCaverns } from './caverns.js';
import { BLOCK_SIZE, WORLD_HEIGHT, WORLD_ROWS, WORLD_WIDTH, rowTop } from '../grid.js';
import { heights } from './shape.js';
import { clamp, wrap } from '../numbers.js';
import { growPlants } from './plants.js';
import { backLayer, frontLayer } from './terrain.js';
import { view } from '../view.js';

const EDGE_OVERLAP = 6;
const UNKNOWN_EDGE_COLOUR = '#888888';

const FRONT = { blocks: frontLayer, textures: frontTextures, depth: 4, topBrightness: 1, sideBrightness: .52 };
const BACK = { blocks: backLayer, textures: backTextures, depth: 3, topBrightness: .84, sideBrightness: .46 };

buildPlaces();
growPlants();

const fullSizeLand = newCanvas(WORLD_WIDTH, WORLD_HEIGHT);
const fullSizePen = fullSizeLand.getContext('2d');
let zoomedPen = fullSizePen;

carveCaverns();

// The land at the current zoom.
export let zoomedLand = fullSizeLand;

// Torches and windows: position number > [column, row].
export const lights = new Map();
for (let column = 0; column < WORLD_COLUMNS; column++) {
  for (let row = 0; row < WORLD_ROWS; row++) updateLight(column, row);
}

export function paintAllLand() {
  paintLand(0, WORLD_COLUMNS - 1, 0, WORLD_ROWS - 1);
}

export function changeBlock(layer, column, row, block) {
  const place = wrap(column, WORLD_COLUMNS);
  if (row < 0 || row >= WORLD_ROWS) return;
  layer[place][row] = block;
  updateLight(place, row);
  paintLand(place - 1, place + 1, row - 1, row + 1);
}

export function zoomLand(scale) {
  if (scale === view.scale && (scale === 1 || zoomedLand !== fullSizeLand)) return;
  view.scale = scale;
  if (scale === 1) {
    zoomedLand = fullSizeLand;
    zoomedPen = fullSizePen;
    return;
  }

  zoomedLand = newCanvas(WORLD_WIDTH * scale, WORLD_HEIGHT * scale);
  zoomedPen = zoomedLand.getContext('2d');
  zoomedPen.imageSmoothingEnabled = false;
  zoomedPen.drawImage(fullSizeLand, 0, 0, WORLD_WIDTH * scale, WORLD_HEIGHT * scale);
}

function updateLight(column, row) {
  const key = column * WORLD_ROWS + row;
  const glows = GLOWING_BLOCKS.has(backLayer[column][row]) || GLOWING_BLOCKS.has(frontLayer[column][row]);
  if (glows) lights.set(key, [column, row]);
  else lights.delete(key);
}

function paintLand(fromColumn, toColumn, fromRow, toRow) {
  const area = {
    left: clamp(fromColumn, 0, WORLD_COLUMNS - 1),
    right: clamp(toColumn, 0, WORLD_COLUMNS - 1),
    bottom: clamp(fromRow, 0, WORLD_ROWS - 1),
    top: clamp(toRow, 0, WORLD_ROWS - 1),
  };
  const box = {
    x: area.left * BLOCK_SIZE,
    y: rowTop(area.top) - EDGE_OVERLAP,
    width: (area.right - area.left + 1) * BLOCK_SIZE + EDGE_OVERLAP,
    height: (area.top - area.bottom + 1) * BLOCK_SIZE + EDGE_OVERLAP,
  };

  fullSizePen.save();
  startArea(fullSizePen, box.x, box.y, box.width, box.height);
  paintLayer(BACK, area);
  paintLayer(FRONT, area);
  fullSizePen.restore();
  if (zoomedLand !== fullSizeLand) copyToZoomedLand(box);
}

function startArea(pen, x, y, width, height) {
  pen.beginPath();
  pen.rect(x, y, width, height);
  pen.clip();
  pen.clearRect(x, y, width, height);
}

function copyToZoomedLand({ x, y, width, height }) {
  const { scale } = view;
  zoomedPen.save();
  startArea(zoomedPen, x * scale, y * scale, width * scale, height * scale);
  zoomedPen.imageSmoothingEnabled = false;
  zoomedPen.drawImage(
    fullSizeLand,
    x, y, width, height,
    x * scale, y * scale, width * scale, height * scale,
  );
  zoomedPen.restore();
}

// Neighbours are painted too, because their lit edges reach into this area.
function paintLayer(layer, area) {
  const left = Math.max(0, area.left - 1);
  const right = Math.min(WORLD_COLUMNS - 1, area.right + 1);
  const bottom = Math.max(0, area.bottom - 1);
  const top = Math.min(WORLD_ROWS - 1, area.top + 1);

  for (let column = left; column <= right; column++) {
    for (let row = bottom; row <= top; row++) paintEdges(layer, column, row);
  }
  for (let column = left; column <= right; column++) {
    for (let row = bottom; row <= top; row++) paintBlock(layer, column, row);
  }
}

function paintBlock(layer, column, row) {
  const block = layer.blocks[column][row];
  if (!block) return;

  const x = column * BLOCK_SIZE;
  const y = rowTop(row);
  const isCaveTorch = layer === BACK && block === BLOCKS.TORCH && row < heights[column];
  if (isCaveTorch) fullSizePen.drawImage(backTextures[BLOCKS.CAVE_WALL][0], x, y);
  fullSizePen.drawImage(layer.textures[block][(column * 7 + row * 13) % 4], x, y);
}

// The lit top and the shaded right side that make a block look solid.
function paintEdges(layer, column, row) {
  const block = layer.blocks[column][row];
  if (isOpen(block)) return;

  const colour = EDGE_COLOURS[block] || UNKNOWN_EDGE_COLOUR;
  const x = column * BLOCK_SIZE;
  const y = rowTop(row);
  const above = row < WORLD_ROWS - 1 ? layer.blocks[column][row + 1] : BLOCKS.AIR;
  const beside = column < WORLD_COLUMNS - 1 ? layer.blocks[column + 1][row] : BLOCKS.AIR;

  if (isOpen(above)) {
    fullSizePen.fillStyle = layer === FRONT ? colour : shaded(colour, layer.topBrightness);
    for (let step = 1; step <= layer.depth; step++) fullSizePen.fillRect(x + step, y - step, BLOCK_SIZE, 1);
  }
  if (isOpen(beside)) {
    fullSizePen.fillStyle = shaded(colour, layer.sideBrightness);
    for (let step = 1; step <= layer.depth; step++) {
      fullSizePen.fillRect(x + BLOCK_SIZE - 1 + step, y - step + 1, 1, BLOCK_SIZE);
    }
  }
}

function isOpen(block) {
  return !block || THIN_BLOCKS.has(block);
}
