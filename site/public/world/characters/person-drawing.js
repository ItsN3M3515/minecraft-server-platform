// Draws a character on two legs, with armour, shield and whatever it holds.
import { picture } from '../canvas.js';
import { clock } from '../clock.js';
import { ITEMS } from './items.js';
import { drawFarLimb, drawLimb } from './limb.js';

const SHOULDER_Y = -23;
const HIP_Y = -12;
const HAND_FROM_ARM_END = 2;
const USUAL_ITEM_TILT = 1.1;
const ARMOUR = '#c9a227';
const ARMOUR_SHINE = '#f2d76b';
const ARMOUR_SHADOW = '#8a6d16';

const helmet = picture(11, 12, [
  [0, 2, 10, 4, ARMOUR],
  [1, 1, 8, 1, ARMOUR_SHINE],
  [0, 6, 3, 3, ARMOUR_SHADOW],
  [4, 0, 2, 2, '#a24bdc'],
]);

export function drawPerson(pen, person) {
  const { kind } = person;
  const swing = strideSwing(person);
  const isArmoured = person.strong && !kind.neverArmoured;

  if (kind.scale !== 1) pen.scale(kind.scale, kind.scale);
  if (person.swimming) pen.rotate(.65 + Math.sin(clock.seconds * 3 + person.x * .01) * .04);

  drawFarLimb(pen, kind.arm, 0, SHOULDER_Y, -swing + (person.farArmShown ?? 0));
  drawFarLimb(pen, kind.leg, -kind.leg.width * .1, HIP_Y, swing);
  pen.drawImage(kind.torso.canvas, -kind.torso.width / 2, -24, kind.torso.width, 12);
  if (isArmoured) drawChestPlate(pen, kind);
  if (person.shield) pen.drawImage(ITEMS.shield.canvas, 1, -21, 8, 11);
  drawLimb(pen, kind.leg, kind.leg.width * .1, HIP_Y, -swing);
  drawHead(pen, person, isArmoured);
  drawNearArm(pen, person, swing + (person.armShown || 0));
}

function strideSwing(person) {
  return Math.sin(person.stride) * .75 * person.walkAmount;
}

function drawChestPlate(pen, kind) {
  const width = kind.torso.width + 2;
  kind.chestPlate ||= paintChestPlate(width);
  pen.drawImage(kind.chestPlate.canvas, -width / 2, -25, width, 10);
}

function paintChestPlate(width) {
  return picture(width, 10, [
    [0, 0, width, 10, ARMOUR],
    [1, 1, width - 2, 2, ARMOUR_SHINE],
    [0, 7, width, 3, ARMOUR_SHADOW],
  ]);
}

function drawHead(pen, person, isArmoured) {
  const { head } = person.kind;
  pen.save();
  pen.translate(0, -24);
  pen.rotate(person.headTilt || 0);
  pen.drawImage(head.canvas, -5, -11, head.width, head.height);
  if (isArmoured) pen.drawImage(helmet.canvas, -5, -11, 11, 12);
  pen.restore();
}

function drawNearArm(pen, person, angle) {
  const { arm } = person.kind;
  if (!person.item) {
    drawLimb(pen, arm, 0, SHOULDER_Y, angle);
    return;
  }

  pen.save();
  pen.translate(0, SHOULDER_Y);
  pen.rotate(angle);
  pen.drawImage(arm.canvas, -arm.width / 2, 0, arm.width, arm.height);
  drawHeldItem(pen, person);
  pen.restore();
}

function drawHeldItem(pen, person) {
  const item = ITEMS[person.item];
  pen.save();
  pen.translate(0, person.kind.arm.height - HAND_FROM_ARM_END);
  pen.rotate(person.itemTilt ?? USUAL_ITEM_TILT);
  const top = -item.height * (item.partAboveHand ?? 1) + 2;
  pen.drawImage(item.canvas, -item.width / 2, top, item.width, item.height);
  pen.restore();
}

// Where in the world the far end of the held item is, for example the tip of a fishing rod.
export function heldItemTip(person) {
  const { kind } = person;
  const item = ITEMS[person.item];
  const armAngle = strideSwing(person) + (person.armShown || 0);
  const itemAngle = armAngle + (person.itemTilt ?? USUAL_ITEM_TILT);
  const armLength = kind.arm.height - HAND_FROM_ARM_END;
  const itemLength = item.height * (item.partAboveHand ?? 1) - 2;

  const handX = -Math.sin(armAngle) * armLength;
  const handY = SHOULDER_Y + Math.cos(armAngle) * armLength;
  const scale = kind.scale || 1;
  return {
    x: person.x + person.facing * scale * (handX + Math.sin(itemAngle) * itemLength),
    y: person.y + person.jumpY + scale * (handY - Math.cos(itemAngle) * itemLength),
  };
}
