// Things that fly through the air: arrows, the seeker's glowing orb and the angler's fish.
import { hurt } from '../actors/hurt.js';
import { clock } from '../clock.js';
import { landTop, screenX, view } from '../view.js';
import { burst } from './particles.js';

const ARROW_SPEED = 210;
const ARROW_GRAVITY = 240;

const shots = [];

// { x, y, speedX, speedY, gravity, secondsLeft, kind: 'arrow' | 'orb' | 'fish', target }
export function addShot(shot) {
  shots.push(shot);
}

// Aims so that the shot lands exactly at (x, y). `target` is the actor who gets hurt there.
export function shoot(from, x, y, { kind = 'arrow', speed = ARROW_SPEED, gravity = ARROW_GRAVITY, target } = {}) {
  const startX = from.x + from.facing * 12;
  const startY = from.y - 22;
  const seconds = Math.max(.08, Math.abs(x - startX) / speed);
  addShot({
    x: startX,
    y: startY,
    speedX: (x - startX) / seconds,
    speedY: (y - startY) / seconds - .5 * gravity * seconds,
    gravity,
    secondsLeft: seconds,
    kind,
    target,
  });
}

export function moveShots(seconds) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i];
    shot.x += shot.speedX * seconds;
    shot.y += shot.speedY * seconds;
    shot.speedY += shot.gravity * seconds;
    if ((shot.secondsLeft -= seconds) > 0) continue;
    land(shot);
    shots.splice(i, 1);
  }
}

function land(shot) {
  if (shot.target) hurt(shot.target, 1, Math.sign(shot.speedX) || 1);
  else if (shot.kind === 'arrow') burst(shot.x, shot.y, ['#d9b945', '#a88b58'], 4, 30);
}

export function drawShots() {
  const { pen, scale } = view;
  for (const shot of shots) {
    pen.save();
    pen.translate(screenX(shot.x), landTop() + shot.y * scale);
    pen.scale(scale, scale);
    if (shot.kind === 'orb') drawOrb(pen);
    else if (shot.kind === 'fish') drawFish(pen);
    else drawArrow(pen, shot);
    pen.restore();
  }
}

function drawOrb(pen) {
  const radius = 3 + Math.sin(clock.seconds * 12);
  pen.fillStyle = '#2f9e6a';
  pen.fillRect(-radius, -radius, radius * 2, radius * 2);
  pen.fillStyle = '#0f2f2a';
  pen.fillRect(-1.5, -1.5, 3, 3);
}

function drawFish(pen) {
  pen.fillStyle = '#7fb6f0';
  pen.fillRect(-5, -1.5, 10, 3);
}

function drawArrow(pen, shot) {
  pen.rotate(Math.atan2(shot.speedY, shot.speedX));
  pen.fillStyle = '#6b4f2a';
  pen.fillRect(-7, -.6, 12, 1.2);
  pen.fillStyle = '#d6dde2';
  pen.fillRect(5, -1.2, 3, 2.4);
  pen.fillStyle = '#efefef';
  pen.fillRect(-8, -1.4, 2.5, 2.8);
}
