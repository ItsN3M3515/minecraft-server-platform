// A pet a few pixels big for the Nether, coloured from its body in the world above.
import { partColour, tinyPicture, tinySprite } from '../canvas.js';

const EYE = '#191919';
const CAT_EYE = '#91da57';

export function tinyPet(kind, type) {
  const fur = partColour(kind.body, 0, 0);
  const dark = partColour(kind.leg, 0, 0);
  if (type === 'cat') return tinyCat(kind);
  if (type === 'parrot') return tinyPicture(3, 4, [[0, 0, 3, 3, fur], [0, 3, 1, 1, dark], [2, 3, 1, 1, dark]]);
  return type === 'wolf' ? tinyWolf(fur, dark) : tinyRidingAnimal(fur, dark);
}

function tinyCat(kind) {
  return tinySprite(10, 7, paint => {
    const coat = partColour(kind.body, 4, 1);
    const bib = partColour(kind.body, 3, 3);
    paint(0, 1, 1, 3, coat);
    paint(1, 3, 2, 1, coat);
    paint(2, 3, 6, 3, coat);
    paint(2, 6, 1, 1, bib);
    paint(6, 6, 1, 1, bib);
    paint(6, 0, 1, 2, coat);
    paint(9, 0, 1, 2, coat);
    paint(6, 1, 4, 3, coat);
    paint(7, 2, 1, 1, CAT_EYE);
    paint(9, 2, 1, 1, CAT_EYE);
    paint(8, 3, 2, 1, bib);
  });
}

function tinyWolf(fur, dark) {
  return tinyPicture(6, 4, [
    [0, 1, 4, 2, fur],
    [3, 0, 3, 2, fur],
    [5, 1, 1, 1, EYE],
    [0, 3, 1, 1, dark],
    [3, 3, 1, 1, dark],
  ]);
}

function tinyRidingAnimal(fur, dark) {
  return tinyPicture(8, 7, [
    [0, 2, 6, 3, fur],
    [5, 0, 3, 3, fur],
    [7, 1, 1, 1, EYE],
    [0, 6, 1, 1, dark],
    [5, 6, 1, 1, dark],
    [0, 5, 1, 2, dark],
    [5, 5, 1, 2, dark],
  ]);
}
