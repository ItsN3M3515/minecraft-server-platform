// Hollows a few warm caverns out of the rock.
import { BLOCKS } from './blocks.js';
import { heights } from './shape.js';
import { backLayer, frontLayer } from './terrain.js';

const POSSIBLE_STARTS = [12, 35, 56, 83, 130, 154, 184, 218, 252, 281, 314, 348, 380, 406, 438, 462];
const ROOF_ROWS = [2, 3, 3, 4, 4, 3, 3, 4, 3, 2];
const LOWEST_LAND = 6;

// The first column of every cavern.
export const caverns = [];

// Carve below the surface only. Walkable heights and the miner's tunnel stay intact.
export function carveCaverns() {
  for (const start of POSSIBLE_STARTS) {
    const landAbove = heights.slice(start, start + ROOF_ROWS.length);
    if (landAbove.some(height => height < LOWEST_LAND)) continue;
    carveCavern(start);
    caverns.push(start);
  }
}

function carveCavern(start) {
  for (const [offset, roof] of ROOF_ROWS.entries()) {
    for (let row = 2; row <= roof; row++) frontLayer[start + offset][row] = BLOCKS.AIR;
  }
  backLayer[start + 2][3] = BLOCKS.TORCH;
  frontLayer[start + 6][4] = start % 2 ? BLOCKS.GOLD : BLOCKS.GEM;
  frontLayer[start + 8][2] = BLOCKS.MUSHROOM;
}
