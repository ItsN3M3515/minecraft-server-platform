// Grows the trees, bushes, flowers and mushrooms.
import { BLOCKS } from './blocks.js';
import { WORLD_COLUMNS } from '../camera.js';
import { HILL_ROW, TREE_LINE, climateAt, heights, isUnoccupied } from './shape.js';
import { backLayer, frontLayer, landRandom, placeBehind } from './terrain.js';

const SOIL = new Set([BLOCKS.GRASS, BLOCKS.FOREST_GRASS, BLOCKS.SNOW]);
const TREE_CHANCES = { forest: .42, tundra: .1, peaks: .14, plains: .13 };
const HILL_TREES = [176, 186, 198];

export function growPlants() {
  let column = 0;
  while (column < WORLD_COLUMNS) column += growAt(column);
  for (const hillColumn of HILL_TREES) growTree(hillColumn, HILL_ROW);
}

// Returns how many columns the plant needs, so the next one gets its own space.
function growAt(column) {
  const ground = heights[column];
  const climate = climateAt(column);
  const soil = frontLayer[column][ground];
  if (!SOIL.has(soil)) return 1;

  if (hasRoomForTree(column) && canTreesGrow(climate, ground) && landRandom() < TREE_CHANCES[climate]) {
    return growTreeOf(climate, column, ground);
  }
  if (!backLayer[column][ground + 1] && soil !== BLOCKS.SNOW) growSmallPlant(climate, column, ground + 1);
  return 1;
}

function hasRoomForTree(column) {
  return isUnoccupied(column) && isUnoccupied(column - 2) && isUnoccupied(column + 2);
}

function canTreesGrow(climate, ground) {
  return climate !== 'peaks' || ground < TREE_LINE;
}

function growTreeOf(climate, column, ground) {
  if (climate === 'tundra' || climate === 'peaks') {
    growSpruce(column, ground);
    return 6;
  }
  growTree(column, ground);
  return climate === 'forest' ? 3 + Math.floor(landRandom() * 2) : 5;
}

function growSmallPlant(climate, column, row) {
  const chance = landRandom();
  if (climate === 'forest' && chance < .1) placeBehind(column, row, BLOCKS.MUSHROOM);
  else if (climate !== 'forest' && chance < .14) placeBehind(column, row, BLOCKS.FLOWER);
  else if (chance < .42) placeBehind(column, row, BLOCKS.TUFT);
}

function growTree(column, ground) {
  const height = 4 + Math.floor(landRandom() * 2);
  for (let step = 1; step <= height; step++) placeBehind(column, ground + step, BLOCKS.LOG);

  for (let layer = 0; layer < 3; layer++) growLeafLayer(column, ground + height - 1 + layer, layer);
  placeBehind(column, ground + height + 2, BLOCKS.LEAF);
}

function growLeafLayer(column, row, layer) {
  const reach = layer === 2 ? 1 : 2;
  for (let side = -reach; side <= reach; side++) {
    const isMissing = Math.abs(side) === 2 && layer === 1 && landRandom() < .5;
    const isTrunk = side === 0 && layer !== 2;
    if (!isMissing && !isTrunk) placeBehind(column + side, row, BLOCKS.LEAF);
  }
}

function growSpruce(column, ground) {
  const height = 5 + Math.floor(landRandom() * 3);
  const lowest = ground + 2 - (height < 6 ? 1 : 0);
  for (let step = 1; step <= height; step++) placeBehind(column, ground + step, BLOCKS.SPRUCE);

  for (let layer = 0; layer < 4; layer++) growSnowyLayer(column, lowest + layer * 2, 3 - layer);
  placeBehind(column, ground + height + 1, BLOCKS.SNOWY_LEAF);
}

function growSnowyLayer(column, row, reach) {
  for (let side = -reach; side <= reach; side++) {
    if (side === 0) continue;
    placeBehind(column + side, row, BLOCKS.SNOWY_LEAF);
    if (reach > 1 && Math.abs(side) < reach) placeBehind(column + side, row + 1, BLOCKS.SNOWY_LEAF);
  }
}
