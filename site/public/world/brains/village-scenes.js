// Small scenes in the village by day: a chat, a flower, a raid, and a creeper that is afraid of the cat.
import { showEmote } from '../actors/actors.js';
import { hurt } from '../actors/hurt.js';
import { walkTo } from '../actors/movement.js';
import { freeActors, scene, together, wait } from '../actors/story.js';
import { puff } from '../effects/particles.js';
import { after } from '../effects/timers.js';
import { columnCenter } from '../grid.js';
import { pickRandom, randomBetween } from '../numbers.js';
import { isDangerous } from '../sky/time.js';

const RAIDER_HEALTH = 3;

// Picks the next scene. Whoever is already in a scene is left alone.
export function* villageDirector({ villagers, guardian, raider, cat, creeper }) {
  for (;;) {
    yield* wait(randomBetween(4, 9));
    if (isDangerous()) continue;

    const free = freeActors(villagers);
    const roll = Math.random();
    if (roll < .4 && free.length >= 2) {
      const pair = free.slice(0, 2);
      yield* scene(pair, chat(...pair, columnCenter(60) + randomBetween(-40, 40)));
    } else if (roll < .65 && free.length && !guardian.held) {
      const friend = pickRandom(free);
      yield* scene([guardian, friend], giveFlower(guardian, friend));
    } else if (roll < .85 && !guardian.held) {
      yield* scene([guardian, raider], raid(guardian, raider));
    } else if (!cat.held) {
      yield* scene([cat, creeper], scareCreeper(cat, creeper));
    }
  }
}

function* chat(left, right, middle) {
  yield* together(walkTo(left, middle - 14), walkTo(right, middle + 14));
  left.facing = 1;
  right.facing = -1;
  for (let turn = 0; turn < 4; turn++) {
    const speaker = turn % 2 ? right : left;
    showEmote(speaker, pickRandom(['gem', 'note', 'ask']), 1.4);
    speaker.arm = -.5;
    yield* wait(1.5);
    speaker.arm = 0;
  }
  if (Math.random() >= .5) return;
  showEmote(left, 'heart');
  showEmote(right, 'heart');
  yield* wait(1.2);
}

function* giveFlower(guardian, friend) {
  yield* walkTo(guardian, friend.x - 22, 18);
  guardian.facing = 1;
  friend.facing = -1;
  guardian.item = 'flower';
  guardian.itemTilt = 1.3;
  guardian.arm = -1.3;
  yield* wait(1.2);
  showEmote(friend, 'heart', 2.4);
  friend.arm = -.8;
  yield* wait(2.6);
}

function* raid(guardian, raider) {
  sendRaider(raider, 88);
  showEmote(raider, 'anger', 2);
  yield* together(walkTo(raider, columnCenter(80), 34), walkTo(guardian, columnCenter(76), 30));
  guardian.facing = 1;
  raider.facing = -1;
  raider.arm = -1.5;
  showEmote(guardian, 'anger', 2);
  yield* wait(.8);

  for (let blow = 0; blow < 3 && !raider.hidden; blow++) {
    guardian.arm = -2.4;
    yield* wait(.28);
    guardian.arm = .3;
    hurt(raider, 1, 1);
    yield* wait(.5);
  }
  showEmote(guardian, 'gem', 1.6);
  after(14, () => sendRaider(raider, 92));
}

function sendRaider(raider, column) {
  raider.hidden = false;
  raider.x = columnCenter(column);
  raider.health = RAIDER_HEALTH;
}

function* scareCreeper(cat, creeper) {
  creeper.hidden = false;
  creeper.x = cat.x + 150;
  puff(creeper.x, creeper.y);
  yield* walkTo(creeper, cat.x + 72, 24);
  cat.facing = 1;
  cat.fallSpeed = -140;
  showEmote(cat, 'heart', 1.4);
  showEmote(creeper, 'alert', 1.4);
  yield* wait(.8);
  yield* walkTo(creeper, cat.x + 240, 78);
  puff(creeper.x, creeper.y);
  creeper.hidden = true;
}
