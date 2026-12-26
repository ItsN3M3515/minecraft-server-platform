// Pictures of the tools, weapons and gifts that characters hold.
import { picture } from '../canvas.js';

const WOOD = '#6b4f2a';
const POLE = '#7a5c31';
const BOW_WOOD = '#6b4a22';
const IRON = '#9aa6ad';
const STEEL = '#b6c0c8';
const SHINE = '#d6dde2';
const GOLD = '#c9a227';

// Held at the bottom, unless `partAboveHand` says how much of the item is above the hand.
export const ITEMS = {
  pick: picture(9, 12, [
    [4, 3, 1, 9, WOOD],
    [1, 1, 7, 2, IRON],
    [0, 2, 2, 2, IRON],
    [7, 2, 2, 2, IRON],
  ]),
  hammer: picture(7, 11, [
    [3, 3, 1, 8, WOOD],
    [0, 0, 7, 4, '#7b7b7b'],
  ]),
  hoe: picture(7, 13, [
    [3, 2, 1, 11, WOOD],
    [3, 1, 4, 2, IRON],
  ]),
  rod: picture(3, 20, [
    [1, 0, 1, 20, POLE],
  ]),
  bow: { ...picture(9, 18, [
    [1, 0, 3, 1, BOW_WOOD],
    [3, 1, 2, 2, BOW_WOOD],
    [5, 3, 1, 3, BOW_WOOD],
    [6, 6, 1, 6, BOW_WOOD],
    [5, 12, 1, 3, BOW_WOOD],
    [3, 15, 2, 2, BOW_WOOD],
    [1, 17, 3, 1, BOW_WOOD],
    [1, 1, 1, 16, '#e8e8e8'],
  ]), partAboveHand: .5 },
  sword: picture(5, 15, [
    [2, 0, 1, 11, SHINE],
    [1, 1, 3, 9, STEEL],
    [0, 11, 5, 1, GOLD],
    [2, 12, 1, 3, '#5a4122'],
  ]),
  axe: picture(9, 13, [
    [4, 2, 1, 11, WOOD],
    [0, 0, 5, 6, IRON],
    [0, 1, 1, 4, SHINE],
  ]),
  spear: { ...picture(3, 28, [
    [1, 5, 1, 23, POLE],
    [0, 1, 3, 4, STEEL],
    [1, 0, 1, 1, SHINE],
  ]), partAboveHand: .7 },
  club: picture(7, 13, [
    [3, 6, 1, 7, WOOD],
    [1, 0, 5, 7, POLE],
    [2, 1, 1, 1, GOLD],
    [4, 4, 1, 1, GOLD],
  ]),
  shield: picture(8, 11, [
    [0, 0, 8, 9, '#2f6fb2'],
    [1, 9, 6, 1, '#2f6fb2'],
    [3, 10, 2, 1, '#2f6fb2'],
    [3, 0, 2, 10, '#efd26a'],
    [0, 4, 8, 2, '#efd26a'],
  ]),
  flower: picture(5, 8, [
    [2, 3, 1, 5, '#3a8c2e'],
    [0, 0, 5, 4, '#e2574c'],
    [2, 1, 1, 2, '#fff3b0'],
  ]),
  emerald: picture(6, 8, [
    [1, 0, 4, 8, '#176c45'],
    [0, 2, 6, 4, '#176c45'],
    [1, 1, 4, 5, '#30bf70'],
    [2, 1, 2, 2, '#a8f5bf'],
  ]),
};
