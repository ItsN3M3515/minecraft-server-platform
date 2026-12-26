// A creeper chases the runner along the old road and blows a hole in the ground, which closes again later.
import { showEmote } from '../actors/actors.js';
import { stepTowards } from '../actors/movement.js';
import { wait } from '../actors/story.js';
import { WORLD_COLUMNS } from '../camera.js';
import { clock } from '../clock.js';
import { startFlash } from '../effects/flash.js';
import { addParticle, puff } from '../effects/particles.js';
import { after } from '../effects/timers.js';
import { columnAt, columnCenter, rowTop } from '../grid.js';
import { changeBlock } from '../land/picture.js';
import { frontLayer, groundRow } from '../land/terrain.js';
import { pickRandom, randomBetween, wrap } from '../numbers.js';

const CHASE_SECONDS = 3.6;
const FUSE_SECONDS = 1.1;
const REPAIR_SECONDS = 20;
const BLAST_RADIUS = 2;
const BLAST_DEPTH = 3;
const LOWEST_ROW_BROKEN = 2;
const BLAST_COLOURS = ['#ffb02e', '#e0392d', '#fff3b0', '#3a3a3a', '#7f7f7f'];

export function* chaseDirector(runner, creeper) {
  for (;;) {
    runner.x = columnCenter(434);
    yield* wait(randomBetween(3, 8));
    creeper.hidden = false;
    creeper.x = runner.x - 90;
    puff(creeper.x, creeper.y);
    showEmote(runner, 'alert', 1.4);
    yield* chase(runner, creeper);

    runner.moving = false;
    showEmote(runner, 'alert', .9);
    yield* wait(.25);
    yield* burnFuse(runner, creeper);
    explode(creeper.x);
    creeper.hidden = true;
    runner.fallSpeed = -180;
    showEmote(runner, 'heart', 2);
    yield* wait(randomBetween(18, 34));
  }
}

function* chase(runner, creeper) {
  let secondsLeft = CHASE_SECONDS;
  while ((secondsLeft -= clock.frameSeconds) > 0) {
    stepTowards(runner, runner.x + 200, 66);
    stepTowards(creeper, runner.x - 28, 58);
    if (Math.random() < clock.frameSeconds * 5 && !runner.jumpY) runner.fallSpeed = -120;
    yield;
  }
}

function* burnFuse(runner, creeper) {
  let secondsLeft = FUSE_SECONDS;
  while ((secondsLeft -= clock.frameSeconds) > 0) {
    creeper.hissing = true;
    creeper.moving = false;
    stepTowards(runner, runner.x + 30, 70);
    yield;
  }
  creeper.hissing = false;
}

function explode(x) {
  const column = columnAt(x);
  const row = groundRow(column);
  const removed = breakGround(column);
  for (let i = 0; i < 26; i++) addDebris(x, rowTop(row));
  startFlash(1);
  after(REPAIR_SECONDS, () => repairGround(removed));
}

function breakGround(middle) {
  const removed = [];
  for (let distance = -BLAST_RADIUS; distance <= BLAST_RADIUS; distance++) {
    const column = wrap(middle + distance, WORLD_COLUMNS);
    for (let depth = 0; depth < BLAST_DEPTH - Math.abs(distance); depth++) {
      const row = groundRow(column);
      const block = frontLayer[column][row];
      if (!block || row < LOWEST_ROW_BROKEN) continue;
      removed.push({ column, row, block });
      changeBlock(frontLayer, column, row, 0);
    }
  }
  return removed;
}

function repairGround(removed) {
  for (const { column, row, block } of removed.reverse()) {
    if (!frontLayer[column][row]) changeBlock(frontLayer, column, row, block);
  }
}

function addDebris(x, y) {
  addParticle({
    x: x + randomBetween(-30, 30),
    y: y - randomBetween(0, 34),
    speedX: randomBetween(-80, 80),
    speedY: randomBetween(-180, -40),
    secondsLeft: randomBetween(.4, 1.1),
    fullLife: 1.1,
    colour: pickRandom(BLAST_COLOURS),
    size: randomBetween(3, 6),
    gravity: 260,
  });
}
