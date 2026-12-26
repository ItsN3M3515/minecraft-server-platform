// Who lives in the scene: every character, where it starts and which story it follows.
// The order matters twice: whoever is added later is drawn in front, and a monster picks the first of two equally near.
import { addActor, hostiles, targets } from './actors/actors.js';
import { directors } from './actors/update.js';
import { follower, grazer, hopper, pecker, roamer } from './brains/animals.js';
import { builderBrain } from './brains/builder.js';
import { chaseDirector } from './brains/creeper-chase.js';
import { guardBrain, lookout, targetPractice } from './brains/guards.js';
import { minerBrain } from './brains/miner.js';
import { monsterBrain } from './brains/monsters.js';
import {
  ROAD_START, lostTuskerBrain, seekerBrain, speedrunnerBrain, voyagerBrain,
} from './brains/travellers.js';
import { villageDirector } from './brains/village-scenes.js';
import { villagerBrain } from './brains/villagers.js';
import { anglerBrain, courierBrain, homesteaderBrain } from './brains/workers.js';
import { columnCenter, rowTop } from './grid.js';
import { PORTAL_CENTER, TOWER_TOP_ROW, houseDoors } from './land/buildings.js';
import { BUILDING_SITE } from './land/shape.js';
import { petKind } from './people/pet-kinds.js';
import { isFullMoon } from './sky/time.js';

const SWORD = { item: 'sword', itemTilt: 1.1 };
const BOW = { item: 'bow', itemTilt: 1.3 };
const RAISED_BOW = { item: 'bow', itemTilt: 1.5, arm: -1.55 };
const RAISED_ARMS = { arm: -1.4, farArm: -1.4 };
const FULL_HEALTH = 3;

export const villagers = [];

export function addCast() {
  addAnimals();
  const village = addVillage();
  addBandits();
  addVillageCat(village);
  const workers = addWorkers();
  const guards = addGuards();
  addPortalTravellers();
  const travellers = addRoadTravellers(village);
  targets.push(...workers, ...guards, ...travellers);
  addMonsters();
}

// Adds a character that stays between two columns.
function addBetween([fromColumn, toColumn], kind, startColumn, brain, extra) {
  const actor = addActor(kind, columnCenter(startColumn), extra);
  actor.brain = brain(actor, columnCenter(fromColumn), columnCenter(toColumn));
  return actor;
}

function addAnimals() {
  const addHerd = (kind, speed, startColumns, range, brain) => {
    for (const column of startColumns) addBetween(range, kind, column, brain, { speed });
  };
  const jumpyRoamer = (goat, from, to) => roamer(goat, from, to, .7);

  addHerd('cow', 14, [12, 22, 31], [6, 36], grazer);
  addHerd('sheep', 13, [17, 28], [8, 38], grazer);
  addHerd('hen', 16, [120, 123, 125], [119, 127], pecker);
  addHerd('wolf', 30, [244, 250, 258], [240, 286], roamer);
  addHerd('fox', 28, [264, 276], [240, 286], roamer);
  addHerd('rabbit', 34, [248, 268, 280], [240, 286], hopper);
  addHerd('goat', 22, [300, 316, 332], [292, 340], jumpyRoamer);
  addHerd('bear', 15, [352, 384], [346, 396], roamer);
  addHerd('snowfox', 30, [364, 390], [346, 398], roamer);
  addHerd('snowrabbit', 34, [356, 376], [346, 398], hopper);
}

function addVillage() {
  const homes = [['smith', 42], ['baker', 50], ['weaver', 72], ['farmer', 66]];
  homes.forEach(([kind, column], index) => {
    const villager = addActor(kind, columnCenter(column + 2), { speed: 24 });
    villager.brain = villagerBrain(villager, houseDoors[index % 3], kind === 'farmer');
    villagers.push(villager);
  });
  targets.push(...villagers);

  const guardian = addBetween([40, 82], 'guardian', 62, guardBrain, { speed: 18 });
  const raider = addActor('bandit', columnCenter(86), { speed: 30, item: 'axe', itemTilt: 1.2, health: 3 });
  return { villagers, guardian, raider };
}

function addBandits() {
  const archer = addActor('bandit', columnCenter(85), { speed: 24, ...BOW });
  archer.brain = targetPractice(archer, columnCenter(96));
  const onTower = { speed: 16, floor: rowTop(TOWER_TOP_ROW), item: 'spear', itemTilt: .9 };
  const guard = addActor('bandit', columnCenter(90), onTower);
  guard.brain = lookout(guard);
}

