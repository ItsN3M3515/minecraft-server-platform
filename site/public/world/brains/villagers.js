// The villagers' day. They head home at dusk and run if they are caught outside.
import { showEmote } from '../actors/actors.js';
import { walkTo } from '../actors/movement.js';
import { swingArm, wait } from '../actors/story.js';
import { burst } from '../effects/particles.js';
import { columnCenter } from '../grid.js';
import { randomBetween } from '../numbers.js';
import { isDangerous } from '../sky/time.js';

const RUNNING_HOME_SPEED = 62;
const VEGETABLE_COLUMNS = [64, 70];
const VILLAGE_COLUMNS = [44, 80];

export function* villagerBrain(villager, homeColumn, isFarmer) {
  for (;;) {
    if (isDangerous()) yield* hideAtHome(villager, homeColumn);
    else if (isFarmer) yield* tendVegetables(villager);
    else yield* strollThroughVillage(villager);
  }
}

function* hideAtHome(villager, homeColumn) {
  showEmote(villager, 'alert', 1.2);
  yield* walkTo(villager, columnCenter(homeColumn), RUNNING_HOME_SPEED);
  villager.hidden = true;
  while (isDangerous()) yield;
  villager.hidden = false;
}

function* tendVegetables(farmer) {
  yield* walkTo(farmer, columnCenter(randomBetween(...VEGETABLE_COLUMNS)));
  yield* swingArm(farmer, 2.2, -.9, 7);
  burst(farmer.x + farmer.facing * 10, farmer.y, ['#6b4a30', '#d9b945'], 4, 30);
  yield* wait(randomBetween(.5, 2));
}

function* strollThroughVillage(villager) {
  yield* walkTo(villager, columnCenter(randomBetween(...VILLAGE_COLUMNS)));
  yield* wait(randomBetween(1, 4));
}
