// What grows and lies in the Nether: giant fungi, old bones, and glowstone under the ceiling.
// Every function takes the layout's tools: paint, addLight and random.
import { clamp } from '../numbers.js';
import { CRIMSON_FOREST, SOUL_VALLEY, WARPED_FOREST, WASTES } from './biomes.js';
import { CELL, biomeSpan, groundAt, nether } from './stage.js';
import { PORTAL_PLACE } from './buildings.js';

const CRIMSON_FUNGUS = { stem: '#8a1f2f', cap: '#b3203a', glow: '#ffb02e' };
const WARPED_FUNGUS = { stem: '#155e63', cap: '#0f766e', glow: '#5eead4' };
const BONE = '#d9d3bf';
const SOUL_FIRE = '#7dd3fc';

export function growFungi(tools) {
  const { random } = tools;
  for (const [biome, colours] of [[CRIMSON_FOREST, CRIMSON_FUNGUS], [WARPED_FOREST, WARPED_FUNGUS]]) {
    const [left, right] = biomeSpan(biome);
    for (let x = left; x < right; x += 18 + Math.floor(random() * 14)) {
      const isAtPortal = biome === WARPED_FOREST && Math.abs(x - nether.width * PORTAL_PLACE) <= 18;
      if (!isAtPortal) growFungus(tools, x, colours);
    }
  }
}

function growFungus({ paint, addLight, random }, x, { stem, cap, glow }) {
  const ground = groundAt(x);
  if (ground >= nether.seaTop) return;
  const height = 18 + Math.floor(random() * 22);
  const top = ground - height;
  paint(x - 1, top, 3, height, stem);
  paint(x - 7, top - 4, 15, 4, cap);
  paint(x - 5, top - 8, 11, 4, cap);
  paint(x - 3, top - 10, 7, 2, cap);
  addLight(x - 4, top - 3, 2, 2, glow);
  addLight(x + 3, top - 6, 2, 2, glow);
}

export function layBones({ paint, addLight, random }) {
  const [left, right] = biomeSpan(SOUL_VALLEY);
  for (let x = left; x < right - 24; x += 34 + Math.floor(random() * 18)) {
    const ground = groundAt(x + 10);
    if (ground >= nether.seaTop) continue;
    paint(x, ground - 18, 24, 2, BONE);
    for (let rib = 0; rib < 4; rib++) paint(x + rib * 7, ground - 16, 2, 16, BONE);
    addLight(x + 30, ground - 5, 2, 5, SOUL_FIRE);
  }
}

export function hangGlowstone({ paint, addLight, random }, ceiling) {
  const [left, right] = biomeSpan(WASTES);
  const end = right + nether.width * .02;
  for (let x = left - nether.width * .05; x < end; x += 22 + Math.floor(random() * 26)) {
    const top = ceiling[clamp(Math.floor(x / CELL), 0, ceiling.length - 1)];
    paint(x, top, 8, 4, '#d9a74a');
    addLight(x + 2, top + 1, 3, 2, '#ffe9a0');
    const ground = groundAt(x);
    if (ground < nether.seaTop && random() < .6) addLight(x, ground - 4, 2, 4, '#ff8f1f');
  }
}
