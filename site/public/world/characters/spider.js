// The spider: its pictures and how it is drawn.
import { picture } from '../canvas.js';
import { drawFarLimb, drawLimb } from './limb.js';

const DARK = '#1d1924';
const RED_EYE = '#e0392d';
const LEGS_PER_SIDE = 4;

const body = picture(14, 9, [
  [0, 0, 14, 9, '#2a2430'],
  [3, 2, 8, 2, '#3f3648'],
]);
const head = picture(8, 7, [
  [0, 0, 8, 7, DARK],
  [4, 2, 2, 2, RED_EYE],
  [6, 3, 2, 2, RED_EYE],
]);
const leg = picture(2, 12, [[0, 0, 2, 12, DARK]]);

export function drawSpider(pen, spider) {
  if (spider.strong) pen.globalAlpha = .55;
  const swing = Math.sin(spider.stride) * .35 * (spider.walkAmount + .15);

  for (let i = 0; i < LEGS_PER_SIDE; i++) {
    const legSwing = i % 2 ? swing : -swing;
    drawFarLimb(pen, leg, -4 + i * 3, -8, .9 - i * .55 + legSwing);
    drawLimb(pen, leg, -4 + i * 3, -8, -.9 + i * .3 - legSwing);
  }
  pen.drawImage(body.canvas, -9, -14, 14, 9);
  pen.drawImage(head.canvas, 3, -13, 8, 7);
}
