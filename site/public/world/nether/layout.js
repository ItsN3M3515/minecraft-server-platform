// Lays out the Nether for the current size: the land, the two finished pictures, the lava falls and the creatures.
import { newCanvas } from '../canvas.js';
import { seededRandom } from '../numbers.js';
import { buildFortress, buildPortal, buildStronghold } from './buildings.js';
import { placeCreatures } from './creatures.js';
import { shapeLand } from './ground.js';
import { paintBackWall, paintRock } from './rock.js';
import { growFungi, hangGlowstone, layBones } from './scenery.js';
import { makeEmbers } from './sparks.js';
import { CELL, nether } from './stage.js';

const SEA_DEPTH = 30;
const LAVA_FALL_PLACES = [.13, .36, .55, .74, .86];

export function layOutNether() {
  const { width, height } = nether;
  nether.seaTop = height - SEA_DEPTH;
  // The same width always gives the same Nether.
  const random = seededRandom(width * 3 + 11);
  const { columns, strongholds, ceiling } = shapeLand(random);

  nether.backWall = newCanvas(width, height);
  nether.scenery = newCanvas(width, height);
  nether.lights = [];
  const backPen = nether.backWall.getContext('2d');
  const tools = sceneryTools(nether.scenery.getContext('2d'), random);
  paintBackWall(backPen, columns, random);
  paintRock(tools.paint, ceiling, random);
  growFungi(tools);
  layBones(tools);
  hangGlowstone(tools, ceiling);
  for (const place of strongholds) buildStronghold(tools, place);
  buildFortress(tools);
  buildPortal(tools.paint);

  nether.lavaFalls = LAVA_FALL_PLACES.map(place => lavaFall(Math.floor(columns * place), ceiling));
  makeEmbers();
  nether.sparks = [];
  placeCreatures();
}

function sceneryTools(pen, random) {
  return {
    random,
    paint(x, y, width, height, colour) {
      pen.fillStyle = colour;
      pen.fillRect(Math.round(x), Math.round(y), width, height);
    },
    // Lights are drawn every frame, because they flicker.
    addLight(x, y, width, height, colour) {
      nether.lights.push({ x: Math.round(x), y: Math.round(y), width, height, colour, flicker: random() * 6 });
    },
  };
}

function lavaFall(column, ceiling) {
  const bottom = Math.min(nether.ground[column], nether.seaTop + 2);
  return { x: column * CELL, top: ceiling[column], bottom };
}
