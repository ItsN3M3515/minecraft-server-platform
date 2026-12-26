// Draws an animal on four legs while it stands or walks.
import { clock } from '../clock.js';
import { drawFarLimb, drawLimb } from './limb.js';
import { drawRestingAnimal } from './resting-drawing.js';

export const BABY_SCALE = .62;

export function drawAnimal(pen, animal) {
  if (animal.baby) pen.scale(BABY_SCALE, BABY_SCALE);
  if (animal.pose) {
    drawRestingAnimal(pen, animal);
    return;
  }

  const { kind } = animal;
  const swing = Math.sin(animal.stride) * .55 * animal.walkAmount;
  const legX = kind.bodyWidth / 2 - kind.legWidth;
  const bodyTop = -kind.legLength - kind.bodyHeight;
  const bounce = Math.sin(animal.stride * 2) * .4 * animal.walkAmount;

  drawFarLimb(pen, kind.leg, -legX + 2, -kind.legLength, swing);
  drawFarLimb(pen, kind.leg, legX - 2, -kind.legLength, -swing);
  pen.drawImage(kind.body.canvas, -kind.bodyWidth / 2, bodyTop + 1 + bounce, kind.bodyWidth, kind.bodyHeight);
  drawLimb(pen, kind.leg, -legX, -kind.legLength, -swing);
  drawLimb(pen, kind.leg, legX, -kind.legLength, swing);
  if (kind.tail) drawLimb(pen, kind.tail, -kind.bodyWidth / 2, bodyTop + 2, waggingTailAngle(animal));
  if (animal.collar) drawCollar(pen, animal, bodyTop);
  drawHead(pen, animal, bodyTop);
}

function waggingTailAngle({ kind, x, walkAmount }) {
  const speed = kind.tailAngle ? 3 : 8;
  return (kind.tailAngle ?? 1) + Math.sin(clock.seconds * speed + x) * .35 * (walkAmount * .5 + .5);
}

function drawCollar(pen, { kind, collar }, bodyTop) {
  const neck = kind.bodyWidth / 2;
  const isCat = Boolean(kind.sitting);
  pen.fillStyle = collar;
  if (isCat) pen.fillRect(neck - 2, bodyTop + 1, 1, kind.bodyHeight - 1);
  else pen.fillRect(neck - 3, bodyTop + 2, 2, Math.max(2, kind.bodyHeight - 3));
}

function drawHead(pen, { kind, headTilt }, bodyTop) {
  pen.save();
  pen.translate(kind.bodyWidth / 2 - 1, bodyTop + 4);
  pen.rotate(headTilt || 0);
  pen.drawImage(kind.head.canvas, -2, -6, kind.head.width, kind.head.height);
  pen.restore();
}
