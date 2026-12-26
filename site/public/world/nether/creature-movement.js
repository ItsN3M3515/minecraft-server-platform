// Moves the creatures of the Nether one frame, each in its own way.
import { clamp, pickRandom, randomBetween } from '../numbers.js';
import { addFireball, addTeleportSparks } from './sparks.js';
import { groundAt, nether } from './stage.js';

const HOP_GRAVITY = 150;
const HOP_PACE = 16;
const HIGHEST_STEP = 8;

export function moveCreature(creature, seconds) {
  creature.seconds += seconds;
  creature.moving = false;
  if (creature.way === 'hover') hover(creature, seconds);
  else if (creature.way === 'hop') hop(creature, seconds);
  else if (!isTeleporting(creature, seconds)) walk(creature, seconds);
}

function hover(creature, seconds) {
  const x = creature.centerX + Math.sin(creature.seconds * creature.paceX) * creature.reachX;
  creature.facing = x >= creature.x ? 1 : -1;
  creature.x = x;
  creature.y = creature.centerY + Math.sin(creature.seconds * creature.paceY) * creature.reachY;
  if (creature.kind === 'ghast' && (creature.secondsToFireball -= seconds) < 0) {
    creature.secondsToFireball = randomBetween(4, 10);
    addFireball(creature);
  }
}

function hop(creature, seconds) {
  const isInAir = creature.hopHeight < 0 || creature.hopSpeed;
  if (isInAir) {
    fly(creature, seconds);
  } else if ((creature.secondsToHop -= seconds) < 0) {
    creature.hopSpeed = -randomBetween(40, 70);
    creature.facing = pickRandom([-1, 1]);
  }
}

function fly(creature, seconds) {
  creature.hopSpeed += HOP_GRAVITY * seconds;
  creature.hopHeight += creature.hopSpeed * seconds;
  creature.x = clamp(creature.x + creature.facing * HOP_PACE * seconds, creature.left, creature.right);
  if (creature.hopHeight < 0) return;
  creature.hopHeight = 0;
  creature.hopSpeed = 0;
  creature.secondsToHop = randomBetween(.6, 2.2);
  creature.y = groundAt(creature.x);
}

function isTeleporting(creature, seconds) {
  if (creature.way !== 'blink' || (creature.secondsToTeleport -= seconds) >= 0) return false;
  creature.secondsToTeleport = randomBetween(4, 11);
  const { x, y } = creature;
  creature.x = randomBetween(creature.left, creature.right);
  creature.y = groundAt(creature.x);
  addTeleportSparks(x, y);
  addTeleportSparks(creature.x, creature.y);
  return true;
}

function walk(creature, seconds) {
  if (creature.pause > 0) {
    creature.pause -= seconds;
    return;
  }

  const x = creature.x + creature.facing * creature.speed * seconds;
  const y = heightAt(creature, x);
  if (x < creature.left || x > creature.right || isBlocked(creature, y)) {
    creature.facing *= -1;
    creature.pause = randomBetween(.4, 1.6);
    return;
  }
  creature.x = x;
  creature.y = y;
  creature.moving = true;
  if (Math.random() < seconds * .2) creature.pause = randomBetween(.8, 3);
}

function heightAt(creature, x) {
  if (creature.way === 'bridge') return creature.y;
  return creature.way === 'wade' ? nether.seaTop : groundAt(x);
}

function isBlocked(creature, y) {
  if (creature.way === 'bridge' || creature.way === 'wade') return false;
  return y >= nether.seaTop - 1 || Math.abs(y - creature.y) > HIGHEST_STEP;
}
