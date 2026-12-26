// Three people with a daily round: the angler on the shore, the courier with gems, and the homesteader's farm.
import { showEmote } from '../actors/actors.js';
import { walkTo } from '../actors/movement.js';
import { swingArm, wait } from '../actors/story.js';
import { burst } from '../effects/particles.js';
import { addShot } from '../effects/shots.js';
import { SEA_ROW, columnCenter, rowTop } from '../grid.js';
import { BLOCKS } from '../land/blocks.js';
import { changeBlock } from '../land/picture.js';
import { backLayer, frontLayer } from '../land/terrain.js';
import { randomBetween } from '../numbers.js';

const HOLDING_ROD = -1.2;
const SPLASH = ['#bcdcff', '#ffffff'];
const FISH_FLIGHT_SECONDS = .55;
const COURIER_SPEED = 42;
const FIELD_START = 220;
const FIELD_END = 233;
const FIELD_ROW = 6;

export function* anglerBrain(angler) {
  angler.facing = 1;
  angler.arm = HOLDING_ROD;
  const line = { x: 0, y: rowTop(SEA_ROW) + 2, dip: 0, isInWater: false };
  angler.line = line;
  for (;;) {
    angler.facing = 1;
    angler.arm = HOLDING_ROD;
    line.x = angler.x + randomBetween(70, 120);
    line.isInWater = true;
    burst(line.x, line.y, SPLASH, 4, 30);
    yield* wait(randomBetween(5, 11));

    line.dip = 1;
    burst(line.x, line.y, SPLASH, 6, 40);
    yield* wait(.5);
    line.dip = 0;
    angler.arm = -2;
    line.isInWater = false;
    throwFish(line, angler);
    yield* wait(FISH_FLIGHT_SECONDS);

    angler.arm = HOLDING_ROD;
    showEmote(angler, 'fish', 1.6);
    yield* wait(randomBetween(1.5, 3));
  }
}

function throwFish(line, angler) {
  addShot({
    x: line.x,
    y: line.y,
    speedX: (angler.x - line.x) / FISH_FLIGHT_SECONDS,
    speedY: -130,
    gravity: 330,
    secondsLeft: FISH_FLIGHT_SECONDS,
    kind: 'fish',
  });
}

export function* courierBrain(courier, builder, miner) {
  for (;;) {
    yield* bringGem(courier, builder);
    yield* walkTo(courier, columnCenter(170), COURIER_SPEED);
    courier.facing = 1;
    yield* wait(.5);
    showEmote(courier, 'ask', 1.2);
    courier.arm = -2.6;
    yield* wait(1);
    courier.arm = 0;
    showEmote(miner, 'gem', 1.4);
    yield* wait(randomBetween(3, 7));
  }
}

function* bringGem(courier, builder) {
  courier.item = 'emerald';
  courier.arm = -1.3;
  yield* walkTo(courier, builder.x - 24, COURIER_SPEED);
  courier.facing = 1;
  showEmote(courier, 'note', 1.2);
  courier.fallSpeed = -90;
  yield* wait(1.1);
  showEmote(builder, 'heart', 1.6);
  courier.item = null;
  courier.arm = -2.6;
  yield* wait(.5);
  courier.arm = 0;
  yield* wait(1.4);
}

export function* homesteaderBrain(farmer) {
  for (;;) {
    for (let column = FIELD_START; column <= FIELD_END; column += 2) yield* plantCrop(farmer, column);
    showEmote(farmer, 'heart', 2);
    yield* wait(14);
    for (let column = FIELD_END; column >= FIELD_START; column -= 2) yield* harvestCrop(farmer, column);
    showEmote(farmer, 'gem', 1.6);
    yield* wait(5);
  }
}

function* plantCrop(farmer, column) {
  yield* walkTo(farmer, columnCenter(column) - 14, 30);
  farmer.facing = 1;
  yield* swingArm(farmer, .9, -1, 9);
  if (frontLayer[column][FIELD_ROW] === BLOCKS.GRASS) changeBlock(frontLayer, column, FIELD_ROW, BLOCKS.DIRT);
  changeBlock(backLayer, column, FIELD_ROW + 1, BLOCKS.CROP);
  burst(columnCenter(column), rowTop(FIELD_ROW), ['#6b4a30', '#7cbd48'], 6, 35);
}

function* harvestCrop(farmer, column) {
  yield* walkTo(farmer, columnCenter(column) + 14, 34);
  farmer.facing = -1;
  yield* swingArm(farmer, .5, -.8, 12);
  changeBlock(backLayer, column, FIELD_ROW + 1, 0);
  burst(columnCenter(column), rowTop(FIELD_ROW + 1), ['#d9b945', '#e6c95a'], 7, 40);
}
