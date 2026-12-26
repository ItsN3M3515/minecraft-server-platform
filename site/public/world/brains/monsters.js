// Hostile mobs. They appear when it gets dangerous, chase anyone still outside, and burn or vanish at sunrise.
import { hostiles, nearestActor, showEmote, targets } from '../actors/actors.js';
import { faceTowards, stepTowards } from '../actors/movement.js';
import { wait } from '../actors/story.js';
import { clock } from '../clock.js';
import { addParticle, burst, puff } from '../effects/particles.js';
import { shoot } from '../effects/shots.js';
import { clamp, pickRandom, randomBetween } from '../numbers.js';
import { isDangerous, isFullMoon, isNight, isStormy } from '../sky/time.js';

const DEFAULT_SIGHT = 130;
const CLOSE_REACH = 16;
const BOW_REACH = 110;
const STRONG_GLOW = ['#c084fc', '#e9d5ff', '#a24bdc'];
const STRONG_SMOKE = ['#a24bdc', '#e9d5ff', '#c084fc'];
const TELEPORT_SMOKE = ['#a24bdc', '#5b2594'];

// `habits`: hasBow, teleports, and sight (how far it notices somebody).
export function* monsterBrain(monster, from, to, habits) {
  monster.hidden = true;
  for (;;) {
    while (!isDangerous()) yield;
    appear(monster, from, to);
    yield* hunt(monster, from, to, habits);
    if (!isDangerous() && !monster.hidden) burnAtSunrise(monster);
    yield* wait(randomBetween(8, 18));
  }
}

// Storms and full moons make monsters stronger.
function appear(monster, from, to) {
  monster.x = randomBetween(from, to);
  monster.strong = isStormy() || (isNight() && isFullMoon());
  monster.health = monster.fullHealth * (monster.strong ? 2 : 1);
  monster.baseSpeed ??= monster.speed;
  monster.speed = monster.baseSpeed * (monster.strong ? 1.3 : 1);
  monster.hidden = false;
  puff(monster.x, monster.y, monster.strong ? STRONG_SMOKE : undefined);
}

function* hunt(monster, from, to, { hasBow, teleports, sight = DEFAULT_SIGHT }) {
  let goal = randomBetween(from, to);
  let secondsToAttack = 0;
  let secondsToTeleport = teleportPause();

  while (isDangerous() && !monster.hidden) {
    secondsToAttack -= clock.frameSeconds;
    secondsToTeleport -= clock.frameSeconds;
    if (teleports && secondsToTeleport <= 0) {
      teleport(monster, from, to);
      secondsToTeleport = teleportPause();
    }

    const victim = nearestActor(monster, targets, sight);
    if (!victim) {
      if (stepTowards(monster, goal, monster.speed * .7)) goal = randomBetween(from, to);
    } else if (Math.abs(victim.x - monster.x) > (hasBow ? BOW_REACH : CLOSE_REACH)) {
      stepTowards(monster, victim.x);
    } else {
      faceTowards(monster, victim.x);
      if (secondsToAttack <= 0) secondsToAttack = attack(monster, victim, hasBow);
    }
    yield;
  }
}

// Rain hurts endermen, so in a storm they teleport every moment instead of every few seconds.
function teleportPause() {
  return isStormy() ? randomBetween(.3, .8) : randomBetween(3, 7);
}

function teleport(monster, from, to) {
  puff(monster.x, monster.y, TELEPORT_SMOKE);
  monster.x = clamp(monster.x + randomBetween(-140, 140), from, to);
  puff(monster.x, monster.y, TELEPORT_SMOKE);
}

// Gives the seconds until the next attack.
function attack(monster, victim, hasBow) {
  if (hasBow) {
    shoot(monster, victim.x, victim.y - 18);
    return 2;
  }
  victim.fallSpeed = -90;
  showEmote(victim, 'alert', .9);
  return 1.4;
}

function burnAtSunrise(monster) {
  burst(monster.x, monster.y - 20, ['#ffb02e', '#e0392d', '#fff3b0'], 16, 50);
  puff(monster.x, monster.y);
  monster.hidden = true;
}

export function glowStrongMonsters(seconds) {
  for (const monster of hostiles) {
    if (!monster.strong || monster.hidden || Math.random() >= seconds * 7) continue;
    addParticle({
      x: monster.x + randomBetween(-9, 9),
      y: monster.y - randomBetween(4, monster.kind.height),
      speedX: randomBetween(-5, 5),
      speedY: randomBetween(-22, -8),
      secondsLeft: .7,
      fullLife: .7,
      colour: pickRandom(STRONG_GLOW),
      size: 2,
      gravity: -8,
    });
  }
}
