// The creeper: its pictures and how it is drawn while it walks, hisses and swells.
import { paintedPart } from '../canvas.js';
import { clock } from '../clock.js';
import { drawFarLimb, drawLimb } from './limb.js';

const GREENS = ['#5fa34a', '#4f8f3e', '#6fb85a', '#3f7a33', '#82c56c'];
const FACE = '#16121e';
const HISS_SPEED = 28;

const body = paintedPart(6, 13, paint => {
  paintSpeckles(paint, 6, 13, (x, y) => x * 7 + y * 13 + x * y);
});
const head = paintedPart(8, 8, paint => {
  paintSpeckles(paint, 8, 8, (x, y) => x * 11 + y * 5 + x * y);
  paint(5, 2, 2, 2, FACE);
  paint(6, 4, 2, 1, FACE);
  paint(5, 5, 3, 2, FACE);
  paint(5, 7, 1, 1, FACE);
});
const leg = paintedPart(3, 5, paint => {
  paintSpeckles(paint, 3, 5, (x, y) => x * 3 + y * 7);
});

function paintSpeckles(paint, width, height, mix) {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) paint(x, y, 1, 1, GREENS[mix(x, y) % GREENS.length]);
  }
}

export function drawCreeper(pen, creeper) {
  const swing = Math.sin(creeper.stride) * .6 * creeper.walkAmount;
  const swelling = creeper.hissing ? 1 + Math.sin(clock.seconds * HISS_SPEED) * .08 : 1;

  drawFarLimb(pen, leg, -2, -5, swing);
  drawFarLimb(pen, leg, 2, -5, -swing);
  drawLimb(pen, leg, -2, -5, -swing);
  drawLimb(pen, leg, 2, -5, swing);

  pen.save();
  pen.translate(0, -5);
  pen.scale(swelling, swelling);
  pen.drawImage(body.canvas, -3, -13, 6, 13);
  pen.drawImage(head.canvas, -4, -21, 8, 8);
  if (creeper.hissing) drawWhiteBlink(pen);
  pen.restore();
}

function drawWhiteBlink(pen) {
  pen.globalAlpha = .4 + .4 * Math.sin(clock.seconds * HISS_SPEED);
  pen.fillStyle = '#ffffff';
  pen.fillRect(-4, -21, 8, 21);
  pen.globalAlpha = 1;
}
