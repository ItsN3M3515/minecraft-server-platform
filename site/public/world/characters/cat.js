// Paints the parts of a cat, and the whole cat sitting down.
import { paintedPart, picture, redGreenBlue } from '../canvas.js';
import { clamp } from '../numbers.js';

const BODY_WIDTH = 14;
const BODY_HEIGHT = 5;
const NOSE = '#d97a96';
const GREEN_EYE = '#7ccf4a';
const BLUE_EYE = '#4a8fd8';

/* Cats follow the blocky Minecraft cat build, drawn in code, no
   textures: a long box body held high on chunky legs, a flat-faced box head with square ear nubs,
   a small light muzzle with a pink nose, green eyes, a long thin tail angled up and back; darker
   back, lighter belly. Markings follow the breed. Sitting is its own drawing (body angled up,
   front legs straight, head level, tail on the ground), never the walking body tilted. */
export function makeCat({ fur, spots, chest, ear, marks = 'plain' }) {
  const coat = catColours({ fur, spots, chest, ear, marks });
  return {
    build: 'animal',
    height: 16,
    bodyWidth: BODY_WIDTH,
    bodyHeight: BODY_HEIGHT,
    legLength: 5,
    legWidth: 2,
    tailAngle: 2.25,
    body: paintBody(coat),
    leg: picture(2, 5, [
      [0, 0, 2, 5, coat.fur],
      [0, 4, 2, 1, coat.paw],
    ]),
    head: paintHead(coat),
    tail: picture(1, 11, [
      [0, 0, 1, 11, coat.fur],
      [0, 8, 1, 3, coat.tailTip],
    ]),
    sitting: paintSittingCat(coat),
  };
}

function catColours({ fur, spots, chest, ear, marks }) {
  const hasPoints = marks === 'points';
  const back = withBrightness(fur, .9);
  const plainTailTip = marks === 'stripe' ? spots : back;
  return {
    fur, spots, chest, ear, back,
    belly: withBrightness(chest, .88),
    eye: hasPoints ? BLUE_EYE : GREEN_EYE,
    muzzle: hasPoints ? spots : chest,
    paw: hasPoints ? ear : chest,
    tailTip: hasPoints ? ear : plainTailTip,
    hasPoints,
    hasStripes: marks === 'stripe',
    hasPatches: marks === 'patch',
  };
}

function withBrightness(hex, brightness) {
  const channels = redGreenBlue(hex).map(value => Math.round(clamp(value * brightness, 0, 255)));
  return '#' + channels.map(value => value.toString(16).padStart(2, '0')).join('');
}

function paintBody(coat) {
  return paintedPart(BODY_WIDTH, BODY_HEIGHT, paint => {
    paint(0, 0, BODY_WIDTH, BODY_HEIGHT, coat.fur);
    paint(0, 0, BODY_WIDTH, 1, coat.back);
    paint(1, BODY_HEIGHT - 2, BODY_WIDTH - 2, 2, coat.chest);
    paint(1, BODY_HEIGHT - 1, BODY_WIDTH - 2, 1, coat.belly);
    if (coat.hasStripes) {
      for (const x of [2, 5, 8, 11]) paint(x, 0, 2, 2, coat.spots);
    }
    if (coat.hasPatches) {
      paint(1, 0, 4, 2, coat.spots);
      paint(8, 0, 4, 3, coat.ear);
    }
    if (coat.hasPoints) paint(0, 0, 3, 3, coat.spots);
  });
}

function paintHead(coat) {
  return paintedPart(10, 8, paint => {
    paint(3, 1, 1, 1, coat.ear);
    paint(5, 1, 1, 1, coat.ear);
    paint(3, 2, 5, 4, coat.fur);
    paint(3, 2, 5, 1, coat.back);
    if (coat.hasStripes) {
      paint(4, 2, 1, 1, coat.spots);
      paint(6, 2, 1, 1, coat.spots);
    }
    if (coat.hasPoints) paint(5, 3, 3, 3, coat.spots);
    paint(6, 3, 1, 1, coat.eye);
    paint(8, 4, 2, 2, coat.muzzle);
    paint(9, 4, 1, 1, NOSE);
  });
}

function paintSittingCat(coat) {
  return paintedPart(15, 14, paint => {
    paintTailOnGround(paint, coat);
    paintSittingBody(paint, coat);
    paintFoldedLegs(paint, coat);
    paintSittingHead(paint, coat);
  });
}

function paintTailOnGround(paint, coat) {
  paint(0, 13, 6, 1, coat.fur);
  paint(0, 13, 2, 1, coat.tailTip);
}

function paintSittingBody(paint, coat) {
  // [row, first column, last column] of the body, which leans up towards the head.
  const bodyRows = [
    [12, 3, 8], [11, 3, 8], [10, 4, 9], [9, 5, 10], [8, 6, 10], [7, 7, 11], [6, 8, 11], [5, 8, 11],
  ];
  for (const [y, left, right] of bodyRows) paint(left, y, right - left + 1, 1, coat.fur);
  for (const [y, x] of [[11, 3], [10, 4], [9, 5], [8, 6], [7, 7], [6, 8]]) paint(x, y, 1, 1, coat.back);

  if (coat.hasStripes) {
    for (const [y, x] of [[11, 4], [9, 6], [7, 8]]) paint(x, y, 2, 1, coat.spots);
  }
  if (coat.hasPatches) {
    paint(4, 10, 3, 2, coat.spots);
    paint(8, 6, 3, 2, coat.ear);
  }
}

function paintFoldedLegs(paint, coat) {
  // The folded hind leg, then the straight front legs and the chest.
  paint(4, 12, 5, 1, coat.belly);
  paint(5, 13, 4, 1, coat.paw);
  paint(10, 8, 2, 6, coat.fur);
  paint(10, 13, 2, 1, coat.paw);
  paint(11, 6, 1, 2, coat.chest);
}

function paintSittingHead(paint, coat) {
  paint(9, 1, 5, 4, coat.fur);
  paint(9, 1, 5, 1, coat.back);
  paint(9, 0, 1, 1, coat.ear);
  paint(11, 0, 1, 1, coat.ear);
  if (coat.hasPoints) paint(11, 2, 3, 3, coat.spots);
  if (coat.hasStripes) paint(10, 1, 1, 1, coat.spots);
  paint(12, 2, 1, 1, coat.eye);
  paint(13, 3, 2, 2, coat.muzzle);
  paint(14, 3, 1, 1, NOSE);
}
