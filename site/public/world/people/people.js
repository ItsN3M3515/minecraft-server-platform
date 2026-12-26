/* Real people: every player who has joined the server, and the pets they tamed.
   Online players patrol with a sword and hostile mobs chase them. Offline players are drawn grey and stroll slowly;
   mobs ignore them. Pets are never grey. Everything here is still drawn in code, except a player's own skin. */
import { addActor, targets } from '../actors/actors.js';
import { walkTo } from '../actors/movement.js';
import { wait } from '../actors/story.js';
import { guardBrain } from '../brains/guards.js';
import { kinds } from '../characters/kinds.js';
import { columnCenter } from '../grid.js';
import { refreshNether } from '../nether/nether.js';
import { randomBetween } from '../numbers.js';
import { greyCopy, greyKind } from './grey.js';
import { kindFromName, tinyFigure } from './named-look.js';
import { nameKey, people, pets } from './roster.js';
import { kindFromSkin, tinyFigureFromSkin } from './skin.js';

const MOST_PEOPLE = 40;
const VALID_NAME = /^[A-Za-z0-9_]{1,16}$/;
const OWNER_COLUMN = 78;
// Between which columns each person stays, in the order they are added.
const HOMES = [
  [60, 92], [4, 38], [130, 165], [218, 236], [246, 286], [350, 396], [430, 466], [296, 338], [40, 58],
];

// Null until the page has told who is online.
let onlineNames = null;

// list: [{ name, skin (image URL or null) }], first entry is the owner. Unknown names are added; nobody is removed
// during a visit.
export function setPeople(list = []) {
  for (const entry of Array.isArray(list) ? list : []) {
    const name = validName(entry);
    if (!name || people.has(nameKey(name)) || people.size >= MOST_PEOPLE) continue;
    const person = newPerson(name);
    people.set(nameKey(name), person);
    if (typeof entry.skin === 'string' && entry.skin) loadSkin(person, entry.skin);
    else placeWithoutSkin(person);
  }
}

// names: the players online right now, or null for an unconfirmed roster. Only confirmed players hunt.
export function setOnline(names) {
  onlineNames = new Set((Array.isArray(names) ? names : []).map(nameKey));
  for (const [key, person] of people) {
    const online = onlineNames.has(key);
    if (online === person.online) continue;
    person.online = online;
    applyOnline(person);
  }
}

// Kept for older callers: one named player with a skin.
export function addSkinnedPlayer(name, url) {
  setPeople([{ name, skin: url }]);
}

function validName(entry) {
  return typeof entry?.name === 'string' && VALID_NAME.test(entry.name) ? entry.name : null;
}

function newPerson(name) {
  const slot = people.size;
  return {
    name,
    kindName: `player:${nameKey(name)}`,
    slot,
    home: HOMES[slot % HOMES.length],
    online: onlineNames?.has(nameKey(name)) ?? false,
    actor: null,
    figure: null,
  };
}

function loadSkin(person, url) {
  const image = new Image();
  image.onload = () => {
    try {
      placePerson(person, kindFromSkin(image), tinyFigureFromSkin(image));
    } catch {
      placeWithoutSkin(person);
    }
  };
  image.onerror = () => placeWithoutSkin(person);
  image.src = url;
}

function placeWithoutSkin(person) {
  const kind = kindFromName(person.name);
  placePerson(person, kind, tinyFigure(kind));
}

function placePerson(person, kind, figure) {
  person.kind = kind;
  person.greyKind = greyKind(kind);
  kinds[person.kindName] = kind;
  const column = person.slot === 0 ? OWNER_COLUMN : randomBetween(...person.home);
  person.actor = addActor(person.kindName, columnCenter(column), { name: person.name, speed: 30, player: true });
  person.figure = figure;
  person.greyFigure = greyCopy(figure);
  applyOnline(person);
  for (const pet of pets) {
    if (pet.ownerKey === nameKey(person.name)) pet.actor.ownerActor = person.actor;
  }
  refreshNether();
}

function applyOnline(person) {
  const { actor, online } = person;
  if (!actor) return;
  actor.kind = online ? person.kind : person.greyKind;
  actor.ghost = !online;
  if (online) startPatrol(actor, person.home);
  else startStroll(actor, person.home);
}

function startPatrol(actor, [fromColumn, toColumn]) {
  if (!targets.includes(actor)) targets.push(actor);
  actor.item = actor.baseItem = 'sword';
  actor.itemTilt = actor.baseItemTilt = 1.1;
  actor.speed = 30;
  actor.brain = guardBrain(actor, columnCenter(fromColumn), columnCenter(toColumn));
}

function startStroll(actor, [fromColumn, toColumn]) {
  const target = targets.indexOf(actor);
  if (target >= 0) targets.splice(target, 1);
  actor.item = actor.baseItem = null;
  actor.speed = 14;
  actor.brain = stroll(actor, columnCenter(fromColumn), columnCenter(toColumn));
}

function* stroll(actor, from, to) {
  for (;;) {
    yield* walkTo(actor, randomBetween(from, to));
    yield* wait(randomBetween(3, 9));
  }
}
