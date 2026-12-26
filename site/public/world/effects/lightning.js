// Lightning while the server cannot be reached: where it strikes, the fire it leaves and how it is drawn.
import { actors, showEmote } from '../actors/actors.js';
import { hurt } from '../actors/hurt.js';
import { WORLD_WIDTH, columnAt, rowTop } from '../grid.js';
import { BLOCKS } from '../land/blocks.js';
import { changeBlock } from '../land/picture.js';
import { frontLayer, groundRow } from '../land/terrain.js';
import { blend, pickRandom, randomBetween, wrap } from '../numbers.js';
import { isStormy } from '../sky/time.js';
import { landTop, screenX, view } from '../view.js';
import { startFlash } from './flash.js';
import { addParticle, burst } from './particles.js';
import { after } from './timers.js';

const BOLT_SECONDS = .24;
const FIRE_SECONDS = 2.6;
const SCORCHED_SECONDS = 30;
const DANGER_RADIUS = 70;
const FIRE_COLOURS = ['#ffb02e', '#e0392d', '#fff3b0', '#6b6b6b'];

export const bolts = [];
const fires = [];
let secondsToNextBolt = 3;

export function updateLightning(seconds) {
  if (isStormy() && (secondsToNextBolt -= seconds) <= 0) {
    strike();
    secondsToNextBolt = randomBetween(3.5, 9);
  }
  for (let i = bolts.length - 1; i >= 0; i--) {
    if ((bolts[i].secondsLeft -= seconds) <= 0) bolts.splice(i, 1);
  }
  burnFires(seconds);
}

function burnFires(seconds) {
  for (let i = fires.length - 1; i >= 0; i--) {
    const fire = fires[i];
    if ((fire.secondsLeft -= seconds) <= 0) fires.splice(i, 1);
    else if (Math.random() < seconds * 22) addFlame(fire);
  }
}

function addFlame(fire) {
  addParticle({
    x: fire.x + randomBetween(-7, 7),
    y: fire.y - randomBetween(0, 4),
    speedX: randomBetween(-6, 6),
    speedY: randomBetween(-46, -20),
    secondsLeft: randomBetween(.3, .7),
    fullLife: .7,
    colour: pickRandom(FIRE_COLOURS),
    size: randomBetween(2, 4),
    gravity: -30,
  });
}

export function strike() {
  const screenPosition = randomBetween(view.width * .08, view.width * .92);
  const x = wrap(view.left + screenPosition / view.scale, WORLD_WIDTH);
  const column = columnAt(x);
  const row = groundRow(column);
  const y = rowTop(row);

  addBolt(x, y);
  startFlash(.9);
  after(.1, () => startFlash(.6));
  hitGround(x, y, column, row);
  for (const actor of actors) scare(actor, x);
}

function addBolt(x, y) {
  const top = -landTop() / view.scale;
  const main = jaggedLine({ x: x + randomBetween(-70, 70), y: top }, { x, y }, 15);
  const fork = main[7];
  const forkEnd = { x: fork.x + randomBetween(-90, 90), y: fork.y + randomBetween(50, 110) };
  bolts.push({ lines: [main, jaggedLine(fork, forkEnd, 5)], secondsLeft: BOLT_SECONDS });
}

function jaggedLine(from, to, steps) {
  return Array.from({ length: steps + 1 }, (_, step) => {
    const progress = step / steps;
    const isBetween = step > 0 && step < steps;
    return {
      x: blend(from.x, to.x, progress) + (isBetween ? randomBetween(-16, 16) : 0),
      y: blend(from.y, to.y, progress),
    };
  });
}

function hitGround(x, y, column, row) {
  const block = frontLayer[column][row];
  if (block === BLOCKS.WATER || block === BLOCKS.ICE) {
    burst(x, y, ['#bcdcff', '#ffffff'], 12, 70);
    return;
  }

  burst(x, y, ['#fff3b0', '#ffffff', '#a24bdc'], 14, 90);
  fires.push({ x, y, secondsLeft: FIRE_SECONDS });
  const canScorch = block === BLOCKS.GRASS || block === BLOCKS.FOREST_GRASS || block === BLOCKS.SNOW;
  if (!canScorch) return;
  changeBlock(frontLayer, column, row, BLOCKS.DIRT);
  after(SCORCHED_SECONDS, () => {
    if (frontLayer[column][row] === BLOCKS.DIRT) changeBlock(frontLayer, column, row, block);
  });
}

function scare(actor, x) {
  if (actor.hidden || Math.abs(actor.x - x) > DANGER_RADIUS) return;
  if (actor.health !== undefined) {
    hurt(actor, 2, Math.sign(actor.x - x) || 1);
    return;
  }
  actor.fallSpeed = -140;
  showEmote(actor, 'alert', 1.2);
}

export function drawLightning() {
  if (!bolts.length) return;
  view.pen.globalCompositeOperation = 'lighter';
  for (const { lines: [main, fork] } of bolts) {
    drawBoltLine(main, 7, 2.2);
    drawBoltLine(fork, 3, 1);
  }
  view.pen.globalCompositeOperation = 'source-over';
}

// A wide violet glow with a thin white line on top.
function drawBoltLine(line, glowWidth, coreWidth) {
  const { pen, scale } = view;
  pen.lineJoin = 'miter';
  traceLine(line);
  pen.strokeStyle = 'rgba(167,139,250,.55)';
  pen.lineWidth = glowWidth * scale;
  pen.stroke();
  traceLine(line);
  pen.strokeStyle = '#ffffff';
  pen.lineWidth = coreWidth * scale;
  pen.stroke();
}

function traceLine(line) {
  const { pen, scale } = view;
  const startX = screenX(line[0].x);
  pen.beginPath();
  line.forEach((point, index) => {
    const x = startX + (point.x - line[0].x) * scale;
    const y = landTop() + point.y * scale;
    if (index) pen.lineTo(x, y);
    else pen.moveTo(x, y);
  });
}
