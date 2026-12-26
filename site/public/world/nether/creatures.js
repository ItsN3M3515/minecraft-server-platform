/* Who is in the Nether, and where. `way` is how a creature moves: 'walk', 'blink' (walks and teleports), 'bridge',
   'wade' (through the lava), 'hop' or 'hover'. */
import { nameKey, people, pets } from '../people/roster.js';
import { tinyPet } from '../people/tiny-pet.js';
import { pickRandom, randomBetween } from '../numbers.js';
import {
  BASALT_DELTAS, CRIMSON_FOREST, LAVA_GAPS, SOUL_VALLEY, WARPED_FOREST, WASTES,
} from './biomes.js';
import { CREATURE_PICTURES } from './creature-pictures.js';
import { biomeSpan, groundAt, nether } from './stage.js';

const GHAST_PLACES = [.17, .52, .82];
const BLAZES = 4;
// The owner stands at the portal. The others take turns in the other regions.
const OWNER_PLACE = .86;
const OTHER_BIOMES = [WASTES, CRIMSON_FOREST, BASALT_DELTAS, SOUL_VALLEY];
const PET_GAP = 12;

export function placeCreatures() {
  const { width, bridge } = nether;
  nether.creatures = [];
  addGroup('zombiePiglin', 'walk', biomeSpan(WASTES), 3);
  addGroup('hoglin', 'walk', biomeSpan(CRIMSON_FOREST), 2);
  addGroup('piglin', 'walk', biomeSpan(CRIMSON_FOREST), 2);
  addGroup('piglin', 'walk', [width * .1 - 30, width * .1 + 30], 3);
  addGroup('enderman', 'blink', biomeSpan(SOUL_VALLEY), 1);
  addGroup('zombiePiglin', 'walk', biomeSpan(SOUL_VALLEY), 2);
  addGroup('magma', 'hop', biomeSpan(BASALT_DELTAS), 4);
  addGroup('piglin', 'walk', [width * .655 - 30, width * .655 + 30], 2);
  addGroup('enderman', 'blink', biomeSpan(WARPED_FOREST), 3);
  addGroup('wither', 'bridge', [bridge.left, bridge.right], 3);
  for (const gap of LAVA_GAPS) addGroup('strider', 'wade', [width * (gap - .03), width * (gap + .03)], 2);
  addBlazes();
  addGhasts();
  addPets(addPeople());
}

function addGroup(kind, way, [left, right], count) {
  for (let i = 0; i < count; i++) {
    const x = randomBetween(left, right);
    nether.creatures.push({
      kind,
      pictures: CREATURE_PICTURES[kind],
      way,
      x,
      y: startHeight(way, x),
      left,
      right,
      facing: pickRandom([-1, 1]),
      speed: randomBetween(5, 9),
      seconds: randomBetween(0, 6),
      pause: randomBetween(0, 2),
      hopHeight: 0,
      hopSpeed: 0,
      secondsToHop: randomBetween(0, 2),
      secondsToTeleport: randomBetween(3, 9),
    });
  }
}

function startHeight(way, x) {
  if (way === 'bridge') return nether.bridge.y;
  return way === 'wade' ? nether.seaTop : groundAt(x);
}

function addBlazes() {
  const { width, bridge } = nether;
  for (let i = 0; i < BLAZES; i++) {
    addHovering('blaze', {
      centerX: bridge.center + (i - 1.5) * width * .05,
      centerY: bridge.y - 44 - i % 2 * 12,
      reachX: 10 + i * 3,
      reachY: 6,
      paceX: .6 + i * .12,
      paceY: 1.3,
    });
  }
}

function addGhasts() {
  for (const place of GHAST_PLACES) {
    const ghast = addHovering('ghast', {
      centerX: nether.width * place,
      centerY: nether.top + 30 + randomBetween(0, 24),
      reachX: nether.width * .05,
      reachY: 8,
      paceX: .22,
      paceY: .5,
    });
    ghast.secondsToFireball = randomBetween(3, 8);
  }
}

function addHovering(kind, flight) {
  const creature = {
    kind,
    pictures: CREATURE_PICTURES[kind],
    way: 'hover',
    ...flight,
    x: 0,
    y: 0,
    facing: 1,
    seconds: randomBetween(0, 6),
  };
  nether.creatures.push(creature);
  return creature;
}

// Real players, spread over the five regions. Gives them by name, so their pets can stand beside them.
function addPeople() {
  const placed = new Map();
  for (const person of people.values()) {
    if (!person.figure) continue;
    const [left, right, x] = placeForPerson(person.slot);
    if (groundAt(x) >= nether.seaTop) continue;
    const creature = {
      person,
      way: 'walk',
      x,
      y: groundAt(x),
      left,
      right,
      facing: 1,
      speed: 7,
      seconds: 0,
      pause: 1,
      hopHeight: 0,
    };
    nether.creatures.push(creature);
    placed.set(nameKey(person.name), creature);
  }
  return placed;
}

function placeForPerson(slot) {
  if (slot === 0) {
    const [left, right] = biomeSpan(WARPED_FOREST);
    return [left, Math.min(right, nether.width * .9), nether.width * OWNER_PLACE];
  }
  const [left, right] = biomeSpan(OTHER_BIOMES[(slot - 1) % OTHER_BIOMES.length]);
  return [left, right, randomBetween(left, right)];
}

function addPets(placedPeople) {
  const taken = [...placedPeople.values()].map(creature => creature.x);
  for (const pet of pets) {
    const owner = placedPeople.get(pet.ownerKey);
    const [left, right] = owner ? [owner.left, owner.right] : biomeSpan(SOUL_VALLEY);
    const x = freeSpotNear(owner?.x ?? (left + right) / 2, left, right, taken);
    taken.push(x);
    if (groundAt(x) < nether.seaTop) addPet(pet, x, left, right);
  }
}

function addPet({ actor, type }, x, left, right) {
  const figure = tinyPet(actor.kind, type);
  nether.creatures.push({
    pictures: [figure, figure],
    way: 'walk',
    x,
    y: groundAt(x),
    left: Math.min(left, x - 4),
    right: Math.max(right, x + 4),
    facing: 1,
    speed: actor.sitting ? 0 : 9,
    seconds: randomBetween(0, 6),
    pause: actor.sitting ? Infinity : randomBetween(0, 2),
    hopHeight: 0,
  });
}

// Finds dry ground near the owner, including the wider shore outside the walk range. Room around it comes first.
function freeSpotNear(middle, left, right, taken) {
  const shore = nether.width * .045;
  const end = Math.min(nether.width - 6, right + shore);
  const spots = [];
  for (let x = Math.max(6, left - shore); x <= end; x += 2) {
    if (!isDry(x) || !isDry(x - 3) || !isDry(x + 3)) continue;
    spots.push({ x, gap: Math.min(PET_GAP, ...taken.map(other => Math.abs(other - x))) });
  }
  spots.sort((a, b) => b.gap - a.gap || Math.abs(a.x - middle) - Math.abs(b.x - middle));
  return spots[0]?.x ?? middle;
}

function isDry(x) {
  return groundAt(x) < nether.seaTop;
}
