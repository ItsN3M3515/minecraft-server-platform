// Draws the creatures, players and pets of the Nether, and the players' names.
import { nether } from './stage.js';

const STEPS_PER_SECOND = 6;
const FLAMES = 6;

export function drawCreature(creature) {
  const { pen } = nether;
  const isOffline = creature.person && !creature.person.online;
  const picture = pictureOf(creature);
  const top = creature.way === 'hover'
    ? creature.y - picture.height / 2
    : creature.y + creature.hopHeight - picture.height;
  pen.save();
  pen.translate(Math.round(creature.x), Math.round(top));
  pen.scale(creature.facing, 1);
  if (isOffline) pen.globalAlpha = .75;
  pen.drawImage(picture, -Math.floor(picture.width / 2), 0);
  pen.restore();
  if (creature.kind === 'blaze') drawFlames(pen, creature);
}

function pictureOf({ person, pictures, moving, way, seconds }) {
  if (person) return person.online ? person.figure : person.greyFigure;
  const isAnimated = moving || way === 'hover';
  return pictures[isAnimated ? Math.floor(seconds * STEPS_PER_SECOND) % 2 : 0];
}

function drawFlames(pen, { x, y, seconds }) {
  for (let i = 0; i < FLAMES; i++) {
    const angle = seconds * 2.4 + i * Math.PI / 3;
    const flameX = Math.round(x + Math.cos(angle) * 7);
    const flameY = Math.round(y + 1 + Math.sin(angle) * 3 + (i % 2) * 2);
    pen.fillStyle = '#f2c744';
    pen.fillRect(flameX, flameY, 1, 3);
  }
}

// Drawn in page pixels, so the letters stay sharp.
export function drawNames() {
  const { pen, zoom, density, creatures } = nether;
  pen.setTransform(density / zoom, 0, 0, density / zoom, 0, 0);
  pen.font = '12px Monocraft, monospace';
  pen.textAlign = 'center';
  for (const { person, x, y } of creatures) {
    if (person) drawName(pen, person, x * zoom, (y - 16) * zoom);
  }
}

function drawName(pen, { name, online }, x, y) {
  const { width } = pen.measureText(name);
  pen.fillStyle = 'rgba(0,0,0,.6)';
  pen.fillRect(x - width / 2 - 4, y - 12, width + 8, 17);
  pen.fillStyle = online ? '#fff' : '#b4b4b4';
  pen.fillText(name, x, y);
}
