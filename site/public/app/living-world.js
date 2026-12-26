// Feeds the drawn landscape behind the page (world.js): the time and state of the server, its players and their pets.
// The landscape is decoration: without it the panel still works.
import { owner } from '../model.js';
import { known } from '../skins.js';
import {
  controls, currentState, exampleMode, friends,
  manage, playersOnline, readings,
} from './state.js';

const CHECK_EVERY_MS = 15000;
const ASK_AGAIN_MS = 600000;
const ASK_AGAIN_WHEN_MISSING_MS = 14000;

// How far the shoreline sits below the top of the ground.
const SHORELINE = 58;
// Leave the overview's lower shoreline clear of the opaque content foreground.
const OVERVIEW_SHORELINE = 48;

let world = null;
let askedAt = 0;
let isAsking = false;
let hasNoPlayers = false;
let hasNoPets = false;

export function startWorld(module) {
  if (!module.start()) return;
  world = module;
  feedWorld(null);
  loadPeople();
}

export function syncWorld(route) {
  const html = document.documentElement;
  html.dataset.sky = skyName();
  html.dataset.page = route.page;
  html.dataset.section = route.section || '';
  html.style.setProperty('--world-h', worldHeight(route));
  world?.setOnline(playersOnline());
  world?.sync();
}

function skyName() {
  if (exampleMode) return readings.scenario;
  return readings.snapshot ? currentState().id : 'pending';
}

function worldHeight(route) {
  const ground = document.querySelector('.ground');
  if (!ground) return '100vh';
  const shoreline = route.section === 'overview' ? OVERVIEW_SHORELINE : SHORELINE;
  return `${distanceFromTop(ground) + shoreline}px`;
}

// Layout offsets exclude the temporary page-entrance translation.
function distanceFromTop(element) {
  let distance = 0;
  for (let node = element; node; node = node.offsetParent) distance += node.offsetTop;
  return distance;
}

function feedWorld(pets) {
  if (!world) return;
  const ownerFirst = known().sort((a, b) => (b.name === owner.name) - (a.name === owner.name));
  world.setPeople(ownerFirst.map(({ name, skin }) => ({ name, skin })));
  if (pets) world.setPets(pets);
  world.setOnline(playersOnline());
}

// Players who have joined and their pets. Owner session only; read again every 10 minutes.
async function loadPeople() {
  if (isAsking || !isAllowedToAsk()) return;
  isAsking = true;
  try {
    const result = await manage.people();
    hasNoPlayers = !result.players;
    hasNoPets = !result.pets;
    feedWorld(result.pets);
  } catch {
    hasNoPlayers = true; /* decoration only: the panel works without it */
  } finally {
    askedAt = Date.now();
    isAsking = false;
  }
}

function isAllowedToAsk() {
  if (exampleMode) return true;
  // The friends' site first has to know who is asking.
  return Boolean(friends ? friends.ready() : controls.token());
}

export function loadPeopleOnce() {
  if (!askedAt && (friends || controls.token())) loadPeople();
}

export function keepPeopleFresh() {
  setInterval(() => {
    const askAgainAfter = isPeopleMissing() ? ASK_AGAIN_WHEN_MISSING_MS : ASK_AGAIN_MS;
    if (!document.hidden && Date.now() - askedAt > askAgainAfter) loadPeople();
  }, CHECK_EVERY_MS);
}

// A missing answer is asked for again soon; visitors may not see pets, so for them that is no gap.
function isPeopleMissing() {
  const maySeePets = !friends || Boolean(friends.me());
  return hasNoPlayers || (hasNoPets && maySeePets);
}
