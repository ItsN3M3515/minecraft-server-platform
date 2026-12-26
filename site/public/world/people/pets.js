// The players' pets. Shown in both views beside their owner, never grey.
import { addActor, removeActor } from '../actors/actors.js';
import { hopper, roamer } from '../brains/animals.js';
import { columnCenter } from '../grid.js';
import { refreshNether } from '../nether/nether.js';
import { randomBetween } from '../numbers.js';
import { catBrain, dogBrain } from './pet-brains.js';
import { DYES, petKind } from './pet-kinds.js';
import { nameKey, people, pets } from './roster.js';

const MOST_PETS = 40;
const LONGEST_NAME = 24;
const HOME_WITHOUT_OWNER = [34, 44];
const SPEEDS = { cat: 20, wolf: 34 };
const USUAL_SPEED = 18;
const BRAINS = { cat: catBrain, wolf: dogBrain, parrot: hopper };

let shownPets = '';

// list: [{ type, place, owner, ownerName, variant, name, sitting, baby, collar }].
// A refresh with the same pets changes nothing; a different list replaces the old pets, so nobody is shown twice.
export function setPets(list = []) {
  const newPets = (Array.isArray(list) ? list : [])
    .filter(pet => pet && typeof pet.type === 'string')
    .slice(0, MOST_PETS);
  const description = JSON.stringify(newPets.map(describePet));
  if (description === shownPets) return;
  shownPets = description;

  for (const { actor } of pets) {
    removeActor(actor);
    removeActor(actor.creeper);
  }
  pets.length = 0;
  for (const pet of newPets) pets.push(placePet(pet));
  refreshNether();
}

function describePet(pet) {
  return [pet.type, pet.owner, pet.variant, pet.name, !!pet.sitting, !!pet.baby, pet.collar];
}

function placePet(pet) {
  const ownerKey = typeof pet.ownerName === 'string' ? nameKey(pet.ownerName) : null;
  const owner = ownerKey && people.get(ownerKey);
  const [fromColumn, toColumn] = owner ? owner.home : HOME_WITHOUT_OWNER;
  const kindName = petKind(pet);
  const actor = addActor(kindName, columnCenter(randomBetween(fromColumn, toColumn)), {
    speed: SPEEDS[pet.type] ?? USUAL_SPEED,
    sitting: !!pet.sitting,
    baby: !!pet.baby,
    collar: Number.isInteger(pet.collar) ? DYES[pet.collar] ?? null : null,
    name: typeof pet.name === 'string' && pet.name ? pet.name.slice(0, LONGEST_NAME) : null,
  });
  actor.ownerActor = owner?.actor ?? null;
  if (pet.type === 'cat') actor.creeper = addActor('creeper', actor.x, { speed: 20, hidden: true });
  const brain = BRAINS[pet.type] || roamer;
  actor.brain = brain(actor, columnCenter(fromColumn), columnCenter(toColumn));
  return { actor, ownerKey, type: pet.type };
}
