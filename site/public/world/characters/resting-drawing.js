// Resting poses for pets: sit (front up, back legs folded), stretch (front low, paws forward) and
// sleep (lying flat, head down).
import { clock } from '../clock.js';
import { drawLimb } from './limb.js';

const BODY_TILT = { sit: -.42, stretch: .24, sleep: 0 };
const HEAD_DOWN_ASLEEP = .35;

export function drawRestingAnimal(pen, animal) {
  if (animal.pose === 'sit' && animal.kind.sitting) {
    drawSittingCat(pen, animal);
    return;
  }

  const { kind, pose } = animal;
  const tilt = BODY_TILT[pose] ?? 0;
  const back = { x: -kind.bodyWidth / 2, y: -kind.legLength + loweredBy(kind, pose) + 1 };
  if (pose === 'sit') drawSittingLegs(pen, kind, back, tilt);
  if (pose === 'stretch') drawStretchedLegs(pen, kind, back, tilt);

  pen.save();
  pen.translate(back.x, back.y);
  pen.rotate(tilt);
  if (kind.tail) drawLimb(pen, kind.tail, 1, -kind.bodyHeight + 1, tailAngle(animal));
  const breathing = pose === 'sleep' ? Math.sin(clock.seconds * 2) * .3 : 0;
  pen.drawImage(kind.body.canvas, 0, -kind.bodyHeight + breathing, kind.bodyWidth, kind.bodyHeight);
  if (animal.collar) drawCollar(pen, animal);
  drawHead(pen, animal, tilt);
  pen.restore();
}

function drawSittingCat(pen, { kind, collar }) {
  pen.drawImage(kind.sitting.canvas, -7, -13, kind.sitting.width, kind.sitting.height);
  if (!collar) return;
  pen.fillStyle = collar;
  pen.fillRect(2, -8, 2, 1);
}

function loweredBy(kind, pose) {
  if (pose === 'sit') return kind.legLength * .6;
  if (pose === 'sleep') return kind.legLength - 1;
  return 0;
}

// How high the tilted body is at a distance from its back end.
function alongBody(back, tilt, distance) {
  return { x: back.x + distance * Math.cos(tilt), y: back.y + distance * Math.sin(tilt) };
}

function drawSittingLegs(pen, kind, back, tilt) {
  const { leg, legLength, legWidth, bodyWidth } = kind;
  pen.drawImage(leg.dark, back.x + 1, -legWidth, legLength, legWidth);
  const front = alongBody(back, tilt, bodyWidth - legWidth - 1);
  pen.drawImage(leg.dark, front.x - legWidth - 1, front.y, legWidth, -front.y);
  pen.drawImage(leg.canvas, front.x, front.y, legWidth, -front.y);
}

function drawStretchedLegs(pen, kind, back, tilt) {
  const { leg, legLength, legWidth, bodyWidth } = kind;
  const rear = alongBody(back, tilt, legWidth + 1);
  pen.drawImage(leg.dark, rear.x - 1, rear.y, legWidth, -rear.y);
  pen.drawImage(leg.canvas, rear.x + 1, rear.y, legWidth, -rear.y);
  const front = alongBody(back, tilt, bodyWidth - 2);
  pen.drawImage(leg.canvas, front.x - 1, -legWidth, legLength + 2, legWidth);
}

function tailAngle({ kind, pose, x }) {
  if (pose === 'sleep') return kind.tailAngle ? 1.65 : 2.3;
  if (pose === 'sit') return (kind.tailAngle ? 1.95 : .5) + Math.sin(clock.seconds * 2 + x) * .15;
  return (kind.tailAngle ?? 1) + Math.sin(clock.seconds * 6 + x) * .3;
}

function drawCollar(pen, { kind, collar }) {
  const isCat = Boolean(kind.sitting);
  pen.fillStyle = collar;
  if (isCat) pen.fillRect(kind.bodyWidth - 2, -kind.bodyHeight, 1, kind.bodyHeight - 1);
  else pen.fillRect(kind.bodyWidth - 3, -kind.bodyHeight + 1, 2, Math.max(2, kind.bodyHeight - 3));
}

function drawHead(pen, { kind, pose, headTilt }, bodyTilt) {
  const drooping = pose === 'sleep' ? HEAD_DOWN_ASLEEP : 0;
  pen.translate(kind.bodyWidth - 1, -kind.bodyHeight + 3);
  pen.rotate(drooping + (headTilt || 0) - bodyTilt * .6);
  pen.drawImage(kind.head.canvas, -2, -6, kind.head.width, kind.head.height);
}
