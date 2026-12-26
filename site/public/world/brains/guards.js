// Fighters patrol by day and hunt at night, with a sword, a bow or big stone fists. Also the bandits of the tower.
import { hostiles, nearestActor, showEmote } from '../actors/actors.js';
import { hurt } from '../actors/hurt.js';
import { faceTowards, stepTowards, walkTo } from '../actors/movement.js';
import { wait } from '../actors/story.js';
import { clock } from '../clock.js';
import { shoot } from '../effects/shots.js';
import { after } from '../effects/timers.js';
import { columnCenter } from '../grid.js';
import { randomBetween } from '../numbers.js';
import { isDangerous } from '../sky/time.js';

const SIGHT = 260;
const CHASE_BEYOND_PATROL = 60;
const AIMING_ARM = -1.55;
const AIMING_TILT = 1.5;

const CLOSE_COMBAT = { reach: 20, attack: strikeBlow };
const BOW_COMBAT = { reach: 130, attack: shootMonster, aim: aimBow, lower: lowerBow };

export function* guardBrain(guard, from, to, weapon = 'sword') {
  const combat = weapon === 'bow' ? BOW_COMBAT : CLOSE_COMBAT;
  let goal = randomBetween(from, to);
  let secondsToAttack = 0;
  let secondsToRest = 0;

  for (;;) {
    secondsToAttack -= clock.frameSeconds;
    const monster = monsterNearPatrol(guard, from, to);
    if (!monster) {
      combat.lower?.(guard);
      if (secondsToRest > 0) {
        secondsToRest -= clock.frameSeconds;
      } else if (stepTowards(guard, goal)) {
        goal = randomBetween(from, to);
        secondsToRest = randomBetween(1, 4);
      }
    } else if (Math.abs(monster.x - guard.x) > combat.reach) {
      stepTowards(guard, monster.x, guard.speed * 1.3);
    } else {
      faceTowards(guard, monster.x);
      combat.aim?.(guard);
      if (secondsToAttack <= 0) secondsToAttack = combat.attack(guard, monster);
    }
    yield;
  }
}

function monsterNearPatrol(guard, from, to) {
  if (!isDangerous()) return null;
  const monster = nearestActor(guard, hostiles, SIGHT);
  const isNearPatrol = monster && monster.x > from - CHASE_BEYOND_PATROL && monster.x < to + CHASE_BEYOND_PATROL;
  return isNearPatrol ? monster : null;
}

// Both attacks give the seconds until the next one.
function strikeBlow(guard, monster) {
  guard.arm = -2.5;
  after(.14, () => {
    guard.arm = guard.baseArm;
    hurt(monster, 1, guard.facing);
  });
  return .75;
}

function shootMonster(guard, monster) {
  shoot(guard, monster.x, monster.y - 20, { target: monster });
  return 1.1;
}

function aimBow(archer) {
  archer.arm = AIMING_ARM;
  archer.itemTilt = AIMING_TILT;
}

function lowerBow(archer) {
  archer.arm = 0;
  archer.itemTilt = archer.baseItemTilt;
}

export function* targetPractice(archer, hayX) {
  for (;;) {
    yield* walkTo(archer, hayX - randomBetween(70, 110));
    archer.facing = 1;
    aimBow(archer);
    for (let arrow = 0; arrow < 3; arrow++) {
      yield* wait(1.1);
      shoot(archer, hayX, archer.y - 22);
      yield* wait(.9);
    }
    lowerBow(archer);
    yield* walkTo(archer, columnCenter(randomBetween(84, 88)));
    yield* wait(randomBetween(2, 5));
  }
}

export function* lookout(bandit) {
  for (;;) {
    yield* walkTo(bandit, columnCenter(randomBetween(87, 93)));
    bandit.headTilt = -.2;
    yield* wait(randomBetween(2, 4));
    bandit.headTilt = 0;
    if (Math.random() < .4) showEmote(bandit, 'ask', 1.3);
  }
}
