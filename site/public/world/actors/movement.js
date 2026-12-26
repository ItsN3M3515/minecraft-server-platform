// How actors walk, swim, jump over narrow water and follow the height of the land.
import { clock } from '../clock.js';
import { BLOCK_SIZE } from '../grid.js';
import { surfaceAt, waterWidthAhead } from '../land/terrain.js';

const ARRIVED_WITHIN = 2;
const LOOK_AHEAD = 7;
const HOP_SPEED = -220;
const SLOWEST_HOP_PACE = 48;
const SWIMMING_PACE = .55;
const GRAVITY = 620;

export function faceTowards(actor, x) {
  actor.facing = x > actor.x ? 1 : -1;
}

// Moves an actor for one frame. True when it has arrived.
export function stepTowards(actor, x, speed = actor.speed) {
  const distance = x - actor.x;
  if (Math.abs(distance) < ARRIVED_WITHIN) return true;

  faceTowards(actor, x);
  actor.moving = true;
  const isInWater = surfaceAt(actor.x).water;
  if (shouldHopOverWater(actor, isInWater)) {
    actor.fallSpeed = HOP_SPEED;
    actor.waterHop = { y: actor.y };
  }

  const pace = currentPace(actor, speed, isInWater);
  actor.x += actor.facing * Math.min(Math.abs(distance), pace * clock.frameSeconds);
  actor.stride += clock.frameSeconds * pace * .3;
  return false;
}

function shouldHopOverWater(actor, isInWater) {
  if (actor.floor !== undefined || isInWater || actor.fallSpeed || actor.jumpY) return false;
  const ahead = actor.x + actor.facing * LOOK_AHEAD;
  return surfaceAt(ahead).water && waterWidthAhead(ahead, actor.facing) <= BLOCK_SIZE;
}

function currentPace(actor, speed, isInWater) {
  if (actor.waterHop) return Math.max(speed, SLOWEST_HOP_PACE);
  if (isInWater && actor.floor === undefined) return speed * SWIMMING_PACE;
  return speed;
}

// Gives up after a while, so nobody walks against an obstacle for ever.
export function* walkTo(actor, x, speed = actor.speed) {
  let secondsLeft = Math.abs(x - actor.x) / (speed * SWIMMING_PACE) + 3;
  while (!stepTowards(actor, x, speed) && (secondsLeft -= clock.frameSeconds) > 0) yield;
}

export function followSurface(actor, seconds) {
  const surface = surfaceAt(actor.x);
  const isOverWater = actor.floor === undefined && surface.water;
  const isHopping = actor.waterHop && (actor.jumpY < 0 || actor.fallSpeed < 0);
  actor.swimming = isOverWater && !isHopping && actor.jumpY > -6;
  actor.waterY = surface.y;

  const goal = actor.floor ?? (isOverWater ? heightInWater(actor, surface, isHopping) : surface.y);
  actor.y += (goal - actor.y) * Math.min(1, seconds * 11);
  fall(actor, seconds);
  if (actor.waterHop && !actor.jumpY && !actor.fallSpeed) actor.waterHop = null;
}

function heightInWater(actor, surface, isHopping) {
  if (isHopping) return actor.waterHop.y;
  const immersion = Math.min(actor.kind.height * .36, Math.max(0, surface.depth - 2));
  return surface.y + immersion + Math.sin(clock.seconds * 3 + actor.x * .04) * 1.3;
}

function fall(actor, seconds) {
  if (!actor.fallSpeed && !actor.jumpY) return;
  actor.fallSpeed += GRAVITY * seconds;
  actor.jumpY += actor.fallSpeed * seconds;
  if (actor.jumpY < 0) return;
  actor.jumpY = 0;
  actor.fallSpeed = 0;
}
