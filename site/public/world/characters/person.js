// Paints the parts of a character on two legs: head, body, one arm and one leg, all seen from the side.
import { paintedPart } from '../canvas.js';

const PERSON_HEIGHT = 32;
const LIMB_LENGTH = 12;
const USUAL_WIDTH = 4;
const WHITE = '#ffffff';
const HELMET_METAL = '#aeb8bf';

const HAT_PAINTERS = { straw: paintStrawHat, cap: paintCap, hood: paintHood, helm: paintHelmet };

// `look` holds colours by body part, plus optional sizes for characters that are not built like a person.
export function makePerson(look) {
  const scale = look.scale || 1;
  return {
    build: 'person',
    height: PERSON_HEIGHT * scale,
    scale,
    head: paintHead(look),
    torso: paintTorso(look),
    arm: paintArm(look),
    leg: paintLeg(look),
  };
}

function paintHead(look) {
  return paintedPart(11, 12, paint => {
    paint(1, 3, 8, 8, look.skin);
    if (look.hair) {
      paint(1, 3, 8, 2, look.hair);
      paint(1, 5, 3, 3, look.hair);
    }
    paintFace(paint, look);
    HAT_PAINTERS[look.hat]?.(paint, look);
  });
}

function paintFace(paint, look) {
  paint(6, 6, 1, 2, WHITE);
  paint(7, 6, 1, 2, look.eye || '#2a2a55');
  if (look.mouth !== false) paint(6, 9, 2, 1, '#8a5a45');
  if (look.brow) paint(4, 5, 5, 1, look.brow);
  if (look.nose) paint(8, 6, 3, 4, look.nose);
  if (look.snout) {
    paint(8, 7, 3, 3, look.snout);
    paint(9, 8, 1, 1, '#7a3a2a');
  }
}

function paintStrawHat(paint) {
  paint(0, 2, 11, 1, '#d9b945');
  paint(2, 0, 7, 2, '#e6c95a');
  paint(2, 2, 7, 1, '#a0522d');
}

function paintCap(paint, look) {
  paint(1, 1, 8, 3, look.hatColour);
  paint(8, 3, 3, 1, look.hatColour);
}

function paintHood(paint, look) {
  paint(0, 1, 9, 3, look.hatColour);
  paint(0, 4, 3, 7, look.hatColour);
  paint(5, 9, 5, 2, look.scarf);
}

function paintHelmet(paint, look) {
  const metal = look.hatColour || HELMET_METAL;
  paint(0, 1, 10, 4, metal);
  paint(0, 4, 2, 5, metal);
  paint(7, 5, 3, 1, metal);
}

function paintTorso(look) {
  const width = look.torsoWidth || USUAL_WIDTH;
  return paintedPart(width, LIMB_LENGTH, paint => {
    paint(0, 0, width, LIMB_LENGTH, look.shirt);
    if (look.belt) paint(0, 8, width, 2, look.belt);
    if (look.moss) {
      paint(0, 2, 2, 3, look.moss);
      paint(width - 3, 7, 3, 3, look.moss);
    }
  });
}

function paintArm(look) {
  const width = look.armWidth || USUAL_WIDTH;
  const length = look.armLength || LIMB_LENGTH;
  return paintedPart(width, length, paint => {
    paint(0, 0, width, length, look.sleeve || look.shirt);
    paint(0, length - 4, width, 4, look.hand || look.skin);
  });
}

function paintLeg(look) {
  const width = look.legWidth || USUAL_WIDTH;
  return paintedPart(width, LIMB_LENGTH, paint => {
    paint(0, 0, width, LIMB_LENGTH, look.pants);
    paint(0, 9, width, 3, look.boots || '#4a3519');
  });
}
