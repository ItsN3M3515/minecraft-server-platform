// The two layers of blocks: a front one that characters stand on, and a back one that they walk in front of.
import { BLOCKS } from './blocks.js';
import { WORLD_COLUMNS } from '../camera.js';
import { BLOCK_SIZE, SEA_ROW, WORLD_ROWS, columnAt, rowTop } from '../grid.js';
import { climateAt, heights, isBeach } from './shape.js';
import { pickWith, seededRandom, wrap } from '../numbers.js';

const LAND_SEED = 211;
const ORE_CHANCE = .07;
const ORES = [BLOCKS.COAL, BLOCKS.COAL, BLOCKS.GOLD, BLOCKS.GEM, BLOCKS.RED_ORE];
const HOP_LOOKAHEAD = 3;

export const frontLayer = emptyLayer();
export const backLayer = emptyLayer();

// One series for the whole land, in a fixed order: another order would grow another landscape.
export const landRandom = seededRandom(LAND_SEED);

for (let column = 0; column < WORLD_COLUMNS; column++) fillColumn(column);

// Returns 0 when the column is empty.
export function groundRow(column) {
  const blocks = frontLayer[wrap(column, WORLD_COLUMNS)];
  for (let row = WORLD_ROWS - 1; row >= 0; row--) if (blocks[row]) return row;
  return 0;
}

export function groundTop(x) {
  return rowTop(groundRow(columnAt(x)));
}

export function surfaceAt(x) {
  const blocks = frontLayer[columnAt(x)];
  const top = groundRow(columnAt(x));
  let bed = top;
  while (bed > 0 && blocks[bed] === BLOCKS.WATER) bed--;
  return { water: blocks[top] === BLOCKS.WATER, y: rowTop(top), depth: (top - bed) * BLOCK_SIZE };
}

// Looks only as far as a hop needs to know.
export function waterWidthAhead(x, facing) {
  let width = 0;
  for (let step = 0; step < HOP_LOOKAHEAD; step++) {
    if (!surfaceAt(x + facing * step * BLOCK_SIZE).water) return width;
    width += BLOCK_SIZE;
  }
  return width;
}

export function placeBehind(column, row, block) {
  if (row >= 0 && row < WORLD_ROWS) backLayer[wrap(column, WORLD_COLUMNS)][row] = block;
}

function emptyLayer() {
  return Array.from({ length: WORLD_COLUMNS }, () => new Uint8Array(WORLD_ROWS));
}

function fillColumn(column) {
  const top = heights[column];
  const place = { climate: climateAt(column), top, beach: isBeach(column) };

  for (let row = 0; row <= top; row++) {
    frontLayer[column][row] = withOre(landBlock(place, row));
    if (row < top) backLayer[column][row] = BLOCKS.CAVE_WALL;
  }
  for (let row = top + 1; row <= SEA_ROW; row++) {
    const frozen = place.climate === 'tundra' && row === SEA_ROW;
    frontLayer[column][row] = frozen ? BLOCKS.ICE : BLOCKS.WATER;
  }
}

function landBlock(place, row) {
  if (row === 0) return BLOCKS.BEDROCK;
  if (row === place.top) return surfaceBlock(place);

  const soilDepth = place.climate === 'peaks' && place.top >= 12 ? 1 : 4;
  if (place.top - row >= soilDepth) return BLOCKS.STONE;
  return place.beach ? BLOCKS.SAND : BLOCKS.DIRT;
}

function surfaceBlock({ climate, top, beach }) {
  if (climate === 'tundra') return BLOCKS.SNOW;
  if (climate === 'forest') return BLOCKS.FOREST_GRASS;
  if (climate === 'peaks') return peakSurface(top);
  return beach || top < SEA_ROW ? BLOCKS.SAND : BLOCKS.GRASS;
}

function peakSurface(top) {
  if (top >= 14) return BLOCKS.SNOW;
  return top >= 12 ? BLOCKS.STONE : BLOCKS.GRASS;
}

function withOre(block) {
  if (block !== BLOCKS.STONE || landRandom() >= ORE_CHANCE) return block;
  return pickWith(landRandom, ORES);
}
