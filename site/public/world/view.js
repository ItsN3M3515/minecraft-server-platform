// What the visitor sees: the size of the visible canvas, the zoom and which part of the world is in view.
import { BLOCK_SIZE, WORLD_HEIGHT, WORLD_WIDTH } from './grid.js';
import { wrap } from './numbers.js';

const FIRST_COLUMN_SHOWN = 24;

export const view = {
  stage: null,
  pen: null,
  width: 0,
  height: 0,
  density: 1,                                   // real screen pixels per page pixel
  scale: 1,                                     // page pixels per world pixel
  left: FIRST_COLUMN_SHOWN * BLOCK_SIZE,        // world position of the left edge
  still: false,                                 // the visitor asked for reduced motion
};

export function screenX(x) {
  const worldWidth = WORLD_WIDTH * view.scale;
  const position = wrap((x - view.left) * view.scale, worldWidth);
  return position > view.width + 80 * view.scale ? position - worldWidth : position;
}

export function landTop() {
  return view.height - WORLD_HEIGHT * view.scale;
}

export function isNearScreen(position, margin) {
  return position > -margin * view.scale && position < view.width + margin * view.scale;
}
