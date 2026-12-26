// Pictures of what characters feel, shown in a small bubble above their heads.
import { picture } from '../canvas.js';

const RED = '#e0392d';
const YELLOW = '#fcd34d';
const WHITE = '#ffffff';
const GLOW = '#fff3b0';
const BIG_Z = '#e8eefc';
const SMALL_Z = '#b9c4e0';

export const EMOTES = {
  heart: picture(9, 8, [
    [1, 1, 3, 2, RED],
    [5, 1, 3, 2, RED],
    [0, 2, 9, 2, RED],
    [1, 4, 7, 1, RED],
    [2, 5, 5, 1, RED],
    [3, 6, 3, 1, RED],
    [4, 7, 1, 1, RED],
  ]),
  gem: picture(9, 8, [
    [2, 0, 5, 1, '#7ee8ea'],
    [0, 1, 9, 3, '#37d67a'],
    [2, 4, 5, 2, '#16834a'],
    [4, 6, 1, 2, '#16834a'],
  ]),
  note: picture(7, 9, [
    [4, 0, 3, 2, YELLOW],
    [4, 0, 1, 7, YELLOW],
    [1, 6, 4, 3, YELLOW],
  ]),
  ask: picture(6, 9, [
    [1, 0, 4, 1, WHITE],
    [4, 1, 2, 2, WHITE],
    [2, 3, 3, 1, WHITE],
    [2, 4, 2, 2, WHITE],
    [2, 7, 2, 2, WHITE],
  ]),
  anger: picture(8, 8, [
    [1, 1, 2, 2, RED],
    [5, 1, 2, 2, RED],
    [3, 3, 2, 2, RED],
    [1, 5, 2, 2, RED],
    [5, 5, 2, 2, RED],
  ]),
  fish: picture(10, 6, [
    [1, 1, 6, 4, '#7fb6f0'],
    [7, 0, 3, 6, '#4a82ec'],
    [2, 2, 1, 1, '#191919'],
  ]),
  alert: picture(4, 9, [
    [1, 0, 2, 6, YELLOW],
    [1, 7, 2, 2, YELLOW],
  ]),
  shine: picture(7, 7, [
    [3, 0, 1, 7, GLOW],
    [0, 3, 7, 1, GLOW],
    [2, 2, 3, 3, GLOW],
  ]),
  sleep: picture(8, 9, [
    [3, 0, 5, 1, BIG_Z],
    [6, 1, 1, 1, BIG_Z],
    [5, 2, 1, 1, BIG_Z],
    [4, 3, 1, 1, BIG_Z],
    [3, 4, 5, 1, BIG_Z],
    [0, 5, 3, 1, SMALL_Z],
    [1, 6, 1, 1, SMALL_Z],
    [0, 7, 3, 1, SMALL_Z],
  ]),
  bark: picture(9, 8, [
    [0, 3, 2, 2, WHITE],
    [3, 1, 1, 2, WHITE],
    [4, 0, 1, 1, WHITE],
    [3, 5, 1, 2, WHITE],
    [4, 7, 1, 1, WHITE],
    [6, 0, 1, 3, WHITE],
    [7, 3, 1, 2, WHITE],
    [6, 5, 1, 3, WHITE],
  ]),
};
