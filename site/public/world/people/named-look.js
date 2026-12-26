// The looks of a player without a custom skin. The colours come from the name, so they are the same on every visit.
import { partColour, tinySprite } from '../canvas.js';
import { makePerson } from '../characters/person.js';
import { pickWith, seededRandom } from '../numbers.js';

const SKINS = ['#e0a98a', '#c98d68', '#f0c3a4', '#a87452', '#d8a07f', '#8a5a3c'];
const HAIRS = ['#2b1f14', '#7a4a22', '#c9a227', '#191919', '#b5502f', '#d7d7d7'];
const SHIRTS = ['#2f8fd1', '#3f9a6b', '#c44d8a', '#b84a3a', '#7d4bb5', '#e6a12e', '#2f6f6a'];
const TROUSERS = ['#27457a', '#3a3a44', '#6b5430', '#2a3a44', '#333a55'];

export function kindFromName(name) {
  const random = seededRandom(numberFromName(name));
  return makePerson({
    skin: pickWith(random, SKINS),
    hair: pickWith(random, HAIRS),
    shirt: pickWith(random, SHIRTS),
    pants: pickWith(random, TROUSERS),
  });
}

function numberFromName(name) {
  let number = 7;
  for (const letter of String(name)) number = Math.imul(number ^ letter.charCodeAt(0), 16777619);
  return number >>> 0;
}

// A tiny front-on figure for the Nether.
export function tinyFigure(kind) {
  return tinySprite(6, 12, paint => {
    paint(1, 0, 4, 4, partColour(kind.head, 5, 8));
    paint(1, 0, 4, 1, partColour(kind.head, 2, 3));
    paint(1, 4, 4, 5, partColour(kind.torso, 1, 2));
    paint(0, 4, 1, 5, partColour(kind.arm, 1, 2));
    paint(5, 4, 1, 5, partColour(kind.arm, 1, 2));
    paint(1, 9, 4, 3, partColour(kind.leg, 1, 2));
  });
}
