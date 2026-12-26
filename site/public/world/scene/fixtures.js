// Local acceptance fixtures use the real movement and rendering; no product controls.
// Browser checks call them by these names, as `panelWorld`, on this computer only.
import { actors, addActor, hostiles, removeActor, targets } from '../actors/actors.js';
import { followSurface, walkTo } from '../actors/movement.js';
import { villagers } from '../cast.js';
import { kinds } from '../characters/kinds.js';
import { heldItemTip } from '../characters/person-drawing.js';
import { clock } from '../clock.js';
import { bolts, strike } from '../effects/lightning.js';
import { BLOCK_SIZE, SEA_ROW, WORLD_WIDTH, columnCenter, rowTop } from '../grid.js';
import { surfaceAt } from '../land/terrain.js';
import { nether } from '../nether/stage.js';
import { wrap } from '../numbers.js';
import { pets } from '../people/roster.js';
import { landTop, view } from '../view.js';

// Older browser checks still ask for the creeper by its first name.
const OLD_KIND_NAMES = { keg: 'creeper' };
const WATER_COLUMNS = { wide: [97, 119], narrow: [58, 62] };
const POSED_ITEMS = ['hammer', 'pick', 'hoe', 'sword', 'rod', 'spear', 'bow'];
const ITEM_POSES = { rod: { itemTilt: 2.1, arm: -1.2 }, bow: { itemTilt: 1.5, arm: -1.55 } };
const USUAL_POSE = { itemTilt: 1.1, arm: 0 };
const LINEUP = ['creeper', 'shade', 'tusker', 'guardian', 'bandit', 'smith', 'baker', 'weaver', 'farmer'];

export function installFixtures() {
  globalThis.panelWorld = {
    cameraX: () => view.left * view.scale,
    waterCheck,
    poses: () => POSED_ITEMS.flatMap((item, i) => [1, -1].map((facing, j) => poseWithItem(item, i, facing, j))),
    swimmers: () => ['builder', 'cow'].map(swimmer),
    fishing,
    setPan: column => {
      view.left = column * BLOCK_SIZE;
    },
    lineup: () => LINEUP.forEach((kindName, i) => addHeld(kindName, 240 + i * 42)),
    skinned: () => actors.filter(actor => actor.player).map(describePlayer),
    pets: () => pets.map(describePet),
    nether: () => nether.creatures.filter(creature => !creature.kind).map(describeNetherVisitor),
    setPose,
    hostiles: () => hostiles.filter(actor => !actor.hidden).length,
    strong: () => hostiles.filter(actor => !actor.hidden && actor.strong).length,
    strike: () => {
      strike();
      return bolts.length;
    },
    folkOut: () => villagers.filter(actor => !actor.hidden).length,
  };
}

function addHeld(kindName, distanceFromLeft, extra) {
  return addActor(kindName, wrap(view.left + distanceFromLeft, WORLD_WIDTH), { held: true, ...extra });
}

// Lets one actor walk through water and tells what happened on the way.
function waterCheck(kindName, facing, isNarrow = false) {
  const secondsBefore = clock.frameSeconds;
  const columns = WATER_COLUMNS[isNarrow ? 'narrow' : 'wide'];
  const [start, end] = facing > 0 ? columns : [...columns].reverse();
  const extra = { held: true, facing, speed: 48 };
  const actor = addActor(OLD_KIND_NAMES[kindName] ?? kindName, columnCenter(start), extra);
  try {
    clock.frameSeconds = 1 / 60;
    const result = crossWater(actor, columnCenter(end));
    for (let i = 0; i < 120; i++) followSurface(actor, clock.frameSeconds);
    result.dryAgain = !actor.swimming && !actor.jumpY && Math.abs(actor.y - surfaceAt(actor.x).y) < .1;
    return result;
  } finally {
    clock.frameSeconds = secondsBefore;
    removeActor(actor);
  }
}

function crossWater(actor, goal) {
  const walk = walkTo(actor, goal);
  const result = { swam: false, hopped: false, submerged: false, arrived: false, dryAgain: false };
  for (let i = 0; i < 1800; i++) {
    actor.moving = false;
    const { done } = walk.next();
    followSurface(actor, clock.frameSeconds);
    result.swam ||= actor.swimming;
    result.hopped ||= actor.jumpY < -6;
    result.submerged ||= actor.swimming && actor.y > actor.waterY + 3;
    if (!done) continue;
    result.arrived = Math.abs(actor.x - goal) < 2;
    break;
  }
  return result;
}

function poseWithItem(item, place, facing, height) {
  const actor = addHeld(item === 'rod' ? 'fisherman' : 'builder', 180 + place * 65, {
    facing,
    item,
    ...ITEM_POSES[item] ?? USUAL_POSE,
    floor: rowTop(6) - height * 50,
  });
  actor.armShown = actor.arm;
  actor.farArmShown = actor.arm;
  actor.name = item;
  return { item, dir: facing, forward: (heldItemTip(actor).x - actor.x) * facing };
}

function swimmer(kind, i) {
  const actor = addActor(kind, columnCenter(104 + i * 3), { held: true, facing: 1 });
  for (let frame = 0; frame < 120; frame++) followSurface(actor, 1 / 60);
  return { kind, swimming: actor.swimming };
}

function fishing() {
  const angler = actors.find(actor => actor.kind === kinds.fisherman);
  return {
    dry: !surfaceAt(angler.x).water,
    waterScreenY: view.stage.getBoundingClientRect().top + landTop() + rowTop(SEA_ROW) * view.scale,
    tip: heldItemTip(angler),
  };
}

function describePlayer(actor) {
  return { name: actor.name, col: actor.x / BLOCK_SIZE, ghost: !!actor.ghost, target: targets.includes(actor) };
}

function describePet({ type, actor }) {
  return { type, pose: actor.pose ?? null, ghost: !!actor.ghost, owner: actor.ownerActor?.name ?? null };
}

function describeNetherVisitor({ person }) {
  return { name: person?.name ?? null, ghost: person ? !person.online : false };
}

function setPose(pose) {
  pets.forEach(({ actor }, i) => {
    actor.brain = null;
    actor.pose = pose;
    actor.x = wrap(view.left + 300 + i * 40, WORLD_WIDTH);
  });
}
