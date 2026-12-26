// Draws one frame of the Nether, from back to front.
import { wrap } from '../numbers.js';
import { drawCreature, drawNames } from './creature-drawing.js';
import { moveCreature } from './creature-movement.js';
import { drawEmbers, drawSparks } from './sparks.js';
import { groundAt, nether } from './stage.js';

const LAVA_FALL_COLOURS = ['#ffb02e', '#ff8f1f', '#ffd35a'];
const PORTAL_COLOURS = ['#3b1670', '#5b2594', '#a24bdc', '#7c3aed'];

// With 0 seconds nothing moves; the picture is only drawn again.
export function drawNether(seconds) {
  const { pen } = nether;
  if (!pen || !nether.scenery) return;
  nether.seconds += seconds;
  pen.setTransform(nether.density, 0, 0, nether.density, 0, 0);
  pen.imageSmoothingEnabled = false;
  pen.drawImage(nether.backWall, 0, 0);
  drawLavaFalls(pen);
  drawLavaSea(pen);
  pen.drawImage(nether.scenery, 0, 0);
  drawLights(pen);
  drawPortal(pen);
  for (const creature of nether.creatures) {
    if (seconds) moveCreature(creature, seconds);
    else if (creature.way === 'hover') returnToCenter(creature);
    drawCreature(creature);
  }
  drawSparks(pen, seconds);
  drawEmbers(pen, seconds);
  drawNames();
}

function returnToCenter(creature) {
  creature.x = creature.centerX;
  creature.y = creature.centerY;
}

function drawLavaFalls(pen) {
  for (const { x, top, bottom } of nether.lavaFalls) {
    for (let y = top; y < bottom; y += 3) {
      pen.fillStyle = LAVA_FALL_COLOURS[wrap(Math.floor((y - nether.seconds * 70) / 3), 3)];
      pen.fillRect(x, y, 3, 3);
    }
  }
}

function drawLavaSea(pen) {
  for (let x = 0; x < nether.width; x += 2) {
    if (groundAt(x) <= nether.seaTop) continue;
    const top = nether.seaTop + Math.round(Math.sin(x * .13 + nether.seconds * 1.5));
    pen.fillStyle = '#d9481a';
    pen.fillRect(x, top, 2, nether.height - top);
    pen.fillStyle = '#ff8f1f';
    pen.fillRect(x, top, 2, 3);
    pen.fillStyle = '#ffd35a';
    pen.fillRect(x, top, 2, 1);
  }
}

function drawLights(pen) {
  for (const { x, y, width, height, colour, flicker } of nether.lights) {
    pen.globalAlpha = .65 + .35 * Math.sin(nether.seconds * 3 + flicker);
    pen.fillStyle = colour;
    pen.fillRect(x, y, width, height);
  }
  pen.globalAlpha = 1;
}

function drawPortal(pen) {
  const { x: left, y: top, width, height } = nether.portal;
  for (let y = top; y < top + height; y += 2) {
    for (let x = left; x < left + width; x += 2) {
      const swirl = Math.sin((x + y) * .13 + nether.seconds * 2) * 5;
      pen.fillStyle = PORTAL_COLOURS[wrap(Math.floor(x * 3 + y * 5 + swirl), 4)];
      pen.fillRect(x, y, 2, 2);
    }
  }
}
