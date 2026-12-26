// The shape of the Nether: the height of the ground and of the ceiling, and flat places for the strongholds.
// `random` is one series for the whole layout, in a fixed order: another order gives another Nether.
import { clamp } from '../numbers.js';
import { BASALT_DELTAS, LAVA_GAPS, SOUL_VALLEY, biomeOf } from './biomes.js';
import { CELL, nether } from './stage.js';

const STRONGHOLD_PLACES = [.1, .655];
const STRONGHOLD_REACH = 28;

// Fills nether.ground. Gives the places of the strongholds and the height of the ceiling in each column.
export function shapeLand(random) {
  const columns = Math.ceil(nether.width / CELL);
  const waves = makeWaves(random);
  nether.ground = Array.from({ length: columns }, (_, column) => groundHeight(column, columns, waves));
  const strongholds = STRONGHOLD_PLACES.map(place => {
    const x = nether.width * place;
    return { x: Math.round(x), y: flatten(x - STRONGHOLD_REACH, x + STRONGHOLD_REACH) };
  });
  raiseBasaltColumns(random, strongholds[1]);
  const ceiling = Array.from({ length: columns }, (_, column) => ceilingHeight(column / columns, waves, random));
  return { columns, strongholds, ceiling };
}

// Three waves on top of each other look like natural hills.
function makeWaves(random) {
  const starts = [random() * 6, random() * 6, random() * 6];
  return place => (
    Math.sin(place * 31 + starts[0])
    + Math.sin(place * 67 + starts[1]) * .6
    + Math.sin(place * 113 + starts[2]) * .3
  ) / 1.9;
}

function groundHeight(column, columns, waves) {
  const place = (column + .5) / columns;
  const toNearestGap = Math.min(...LAVA_GAPS.map(gap => Math.abs(place - gap)));
  const shore = clamp((toNearestGap - .035) / .035);
  if (!shore) return nether.seaTop + 16;
  const flatness = biomeOf(column, columns) === SOUL_VALLEY ? .7 : 1;
  return Math.round((nether.seaTop - shore * (52 + waves(place) * 16) * flatness) / CELL) * CELL;
}

function flatten(left, right) {
  const first = Math.max(0, Math.floor(left / CELL));
  const last = Math.min(nether.ground.length - 1, Math.ceil(right / CELL));
  const height = nether.ground[Math.floor((first + last) / 2)];
  for (let column = first; column <= last; column++) nether.ground[column] = height;
  return height;
}

function raiseBasaltColumns(random, stronghold) {
  const { ground, seaTop } = nether;
  for (let column = 0; column < ground.length; column++) {
    if (biomeOf(column, ground.length) !== BASALT_DELTAS || ground[column] >= seaTop) continue;
    if (Math.abs(column * CELL - stronghold.x) <= 34 || random() >= .3) continue;
    const rise = (3 + Math.floor(random() * 12)) * CELL;
    ground[column] -= rise;
    if (column + 1 < ground.length && random() < .5) ground[column + 1] -= rise;
  }
}

function ceilingHeight(place, waves, random) {
  const hanging = random() < .12 ? 8 + Math.floor(random() * 5) * CELL : 0;
  const height = nether.top + Math.round((waves(place * 1.7) + 1) * 4) * 2 + hanging;
  return Math.round(height / CELL) * CELL;
}
