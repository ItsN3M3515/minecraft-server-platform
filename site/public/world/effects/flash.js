// The flash of light over the whole scene after lightning or an explosion.
import { view } from '../view.js';

const FADE_PER_SECOND = 2.4;

let strength = 0;

export function startFlash(newStrength) {
  strength = newStrength;
}

export function stopFlash() {
  strength = 0;
}

export function fadeFlash(seconds) {
  strength = Math.max(0, strength - seconds * FADE_PER_SECOND);
}

export function drawFlash() {
  if (strength <= .01) return;
  view.pen.fillStyle = `rgba(255,240,200,${(.42 * strength).toFixed(3)})`;
  view.pen.fillRect(0, 0, view.width, view.height);
}
