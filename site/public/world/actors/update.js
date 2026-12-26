// Moves everybody one frame: first the directors, who give scenes to several actors, then each actor's own brain.
import { actors } from './actors.js';
import { followSurface } from './movement.js';

const HEAD_DOWN_TO_GRAZE = 1.05;

export const directors = [];

export function updateActors(seconds) {
  for (const actor of actors) actor.moving = false;
  for (const director of directors) director.next();
  for (const actor of actors) updateActor(actor, seconds);
}

function updateActor(actor, seconds) {
  if (actor.brain && !actor.held) actor.brain.next();
  easePose(actor, seconds);
  followSurface(actor, seconds);
  if (actor.emote && (actor.emote.secondsLeft -= seconds) <= 0) actor.emote = null;
}

// Arms, legs and head move towards the wanted pose instead of jumping to it.
function easePose(actor, seconds) {
  const armEase = Math.min(1, seconds * 20);
  actor.armShown += ((actor.arm || 0) - actor.armShown) * armEase;
  actor.farArmShown += ((actor.farArm ?? actor.arm ?? 0) - actor.farArmShown) * armEase;
  actor.walkAmount += ((actor.moving ? 1 : 0) - actor.walkAmount) * Math.min(1, seconds * 9);
  if (actor.grazing === undefined) return;
  const wantedTilt = actor.grazing ? HEAD_DOWN_TO_GRAZE : 0;
  actor.headTilt += (wantedTilt - actor.headTilt) * Math.min(1, seconds * 5);
}
