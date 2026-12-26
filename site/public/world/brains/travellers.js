// Travellers: those who use the Nether portal, the seeker on the old road, and the one who runs round the world.
import { showEmote } from '../actors/actors.js';
import { walkTo } from '../actors/movement.js';
import { wait } from '../actors/story.js';
import { clock } from '../clock.js';
import { burst, puff } from '../effects/particles.js';
import { shoot } from '../effects/shots.js';
import { WORLD_WIDTH, columnCenter } from '../grid.js';
import { PORTAL_CENTER } from '../land/buildings.js';
import { groundTop, surfaceAt } from '../land/terrain.js';
import { pickRandom, randomBetween, wrap } from '../numbers.js';

const PORTAL_SMOKE = ['#a24bdc', '#5b2594', '#e9d5ff'];
const PORTAL_X = columnCenter(PORTAL_CENTER);
export const ROAD_START = 428;
const ROAD_END = 468;
const ORB_HEIGHT = 30;
const SPRINT_SPEED = 118;

export function* voyagerBrain(voyager, from, to) {
  for (;;) {
    yield* walkTo(voyager, PORTAL_X, 28);
    leaveThroughPortal(voyager);
    yield* wait(randomBetween(6, 18));
    arriveThroughPortal(voyager);
    showEmote(voyager, pickRandom(['gem', 'shine', 'alert']), 1.5);
    yield* walkTo(voyager, randomBetween(from, to));
    yield* wait(randomBetween(3, 8));
  }
}

// Now and then a confused boar-person wanders out of the portal.
export function* lostTuskerBrain(tusker) {
  tusker.hidden = true;
  for (;;) {
    yield* wait(randomBetween(35, 70));
    arriveThroughPortal(tusker);
    showEmote(tusker, 'ask', 2.2);
    yield* wait(1.4);
    for (let turn = 0; turn < 3; turn++) {
      yield* walkTo(tusker, PORTAL_X + randomBetween(-60, 60), 16);
      showEmote(tusker, pickRandom(['ask', 'alert']), 1.2);
      yield* wait(1);
    }
    yield* walkTo(tusker, PORTAL_X, 40);
    leaveThroughPortal(tusker);
  }
}

function leaveThroughPortal(traveller) {
  puff(traveller.x, traveller.y, PORTAL_SMOKE);
  traveller.hidden = true;
}

function arriveThroughPortal(traveller) {
  traveller.hidden = false;
  traveller.x = PORTAL_X;
  puff(traveller.x, traveller.y, PORTAL_SMOKE);
}

// The seeker throws a glowing orb and follows it along the old road to a ruin.
export function* seekerBrain(seeker) {
  for (;;) {
    seeker.x = columnCenter(ROAD_START);
    while (seeker.x < columnCenter(ROAD_END - 4)) yield* followOrb(seeker);
    showEmote(seeker, 'shine', 2.4);
    yield* wait(2.8);
    showEmote(seeker, 'heart', 2);
    yield* wait(randomBetween(5, 9));
  }
}

function* followOrb(seeker) {
  seeker.facing = 1;
  seeker.arm = -2.4;
  yield* wait(.4);
  seeker.arm = 0;

  const x = Math.min(seeker.x + randomBetween(90, 150), columnCenter(ROAD_END - 2));
  shoot(seeker, x, groundTop(x) - ORB_HEIGHT, { kind: 'orb', gravity: -20, speed: 80 });
  showEmote(seeker, 'ask', 1);
  yield* wait(.6);
  yield* walkTo(seeker, x - 12, 36);
  // The ground may have changed while the orb flew.
  burst(x, groundTop(x) - ORB_HEIGHT, '#a7f3d0', 8, 30);
  yield* wait(randomBetween(.6, 1.4));
}

export function* speedrunnerBrain(runner) {
  for (;;) {
    let secondsLeft = randomBetween(30, 55);
    while ((secondsLeft -= clock.frameSeconds) > 0) {
      sprint(runner);
      yield;
    }
    runner.moving = false;
    showEmote(runner, 'alert', 1.2);
    yield* wait(.7);
  }
}

function sprint(runner) {
  const pace = surfaceAt(runner.x).water ? .55 : 1;
  runner.x = wrap(runner.x + SPRINT_SPEED * pace * clock.frameSeconds, WORLD_WIDTH);
  runner.facing = 1;
  runner.moving = true;
  runner.stride += clock.frameSeconds * 28 * pace;
  if (Math.random() < clock.frameSeconds * 1.4 && !runner.jumpY) runner.fallSpeed = -190;
}
