// How the scene is measured: square blocks in columns (left to right, wrapping around) and rows (from the bottom up).
import { BLOCK_WIDTH, WORLD_COLUMNS } from './camera.js';
import { wrap } from './numbers.js';

export const BLOCK_SIZE = BLOCK_WIDTH;
export const WORLD_ROWS = 30;
export const WORLD_WIDTH = WORLD_COLUMNS * BLOCK_SIZE;
export const WORLD_HEIGHT = WORLD_ROWS * BLOCK_SIZE;
export const SEA_ROW = 4;

export function columnAt(x) {
  return Math.floor(wrap(x, WORLD_WIDTH) / BLOCK_SIZE);
}

export function columnCenter(column) {
  return (column + .5) * BLOCK_SIZE;
}

export function rowTop(row) {
  return (WORLD_ROWS - 1 - row) * BLOCK_SIZE;
}
