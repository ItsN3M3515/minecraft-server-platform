// The builder puts up a small house block by block, admires it, takes it down and starts again.
import { showEmote } from '../actors/actors.js';
import { faceTowards, walkTo } from '../actors/movement.js';
import { swingArm, wait } from '../actors/story.js';
import { burst } from '../effects/particles.js';
import { columnCenter, rowTop } from '../grid.js';
import { BLOCKS } from '../land/blocks.js';
import { changeBlock } from '../land/picture.js';
import { BUILDING_SITE } from '../land/shape.js';
import { backLayer } from '../land/terrain.js';

const GROUND_ROW = 6;
const HOUSE_WIDTH = 8;
const DOOR = 4;
const WINDOWS = [2, 6];
const WALL_ROWS = 3;
const ROOF_ROWS = 3;
const ARM_REACH = 28;
const WALKING_SPEED = 34;

export function* builderBrain(builder) {
  const plan = housePlan();
  for (;;) {
    for (const step of plan) yield* placeBlock(builder, step);
    yield* admireHouse(builder);
    yield* takeDown(plan);
    yield* wait(4);
  }
}

// The blocks in the order they are placed, from the bottom up.
function housePlan() {
  const plan = [];
  for (let level = 0; level < WALL_ROWS; level++) {
    for (let x = 0; x < HOUSE_WIDTH; x++) {
      plan.push({ column: BUILDING_SITE + x, row: GROUND_ROW + 1 + level, block: wallBlock(x, level) });
    }
  }
  for (let level = 0; level < ROOF_ROWS; level++) {
    for (let x = level - 1; x <= HOUSE_WIDTH - level; x++) {
      plan.push({ column: BUILDING_SITE + x, row: GROUND_ROW + 1 + WALL_ROWS + level, block: BLOCKS.ROOF });
    }
  }
  return plan;
}

function wallBlock(x, level) {
  if (x === 0 || x === HOUSE_WIDTH - 1) return BLOCKS.LOG;
  if (x === DOOR && level < 2) return BLOCKS.DOOR;
  if (WINDOWS.includes(x) && level === 1) return BLOCKS.GLASS;
  return BLOCKS.PLANK;
}

function* placeBlock(builder, { column, row, block }) {
  const x = columnCenter(column);
  if (Math.abs(x - builder.x) > ARM_REACH) {
    yield* walkTo(builder, x + (builder.x > x ? 16 : -16), WALKING_SPEED);
  }
  faceTowards(builder, x);
  if (row > 8) builder.fallSpeed = -100;
  yield* swingArm(builder, .42, -1.6 - (row - 7) * .16, 16);
  changeBlock(backLayer, column, row, block);
  burst(x, rowTop(row) + 8, ['#a88b58', '#efe6d0'], 5, 40);
  yield* wait(.08);
}

function* admireHouse(builder) {
  yield* walkTo(builder, columnCenter(BUILDING_SITE - 5), WALKING_SPEED);
  builder.facing = 1;
  showEmote(builder, 'heart', 3);
  builder.arm = -2.6;
  yield* wait(1);
  builder.arm = 0;
  yield* wait(16);
}

function* takeDown(plan) {
  for (const { column, row } of [...plan].reverse()) {
    if (Math.random() < .45) yield* wait(.05);
    changeBlock(backLayer, column, row, 0);
    burst(columnCenter(column), rowTop(row) + 8, ['#a88b58', '#bd6650'], 3, 30);
  }
}
