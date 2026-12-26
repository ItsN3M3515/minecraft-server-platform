// Everybody in the scene: the list of actors, how one is made, and the lists of who fights whom.
import { kinds } from '../characters/kinds.js';
import { columnAt, rowTop } from '../grid.js';
import { groundRow } from '../land/terrain.js';

export const actors = [];
export const hostiles = [];
// Whom the hostile mobs chase.
export const targets = [];

// `extra` replaces or adds fields: speed, item, arm, floor (a fixed height, for those not walking on the land)...
export function addActor(kindName, x, extra = {}) {
  const actor = {
    kind: kinds[kindName],
    x,
    y: 0,
    jumpY: 0,
    fallSpeed: 0,
    facing: Math.random() < .5 ? -1 : 1,        // 1 is right and -1 is left
    stride: 0,
    walkAmount: 0,
    moving: false,
    speed: 26,
    arm: 0,
    armShown: 0,
    farArmShown: 0,
    headTilt: 0,
    swimming: false,
    waterHop: null,
    hidden: false,
    held: false,
    emote: null,
    ...extra,
  };
  actor.baseItem = actor.item ?? null;
  actor.baseItemTilt = actor.itemTilt;
  actor.baseArm = actor.arm;
  actor.baseFarArm = actor.farArm;
  actor.y = actor.floor ?? rowTop(groundRow(columnAt(x)));
  actors.push(actor);
  return actor;
}

export function removeActor(actor) {
  const index = actors.indexOf(actor);
  if (index >= 0) actors.splice(index, 1);
}

export function showEmote(actor, name, seconds = 1.8) {
  actor.emote = { name, secondsLeft: seconds, seconds };
}

export function nearestActor(actor, candidates, range) {
  let nearest = null;
  let shortest = range;
  for (const other of candidates) {
    if (other.hidden || other === actor) continue;
    const distance = Math.abs(other.x - actor.x);
    if (distance >= shortest) continue;
    shortest = distance;
    nearest = other;
  }
  return nearest;
}
