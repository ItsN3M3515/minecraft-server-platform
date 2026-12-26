// Moves the whole scene one frame. The order counts: every step may draw from the same series of random numbers.
import { updateActors } from '../actors/update.js';
import { glowStrongMonsters } from '../brains/monsters.js';
import { clock } from '../clock.js';
import { fadeFlash } from '../effects/flash.js';
import { updateLightning } from '../effects/lightning.js';
import { addParticle, moveParticles } from '../effects/particles.js';
import { moveShots } from '../effects/shots.js';
import { runTimers } from '../effects/timers.js';
import { chimneys } from '../land/buildings.js';
import { pickRandom, randomBetween } from '../numbers.js';
import { updateSky } from '../sky/sky.js';
import { cruise } from './pan-control.js';
import { moveParallax } from './parallax.js';

const SMOKE_PUFFS_PER_SECOND = 2.2;
const SMOKE_COLOURS = ['#d9d9d9', '#bdbdbd'];

export function moveScene(seconds) {
  clock.frameSeconds = seconds;
  clock.seconds += seconds;
  cruise(seconds);
  updateSky();
  runTimers(seconds);
  fadeFlash(seconds);
  updateLightning(seconds);
  glowStrongMonsters(seconds);
  updateActors(seconds);
  moveShots(seconds);
  moveParticles(seconds);
  smokeChimneys(seconds);
  moveParallax(seconds);
}

function smokeChimneys(seconds) {
  if (Math.random() >= seconds * SMOKE_PUFFS_PER_SECOND) return;
  for (const chimney of chimneys) {
    if (Math.random() < .6) addSmoke(chimney);
  }
}

function addSmoke(chimney) {
  addParticle({
    x: chimney.x + randomBetween(-3, 3),
    y: chimney.y,
    speedX: randomBetween(2, 10),
    speedY: randomBetween(-22, -12),
    secondsLeft: randomBetween(1.2, 2.4),
    fullLife: 2.4,
    colour: pickRandom(SMOKE_COLOURS),
    size: randomBetween(3, 5),
    gravity: -4,
  });
}
