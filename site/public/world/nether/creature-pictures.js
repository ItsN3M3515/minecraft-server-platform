// Tiny far-away creatures, placed by hand here. Nothing is copied or traced from any game file.
// Each has two pictures, one for each step of its walk. Every line is one box: x, y, width, height, colour.
import { tinyPicture } from '../canvas.js';

const ENDERMAN_DARK = '#0e0b14';
const WITHER_DARK = '#1c1c20';

// Standing legs are close together; in the second step they are apart.
function legs(x, y, height, colour, step) {
  if (!step) return [[x + 1, y, 2, height, colour]];
  return [[x, y, 1, height, colour], [x + 2, y, 1, height, colour]];
}

const PAINTERS = {
  piglin: step => tinyPicture(8, 11, [
    [1, 0, 5, 4, '#d9a08e'],
    [0, 0, 1, 2, '#c98f7d'],
    [5, 1, 2, 2, '#e8b7a4'],
    [5, 1, 1, 1, '#2a1a10'],
    [2, 4, 4, 4, '#6b4a2a'],
    [2, 6, 4, 1, '#c9a227'],
    ...legs(2, 8, 3, '#3f2c18', step),
    [6, 3, 1, 5, '#f2d44b'],
  ]),
  zombiePiglin: step => tinyPicture(8, 11, [
    [1, 0, 5, 4, '#d99a8e'],
    [1, 0, 2, 4, '#6f9a63'],
    [5, 1, 2, 2, '#e0ab9b'],
    [5, 1, 1, 1, '#1a1a1a'],
    [2, 4, 4, 4, '#7f8f6a'],
    [3, 5, 2, 1, '#e8e4d4'],
    ...legs(2, 8, 3, '#5a6b4a', step),
    [6, 2, 1, 6, '#f2d44b'],
  ]),
  wither: step => tinyPicture(8, 13, [
    [2, 0, 4, 4, WITHER_DARK],
    [5, 1, 1, 1, '#6b6b70'],
    [3, 4, 2, 5, '#26262b'],
    [2, 4, 1, 5, WITHER_DARK],
    [5, 4, 1, 5, WITHER_DARK],
    ...legs(2, 9, 4, WITHER_DARK, step),
    [6, 2, 1, 7, '#8a8d92'],
  ]),
  enderman: step => tinyPicture(5, 16, [
    [1, 0, 3, 3, ENDERMAN_DARK],
    [3, 1, 1, 1, '#d946ef'],
    [1, 3, 3, 5, '#16121e'],
    [0, 3, 1, 9, ENDERMAN_DARK],
    [4, 3, 1, 9, ENDERMAN_DARK],
    [1, 8, 1, step ? 8 : 7, ENDERMAN_DARK],
    [3, 8, 1, step ? 7 : 8, ENDERMAN_DARK],
  ]),
  blaze: () => tinyPicture(6, 9, [
    [1, 0, 4, 4, '#f2c744'],
    [1, 1, 1, 1, '#1a1a1a'],
    [4, 1, 1, 1, '#1a1a1a'],
    [1, 3, 4, 1, '#c98a1e'],
    [2, 4, 2, 5, '#e08a1e'],
  ]),
  strider: step => tinyPicture(8, 13, [
    [0, 0, 8, 6, '#9c3a3a'],
    [0, 2, 8, 1, '#7a2c2c'],
    [1, 1, 2, 1, '#ffd35a'],
    [5, 1, 2, 1, '#ffd35a'],
    [2, 6, 1, step ? 7 : 6, '#5a2a2a'],
    [5, 6, 1, step ? 6 : 7, '#5a2a2a'],
  ]),
  ghast: step => tinyPicture(14, 17, [
    [0, 0, 14, 12, '#e8e6e6'],
    [0, 10, 14, 2, '#c9c6c6'],
    [3, 4, 2, 2, '#55555e'],
    [9, 4, 2, 2, '#55555e'],
    [6, 7, 2, 2, '#55555e'],
    ...[1, 4, 7, 10, 12].map(x => [x, 12, 1, 3 + ((x + step) % 2) * 2, '#d4d1d1']),
  ]),
  magma: () => tinyPicture(6, 5, [
    [0, 0, 6, 5, '#5a1f14'],
    [1, 2, 4, 1, '#ffb02e'],
    [1, 1, 1, 1, '#ff5a1f'],
    [4, 1, 1, 1, '#ff5a1f'],
  ]),
  hoglin: step => tinyPicture(11, 8, [
    [0, 1, 8, 4, '#9c6b55'],
    [1, 0, 6, 1, '#6b4a3a'],
    [7, 2, 3, 3, '#b07f68'],
    [9, 4, 2, 1, '#efe6d0'],
    [8, 2, 1, 1, '#1a1a1a'],
    ...(step ? [1, 6] : [2, 5]).map(x => [x, 5, 1, 3, '#5a3f30']),
  ]),
};

export const CREATURE_PICTURES = Object.fromEntries(
  Object.entries(PAINTERS).map(([kind, paint]) => [kind, [paint(0), paint(1)]]),
);
