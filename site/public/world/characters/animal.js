// Paints the parts of an animal on four legs, seen from the side. Wolves and foxes get their own shapes.
import { paintedPart, picture } from '../canvas.js';

const DARK_EYE = '#191919';
const WOLF_EYE = '#292727';
const HORN = '#a89f88';
const FOX_BLACK = '#352e32';

// `look` holds the sizes, the colours and what is special: longEars, horns, hasTail.
export function makeAnimal(look) {
  return {
    build: 'animal',
    height: look.legLength + look.bodyHeight + 4,
    bodyWidth: look.bodyWidth,
    bodyHeight: look.bodyHeight,
    legLength: look.legLength,
    legWidth: look.legWidth,
    body: paintBody(look),
    leg: picture(look.legWidth, look.legLength, [[0, 0, look.legWidth, look.legLength, look.spots]]),
    head: paintHead(look),
    tail: look.hasTail ? paintTail(look) : null,
  };
}

function paintBody({ bodyWidth, bodyHeight, fur, spots }) {
  const spotWidth = Math.floor(bodyWidth / 4);
  const spotHeight = Math.floor(bodyHeight / 2);
  return picture(bodyWidth, bodyHeight, [
    [0, 0, bodyWidth, bodyHeight, fur],
    [2, 1, Math.max(2, spotWidth), Math.max(2, spotHeight), spots],
    [bodyWidth - spotWidth - 2, bodyHeight - spotHeight, spotWidth, spotHeight, spots],
  ]);
}

function paintHead(look) {
  const size = look.headSize;
  return paintedPart(size + 3, size + 4, paint => {
    paint(0, 3, size, size, look.fur);
    paint(size - 3, size - 1, 3, 4, look.chest);
    paint(size - 3, 6, 2, 2, DARK_EYE);
    if (look.longEars) {
      paint(1, 0, 2, 4, look.ear);
      paint(4, 0, 2, 4, look.ear);
    } else {
      paint(0, 1, 3, 3, look.ear);
      paint(size - 4, 1, 3, 3, look.ear);
    }
    if (look.horns) {
      paint(0, 0, 2, 4, HORN);
      paint(1, 0, 4, 2, HORN);
    }
  });
}

function paintTail({ bodyWidth, fur, chest }) {
  const length = Math.max(8, Math.floor(bodyWidth / 2));
  return picture(4, length, [
    [1, 0, 3, length - 2, fur],
    [1, length - 3, 3, 3, chest],
  ]);
}

export function makeWolf(fur, mane, muzzle) {
  const plainAnimal = makeAnimal({
    bodyWidth: 16, bodyHeight: 8, legLength: 8, legWidth: 2, headSize: 7,
    fur, spots: mane, chest: muzzle, ear: mane,
  });
  return {
    ...plainAnimal,
    body: picture(16, 8, [
      [0, 1, 16, 7, fur],
      [9, 0, 7, 8, mane],
    ]),
    head: picture(11, 10, [
      [0, 0, 2, 4, mane],
      [4, 0, 2, 4, fur],
      [0, 3, 7, 6, fur],
      [5, 4, 1, 2, WOLF_EYE],
      [6, 6, 5, 3, muzzle],
      [9, 5, 2, 2, WOLF_EYE],
    ]),
    tail: picture(3, 9, [[0, 0, 3, 9, fur]]),
    tailAngle: .85,
  };
}

export function makeFox(coat, shadow, bib) {
  const plainAnimal = makeAnimal({
    bodyWidth: 16, bodyHeight: 6, legLength: 5, legWidth: 2, headSize: 7,
    fur: coat, spots: shadow, chest: bib, ear: shadow,
  });
  return {
    ...plainAnimal,
    body: picture(16, 6, [
      [0, 0, 16, 6, coat],
      [1, 5, 11, 1, shadow],
      [13, 2, 3, 4, bib],
    ]),
    leg: picture(2, 5, [
      [0, 0, 2, 5, shadow],
      [0, 2, 2, 3, FOX_BLACK],
    ]),
    head: picture(11, 10, [
      [0, 0, 3, 5, shadow],
      [4, 0, 3, 5, coat],
      [0, 0, 3, 1, FOX_BLACK],
      [4, 0, 3, 1, FOX_BLACK],
      [0, 4, 8, 5, coat],
      [5, 5, 2, 1, WOLF_EYE],
      [2, 7, 9, 2, bib],
      [9, 6, 2, 2, FOX_BLACK],
    ]),
    tail: picture(5, 13, [
      [0, 0, 5, 13, coat],
      [0, 9, 5, 4, bib],
    ]),
    tailAngle: 1.35,
  };
}
