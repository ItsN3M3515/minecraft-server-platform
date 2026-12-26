// How high the ground is in every column, where each place stands and which climate it has.
import { WORLD_COLUMNS } from '../camera.js';
import { SEA_ROW } from '../grid.js';
import { blend, seededRandom, wrap } from '../numbers.js';

const FULL_TURN = 6.283;
const HILL_SEED = 61;

const FOREST = [240, 288];
const PEAKS = [288, 344];
const TUNDRA = [344, 400];

export const VILLAGE_ROW = 6;
export const TOWER_ROW = 6;
export const ROAD_ROW = 6;
export const HILL_ROW = 12;
export const MINE_ROW = 6;
export const BUILDING_SITE = 133;
export const TREE_LINE = 12;

export const heights = rollingHills();
const occupied = [];

flatten(40, 82, VILLAGE_ROW);
flatten(84, 98, TOWER_ROW, 1);
flatten(100, 116, 2, 2);              // the lake
flatten(126, 148, 6);                 // the building site
flatten(173, 208, HILL_ROW, 6);
flatten(160, 172, MINE_ROW, 3, 0);
flatten(216, 236, 6);                 // the farm
flatten(360, 376, 3, 2);              // the frozen lake
flatten(402, 426, 6);                 // the portal
flatten(428, 472, ROAD_ROW);
raisePeaks();

export function climateAt(column) {
  if (isWithin(column, FOREST)) return 'forest';
  if (isWithin(column, PEAKS)) return 'peaks';
  if (isWithin(column, TUNDRA)) return 'tundra';
  return 'plains';
}

export function isBeach(column) {
  const top = heights[column];
  if (climateAt(column) !== 'plains' || top > SEA_ROW + 1) return false;
  if (top < SEA_ROW) return true;
  return heights.some((height, other) => height < SEA_ROW && columnsBetween(other, column) < 3);
}

export function isUnoccupied(column) {
  return !occupied.some(([first, last]) => column >= first && column <= last);
}

function isWithin(column, [first, end]) {
  return column >= first && column < end;
}

function columnsBetween(one, other) {
  const direct = Math.abs(one - other);
  return Math.min(direct, WORLD_COLUMNS - direct);
}

// Three waves with a whole number of turns, so the last column meets the first one.
function rollingHills() {
  const random = seededRandom(HILL_SEED);
  const waves = [1.6, 1.2, .9].map((size, index) => ({
    size,
    turns: (index + 2) * 2 + Math.floor(random() * 3),
    start: random() * FULL_TURN,
  }));
  return Array.from({ length: WORLD_COLUMNS }, (_, column) => {
    const lift = waves.reduce(
      (sum, wave) => sum + wave.size * Math.sin(FULL_TURN * wave.turns * column / WORLD_COLUMNS + wave.start),
      0,
    );
    return Math.round(6 + lift);
  });
}

// Levels a place and slopes down (or up) to the hills over `slopeLeft` and `slopeRight` columns.
function flatten(first, last, height, slopeLeft = 4, slopeRight = slopeLeft) {
  occupied.push([first - 1, last + 1]);
  const heightLeft = heights[wrap(first - slopeLeft - 1, WORLD_COLUMNS)];
  const heightRight = heights[wrap(last + slopeRight + 1, WORLD_COLUMNS)];

  for (let column = first; column <= last; column++) heights[column] = height;
  for (let step = 1; step <= slopeLeft; step++) {
    const slope = blend(height, heightLeft, step / (slopeLeft + 1));
    heights[wrap(first - step, WORLD_COLUMNS)] = Math.round(slope);
  }
  for (let step = 1; step <= slopeRight; step++) {
    const slope = blend(height, heightRight, step / (slopeRight + 1));
    heights[wrap(last + step, WORLD_COLUMNS)] = Math.round(slope);
  }
}

function raisePeaks() {
  const [first, end] = PEAKS;
  for (let column = first + 2; column < end - 2; column++) {
    const along = (column - first) / (end - first);
    const ridge = 12 * Math.abs(Math.sin(along * Math.PI * 2.1)) * Math.sin(along * Math.PI);
    const height = 7 + ridge + Math.sin(column * .7) * .9;
    heights[column] = Math.max(heights[column], Math.round(height));
  }
}