// The village cat is black when the moon is full.
function addVillageCat(village) {
  const kind = petKind({ type: 'cat', variant: isFullMoon() ? 'black' : 'red' });
  village.cat = addBetween([35, 41], kind, 38, roamer, { speed: 20 });
  village.creeper = addActor('creeper', columnCenter(44), { speed: 20, hidden: true });
}

function addWorkers() {
  const builder = addActor('builder', columnCenter(BUILDING_SITE - 4), { speed: 34, item: 'hammer', itemTilt: 1.2 });
  builder.brain = builderBrain(builder);
  const miner = addActor('miner', columnCenter(166), { speed: 30, item: 'pick', itemTilt: 1.1 });
  miner.brain = minerBrain(miner);
  const angler = addActor('fisherman', columnCenter(98), { item: 'rod', itemTilt: 2.1, arm: -1.2 });
  angler.brain = anglerBrain(angler);
  const courier = addActor('trader', columnCenter(150), { speed: 42 });
  courier.brain = courierBrain(courier, builder, miner);

  const homesteader = addActor('homesteader', columnCenter(218), { speed: 30, item: 'hoe', itemTilt: 1 });
  homesteader.brain = homesteaderBrain(homesteader);
  const dog = addActor('wolf', columnCenter(216), { collar: '#aa302b', speed: 40 });
  dog.brain = follower(dog, homesteader);
  return [builder, miner, angler, courier, homesteader];
}

function addGuards() {
  const bowBrain = (guard, from, to) => guardBrain(guard, from, to, 'bow');
  return [
    addBetween([36, 82], 'knight', 46, guardBrain, { speed: 30, ...SWORD, shield: true }),
    addBetween([4, 38], 'ranger', 14, bowBrain, { speed: 30, ...BOW }),
    addBetween([240, 290], 'scout', 262, guardBrain, { speed: 34, ...SWORD }),
    addBetween([346, 398], 'knight', 380, guardBrain, { speed: 28, ...SWORD, shield: true }),
  ];
}

function addPortalTravellers() {
  addBetween([404, 425], 'paladin', 406, voyagerBrain, { speed: 28, ...SWORD, shield: true });
  addBetween([396, 426], 'voyager', 398, voyagerBrain, { speed: 28, ...SWORD, shield: false });
  const club = { item: 'club', itemTilt: 1.1 };
  const tusker = addActor('tusker', columnCenter(PORTAL_CENTER), { speed: 18, hidden: true, ...club });
  tusker.brain = lostTuskerBrain(tusker);
}

function addRoadTravellers(village) {
  const seeker = addActor('seeker', columnCenter(ROAD_START), { speed: 36 });
  seeker.brain = seekerBrain(seeker);
  const runner = addActor('runner', columnCenter(434), { speed: 40 });
  const creeper = addActor('creeper', columnCenter(430), { speed: 20, hidden: true });
  directors.push(villageDirector(village), chaseDirector(runner, creeper));

  const speedrunner = addActor('speed', columnCenter(100), { speed: 118 });
  speedrunner.brain = speedrunnerBrain(speedrunner);
  return [runner, seeker];
}

function addMonsters() {
  const zombie = { speed: 15, ...RAISED_ARMS };
  addMonsterGroup('zombie', 4, [4, 38], {}, zombie);
  addMonsterGroup('zombie', 3, [42, 82], {}, zombie);
  addMonsterGroup('zombie', 2, [428, 468], {}, zombie);

  const archerHabits = { hasBow: true, sight: 170 };
  const archer = { speed: 18, ...RAISED_BOW };
  addMonsterGroup('skeleton', 2, [6, 38], archerHabits, archer);
  addMonsterGroup('skeleton', 2, [242, 286], archerHabits, archer);
  addMonsterGroup('frost', 3, [346, 398], archerHabits, archer);

  const spider = { speed: 34, fullHealth: 2 };
  addMonsterGroup('spider', 3, [240, 288], { sight: 150 }, spider);
  addMonsterGroup('spider', 1, [6, 38], { sight: 150 }, spider);

  const shadeHabits = { teleports: true, sight: 60 };
  const shade = { speed: 20, fullHealth: 4 };
  addMonsterGroup('shade', 1, [120, 150], shadeHabits, shade);
  addMonsterGroup('shade', 1, [296, 340], shadeHabits, shade);
}

function addMonsterGroup(kind, count, range, habits, extra) {
  const fullHealth = extra.fullHealth ?? FULL_HEALTH;
  const brain = (monster, from, to) => monsterBrain(monster, from, to, habits);
  for (let i = 0; i < count; i++) {
    const monster = addBetween(range, kind, range[0], brain, {
      ...extra, health: fullHealth, fullHealth, hidden: true,
    });
    hostiles.push(monster);
  }
}
