// How the players' cats and dogs spend their day.
import { showEmote } from '../actors/actors.js';
import { faceTowards, stepTowards, walkTo } from '../actors/movement.js';
import { wait } from '../actors/story.js';
import { clock } from '../clock.js';
import { puff } from '../effects/particles.js';
import { after } from '../effects/timers.js';
import { randomBetween } from '../numbers.js';

const GAP_TO_OWNER = 24;

// A cat stretches, naps with a Z, sits, wanders, and now and then a creeper sneaks up and is scared away.
export function* catBrain(cat, from, to) {
  for (;;) {
    settle(cat);
    yield* catActivity(cat, from, to);
    settle(cat);
    yield* wait(randomBetween(.6, 2));
  }
}

function settle(cat) {
  cat.pose = cat.sitting ? 'sit' : null;
}

function* catActivity(cat, from, to) {
  const roll = Math.random();
  if (!cat.sitting && roll < .3) {
    yield* walkTo(cat, randomBetween(from, to), cat.speed * .7);
  } else if (roll < .5) {
    cat.pose = 'stretch';
    cat.headTilt = .25;
    yield* wait(randomBetween(1.4, 2.2));
    cat.headTilt = 0;
  } else if (roll < .75) {
    yield* nap(cat, randomBetween(7, 14));
  } else if (roll < .85 && cat.creeper) {
    yield* scareCreeper(cat, cat.creeper);
  } else {
    cat.pose = 'sit';
    yield* wait(randomBetween(2, 5));
    if (Math.random() < .4) showEmote(cat, 'heart', 1.2);
  }
}

function* nap(pet, seconds) {
  pet.pose = 'sleep';
  let secondsLeft = seconds;
  while ((secondsLeft -= clock.frameSeconds) > 0) {
    if (!pet.emote) showEmote(pet, 'sleep', 1.6);
    yield;
  }
}

function* scareCreeper(cat, creeper) {
  const side = Math.random() < .5 ? -1 : 1;
  creeper.x = cat.x + side * 120;
  creeper.hidden = false;
  puff(creeper.x, creeper.y);
  yield* walkTo(creeper, cat.x + side * 34, 20);

  cat.pose = null;
  cat.facing = side;
  cat.fallSpeed = -130;
  cat.headTilt = -.2;
  showEmote(cat, 'anger', 1.4);
  showEmote(creeper, 'alert', 1.4);
  yield* wait(.8);
  cat.headTilt = 0;

  yield* walkTo(creeper, cat.x + side * 220, 74);
  puff(creeper.x, creeper.y);
  creeper.hidden = true;
}

// A dog runs about and barks; when its owner is online it follows them. A sitting dog stays put, barks and stretches.
export function* dogBrain(dog, from, to) {
  for (;;) {
    const owner = visibleOwner(dog);
    if (dog.sitting) yield* stayPut(dog);
    else if (owner) yield* followOwner(dog, owner);
    else yield* runAbout(dog, from, to);
  }
}

function visibleOwner({ ownerActor }) {
  return ownerActor && !ownerActor.ghost && !ownerActor.hidden ? ownerActor : null;
}

function* stayPut(dog) {
  dog.pose = 'sit';
  yield* wait(randomBetween(2, 5));
  const roll = Math.random();
  if (roll < .45) {
    bark(dog);
    yield* wait(.6);
  } else if (roll < .65) {
    dog.pose = 'stretch';
    yield* wait(1.5);
  } else if (roll < .8) {
    yield* nap(dog, randomBetween(5, 9));
  }
}

function* followOwner(dog, owner) {
  let secondsLeft = randomBetween(8, 16);
  while ((secondsLeft -= clock.frameSeconds) > 0) {
    dog.pose = null;
    if (Math.abs(owner.x - dog.x) > GAP_TO_OWNER + 8) {
      stepTowards(dog, owner.x - owner.facing * GAP_TO_OWNER, dog.speed * 1.2);
    } else {
      faceTowards(dog, owner.x);
      if (Math.random() < clock.frameSeconds * .25) bark(dog);
    }
    yield;
  }
}

function* runAbout(dog, from, to) {
  dog.pose = null;
  yield* walkTo(dog, randomBetween(from, to), dog.speed * 1.5);
  if (Math.random() < .6) {
    bark(dog);
    yield* wait(.5);
    if (Math.random() < .5) bark(dog);
  }
  if (Math.random() < .3) {
    dog.pose = 'sit';
    yield* wait(randomBetween(2, 4));
  } else {
    yield* wait(randomBetween(.5, 1.5));
  }
}

function bark(dog) {
  dog.pose = null;
  dog.fallSpeed = -70;
  dog.headTilt = -.35;
  showEmote(dog, 'bark', .9);
  after(.35, () => {
    dog.headTilt = 0;
  });
}
