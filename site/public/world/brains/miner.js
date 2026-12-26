// The miner digs a tunnel, places lamps, walks home, and finds the rock filled in again.
import { showEmote } from '../actors/actors.js';
import { walkTo } from '../actors/movement.js';
import { wait } from '../actors/story.js';
import { clock } from '../clock.js';
import { burst, puff } from '../effects/particles.js';
import { columnCenter, rowTop } from '../grid.js';
import { BLOCKS } from '../land/blocks.js';
import { changeBlock } from '../land/picture.js';
import { MINE_ROW } from '../land/shape.js';
import { backLayer, frontLayer, landRandom } from '../land/terrain.js';
import { pickRandom, randomBetween } from '../numbers.js';

const TUNNEL_START = 173;
const TUNNEL_END = 196;
const HOME_COLUMN = 166;
const LAMP_ROW = MINE_ROW + 2;
const LAMP_EVERY = 6;
const LAMP_OFFSETS = [5, 11, 17];
const ORES = [BLOCKS.COAL, BLOCKS.GOLD, BLOCKS.GEM, BLOCKS.RED_ORE];

export function* minerBrain(miner) {
  for (;;) {
    miner.floor = rowTop(MINE_ROW);
    miner.x = columnCenter(HOME_COLUMN);
    yield* walkTo(miner, columnCenter(TUNNEL_START - 1) + 4, 30);
    showEmote(miner, 'gem', 1.2);

    const foundOre = yield* digTunnel(miner);
    showEmote(miner, foundOre ? 'heart' : 'note', 2.2);
    yield* wait(1.6);
    yield* walkHome(miner);
    fillTunnel();
  }
}

function* digTunnel(miner) {
  let foundOre = false;
  for (let column = TUNNEL_START; column <= TUNNEL_END; column++) {
    yield* walkTo(miner, columnCenter(column - 1) + 6, 30);
    miner.facing = 1;
    if (yield* digColumn(miner, column)) foundOre = true;
    if ((column - TUNNEL_START) % LAMP_EVERY === LAMP_EVERY - 1) placeLamp(column);
  }
  return foundOre;
}

// Tells whether there was ore in the column.
function* digColumn(miner, column) {
  let foundOre = false;
  for (const row of [MINE_ROW + 2, MINE_ROW + 1]) {
    const block = frontLayer[column][row];
    if (!block) continue;
    const isOre = block >= BLOCKS.COAL && block <= BLOCKS.RED_ORE;
    yield* breakBlock(miner, column, row, isOre);
    foundOre ||= isOre;
  }
  return foundOre;
}

function* breakBlock(miner, column, row, isOre) {
  const seconds = isOre ? .95 : .55;
  let secondsLeft = seconds;
  miner.mining = { column, row, progress: 0 };
  while ((secondsLeft -= clock.frameSeconds) > 0) {
    miner.mining.progress = 1 - secondsLeft / seconds;
    miner.arm = -1.5 + Math.sin(clock.seconds * 15) * .7;
    yield;
  }
  miner.mining = null;
  miner.arm = 0;

  changeBlock(frontLayer, column, row, 0);
  const colours = isOre ? ['#fcee4b', '#5decf5', '#7f7f7f'] : ['#7f7f7f', '#6d6d6d', '#59402c'];
  burst(columnCenter(column), rowTop(row) + 8, colours, 8, 50);
  if (!isOre) return;
  showEmote(miner, 'shine', 1.1);
  yield* wait(.5);
}

function placeLamp(column) {
  changeBlock(backLayer, column, LAMP_ROW, BLOCKS.TORCH);
  burst(columnCenter(column), rowTop(LAMP_ROW) + 8, '#ffb02e', 4, 20);
}

function* walkHome(miner) {
  // On the way home, pause by one of the lamps the miner just placed.
  const lamp = TUNNEL_START + pickRandom(LAMP_OFFSETS);
  yield* walkTo(miner, columnCenter(lamp - 1), 40);
  miner.facing = 1;
  yield* wait(randomBetween(1, 2.5));
  burst(columnCenter(lamp), rowTop(LAMP_ROW) + 5, '#ffd472', 3, 14);
  yield* walkTo(miner, columnCenter(HOME_COLUMN), 40);
  miner.facing = 1;
  yield* wait(7);
}

function fillTunnel() {
  for (let column = TUNNEL_START; column <= TUNNEL_END; column++) {
    for (const row of [MINE_ROW + 1, MINE_ROW + 2]) {
      if (backLayer[column][row] === BLOCKS.TORCH) changeBlock(backLayer, column, row, BLOCKS.CAVE_WALL);
      changeBlock(frontLayer, column, row, landRandom() < .12 ? pickRandom(ORES) : BLOCKS.STONE);
    }
  }
  puff(columnCenter(TUNNEL_START), rowTop(MINE_ROW));
}
