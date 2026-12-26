// How ordinary animals spend their day: walking about, grazing, pecking, hopping and following their owner.
// Every brain is an endless story that runs one frame at a time.
import { showEmote } from '../actors/actors.js';
import { faceTowards, stepTowards, walkTo } from '../actors/movement.js';
import { wait } from '../actors/story.js';
import { clock } from '../clock.js';
import { burst } from '../effects/particles.js';
import { after } from '../effects/timers.js';
import { BLOCK_SIZE, columnAt, rowTop } from '../grid.js';
import { BLOCKS } from '../land/blocks.js';
import { changeBlock } from '../land/picture.js';
import { backLayer, frontLayer, groundRow } from '../land/terrain.js';
import { randomBetween } from '../numbers.js';

const HOP_SPEED = -105;
const LONGEST_HOP_SECONDS = 6;

export function* grazer(animal, from, to) {
  for (;;) {
    yield* walkTo(animal, randomBetween(from, to));
    yield* wait(randomBetween(.6, 2.5));
    if (Math.random() < .75) yield* graze(animal);
    if (Math.random() < .2) showEmote(animal, 'note', 1.4);
  }
}

function* graze(animal) {
  animal.grazing = true;
  const column = columnAt(animal.x + animal.facing * animal.kind.bodyWidth / 2);
  const row = groundRow(column);
  yield* wait(1.2);
  if (frontLayer[column][row] === BLOCKS.GRASS) eatGrass(column, row);
  yield* wait(randomBetween(2, 4));
  animal.grazing = false;
  yield* wait(.5);
}

// The grass becomes bare earth and grows back later.
function eatGrass(column, row) {
  burst(column * BLOCK_SIZE + 8, rowTop(row), ['#6fb03f', '#4f8a2c', '#7cbd48'], 9, 40);
  const plant = backLayer[column][row + 1];
  if (plant === BLOCKS.TUFT || plant === BLOCKS.FLOWER) changeBlock(backLayer, column, row + 1, 0);
  changeBlock(frontLayer, column, row, BLOCKS.DIRT);
  after(randomBetween(22, 40), () => {
    if (frontLayer[column][row] === BLOCKS.DIRT) changeBlock(frontLayer, column, row, BLOCKS.GRASS);
  });
}

export function* roamer(animal, from, to, jumpChance = 0) {
  for (;;) {
    yield* walkTo(animal, randomBetween(from, to));
    yield* wait(randomBetween(.8, 3));
    if (Math.random() < jumpChance) animal.fallSpeed = -randomBetween(130, 210);
  }
}

export function* hopper(animal, from, to) {
  for (;;) {
    yield* hopTo(animal, randomBetween(from, to));
    yield* wait(randomBetween(.8, 3));
  }
}

function* hopTo(animal, goal) {
  let secondsLeft = LONGEST_HOP_SECONDS;
  while (!stepTowards(animal, goal) && (secondsLeft -= clock.frameSeconds) > 0) {
    if (!animal.jumpY && !animal.fallSpeed) animal.fallSpeed = HOP_SPEED;
    yield;
  }
}

export function* pecker(hen, from, to) {
  for (;;) {
    yield* walkTo(hen, randomBetween(from, to));
    let secondsLeft = randomBetween(1.5, 4);
    while ((secondsLeft -= clock.frameSeconds) > 0) {
      hen.headTilt = Math.sin(clock.seconds * 9) > .3 ? .9 : .1;
      yield;
    }
    hen.headTilt = 0;
    yield* wait(randomBetween(.3, 1.2));
  }
}

export function* follower(dog, owner) {
  const gap = 26;
  for (;;) {
    if (Math.abs(owner.x - dog.x) >= gap + 8) {
      stepTowards(dog, owner.x - owner.facing * gap);
    } else {
      faceTowards(dog, owner.x);
      if (Math.random() < clock.frameSeconds * .4) jumpForJoy(dog);
    }
    yield;
  }
}

function jumpForJoy(dog) {
  dog.fallSpeed = -120;
  showEmote(dog, 'heart', 1.2);
}
