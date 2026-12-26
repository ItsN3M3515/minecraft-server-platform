// The five regions of the Nether, from left to right, and their colours.
export const WASTES = 0;
export const CRIMSON_FOREST = 1;
export const SOUL_VALLEY = 2;
export const BASALT_DELTAS = 3;
export const WARPED_FOREST = 4;

export const BIOMES = [
  { back: ['#2c0c10', '#34100f'], rock: ['#4a1418', '#5c1b1c', '#3a0f14'], top: '#7a3a2a' },
  { back: ['#36080f', '#3f0a14'], rock: ['#5a1222', '#6b1a2c', '#45101c'], top: '#b3203a' },
  { back: ['#1d1a24', '#231f2b'], rock: ['#4a4136', '#5a5040', '#3a3229'], top: '#8a7f66' },
  { back: ['#17171c', '#1e1e24'], rock: ['#38383f', '#2b2b31', '#45454d'], top: '#5a5a63' },
  { back: ['#0c2226', '#0f2a2e'], rock: ['#1c3a3c', '#234749', '#152e30'], top: '#2dd4bf' },
];

// Lava divides the regions, at these parts of the width.
export const LAVA_GAPS = [.2, .4, .6, .8];

export function biomeOf(column, columns) {
  return Math.min(4, Math.max(0, Math.floor((column + .5) / columns * 5)));
}
