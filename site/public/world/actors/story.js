// The building blocks of stories. A story is a generator that runs one frame at a time.
// Rule that keeps animation sane: one thing drives a character at a time. A scene "holds" its
// cast, which pauses their own brains, and "release" returns them to a neutral pose.
import { clock } from '../clock.js';

export function* wait(seconds) {
  let secondsLeft = seconds;
  while ((secondsLeft -= clock.frameSeconds) > 0) yield;
}

// Runs several stories at once, until all have ended.
export function* together(...stories) {
  let running = stories;
  while (running.length) {
    running = running.filter(story => !story.next().done);
    if (running.length) yield;
  }
}

export function* scene(cast, story) {
  for (const actor of cast) actor.held = true;
  yield* story;
  for (const actor of cast) release(actor);
}

function release(actor) {
  actor.held = false;
  actor.arm = actor.baseArm;
  actor.farArm = actor.baseFarArm;
  actor.headTilt = 0;
  actor.item = actor.baseItem;
  actor.itemTilt = actor.baseItemTilt;
}

export function freeActors(actors) {
  return actors.filter(actor => !actor.held && !actor.hidden);
}

export function* swingArm(actor, seconds, angle, speed) {
  let secondsLeft = seconds;
  while ((secondsLeft -= clock.frameSeconds) > 0) {
    actor.arm = angle + Math.sin((seconds - secondsLeft) * speed) * .75;
    yield;
  }
  actor.arm = actor.baseArm;
}
