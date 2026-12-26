// Builds the village, the bandits' watchtower, the Nether portal and the ruin.
import { BLOCKS } from './blocks.js';
import { BLOCK_SIZE, rowTop } from '../grid.js';
import { ROAD_ROW, TOWER_ROW, VILLAGE_ROW } from './shape.js';
import { frontLayer, placeBehind } from './terrain.js';

const HOUSE_WIDTH = 7;
const TOWER_LEFT = 88;
const TOWER_HEIGHT = 11;
const PORTAL_LEFT = 410;
const PORTAL_RIGHT = 415;
const RUIN_COLUMNS = [[462, 4], [463, 5], [468, 5], [469, 3]];

export const PORTAL_CENTER = 412.5;
export const TOWER_TOP_ROW = TOWER_ROW + TOWER_HEIGHT;
export const chimneys = [];
export const houseDoors = [];

export function buildPlaces() {
  for (const left of [42, 50, 72]) houseDoors.push(buildHouse(left, VILLAGE_ROW));
  buildWell();
  plantVillageField();
  buildWatchtower();
  buildPortal();
  buildRuin();
}

// Returns the column of the door.
function buildHouse(left, ground) {
  const right = left + HOUSE_WIDTH - 1;
  const door = left + (HOUSE_WIDTH >> 1);

  for (let row = 1; row <= 3; row++) {
    for (let column = left; column <= right; column++) {
      const isCorner = column === left || column === right;
      placeBehind(column, ground + row, isCorner ? BLOCKS.LOG : BLOCKS.PLANK);
    }
  }
  placeBehind(door, ground + 1, BLOCKS.DOOR);
  placeBehind(door, ground + 2, BLOCKS.DOOR);
  placeBehind(left + 1, ground + 2, BLOCKS.GLASS);
  placeBehind(right - 1, ground + 2, BLOCKS.GLASS);

  for (let layer = 0; layer < 3; layer++) {
    for (let column = left - 1 + layer; column <= right + 1 - layer; column++) {
      placeBehind(column, ground + 4 + layer, BLOCKS.ROOF);
    }
  }
  for (let row = 5; row <= 7; row++) placeBehind(right - 1, ground + row, BLOCKS.COBBLE);
  chimneys.push({ x: (right - .5) * BLOCK_SIZE, y: rowTop(ground + 8) });
  return door;
}

function buildWell() {
  placeBehind(59, VILLAGE_ROW + 1, BLOCKS.COBBLE);
  placeBehind(60, VILLAGE_ROW + 1, BLOCKS.AIR);
  placeBehind(61, VILLAGE_ROW + 1, BLOCKS.COBBLE);
  frontLayer[60][VILLAGE_ROW] = BLOCKS.WATER;

  for (const column of [59, 61]) {
    placeBehind(column, VILLAGE_ROW + 2, BLOCKS.LOG);
    placeBehind(column, VILLAGE_ROW + 3, BLOCKS.LOG);
  }
  for (let column = 58; column <= 62; column++) placeBehind(column, VILLAGE_ROW + 4, BLOCKS.PLANK);
}

function plantVillageField() {
  for (let column = 63; column <= 70; column++) {
    frontLayer[column][VILLAGE_ROW] = BLOCKS.DIRT;
    placeBehind(column, VILLAGE_ROW + 1, BLOCKS.CROP);
  }
}

function buildWatchtower() {
  const right = TOWER_LEFT + 4;
  for (let row = 1; row < TOWER_HEIGHT; row++) {
    placeBehind(TOWER_LEFT, TOWER_ROW + row, BLOCKS.DARK_WOOD);
    placeBehind(right, TOWER_ROW + row, BLOCKS.DARK_WOOD);
    if (row % 3) continue;
    for (let column = TOWER_LEFT + 1; column < right; column++) placeBehind(column, TOWER_ROW + row, BLOCKS.PLANK);
  }
  for (let row = 5; row <= 9; row++) placeBehind(TOWER_LEFT + 2, TOWER_ROW + row, BLOCKS.BANNER);
  for (let column = TOWER_LEFT - 1; column <= right + 1; column++) placeBehind(column, TOWER_TOP_ROW, BLOCKS.DARK_WOOD);
  placeBehind(TOWER_LEFT - 1, TOWER_TOP_ROW + 1, BLOCKS.TORCH);
  placeBehind(right + 1, TOWER_TOP_ROW + 1, BLOCKS.TORCH);

  placeBehind(96, TOWER_ROW + 1, BLOCKS.HAY);
  placeBehind(96, TOWER_ROW + 2, BLOCKS.HAY);
}

function buildPortal() {
  for (let column = PORTAL_LEFT; column <= PORTAL_RIGHT; column++) {
    frontLayer[column][ROAD_ROW] = BLOCKS.PORTAL_FRAME;
    placeBehind(column, ROAD_ROW + 7, BLOCKS.PORTAL_FRAME);
  }
  for (let row = 1; row <= 6; row++) {
    placeBehind(PORTAL_LEFT, ROAD_ROW + row, BLOCKS.PORTAL_FRAME);
    placeBehind(PORTAL_RIGHT, ROAD_ROW + row, BLOCKS.PORTAL_FRAME);
  }
  for (let column = PORTAL_LEFT + 1; column < PORTAL_RIGHT; column++) {
    placeBehind(column, ROAD_ROW + 8, BLOCKS.PORTAL_FRAME);
  }
}

function buildRuin() {
  for (const [column, height] of RUIN_COLUMNS) {
    for (let row = 1; row <= height; row++) placeBehind(column, ROAD_ROW + row, BLOCKS.COBBLE);
  }
  for (const column of [463, 464, 466, 467, 468]) placeBehind(column, ROAD_ROW + 6, BLOCKS.COBBLE);
  for (let column = 464; column <= 467; column++) placeBehind(column, ROAD_ROW + 1, BLOCKS.DARK_WOOD);
}
