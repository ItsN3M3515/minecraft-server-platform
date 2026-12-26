// The state of the Nether: its canvas, its size, and what stands and moves in it. All sizes are in its own pixels.
import { clamp } from '../numbers.js';

export const CELL = 4;

export const nether = {
  canvas: null,
  pen: null,
  width: 0,                                     // 0 until the Nether has been laid out
  height: 0,
  zoom: 2,                                      // page pixels per Nether pixel
  density: 1,                                   // real screen pixels per Nether pixel
  top: 0,                                       // everything stays below the text of the page
  seaTop: 0,                                    // where the lava sea begins
  seconds: 0,                                   // how long it has been moving
  ground: [],                                   // the height of the ground in each column of cells
  backWall: null,                               // two finished pictures: behind and in front of the moving lava
  scenery: null,
  bridge: null,
  portal: null,
  lavaFalls: [],
  lights: [],
  creatures: [],                                // the people and pets of the scene are among them
  sparks: [],
  embers: [],
};

export function groundAt(x) {
  return nether.ground[clamp(Math.floor(x / CELL), 0, nether.ground.length - 1)];
}

// Where something may stand in one of the five biomes, a little away from its neighbours.
export function biomeSpan(biome) {
  return [nether.width * (biome / 5 + .075), nether.width * ((biome + 1) / 5 - .075)];
}
