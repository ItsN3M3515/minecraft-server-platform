// Small coloured squares that fly, fall and fade: smoke, sparks, dirt and splashes.
import { clamp, pickRandom, randomBetween } from '../numbers.js';
import { landTop, screenX, view } from '../view.js';

const GREY_SMOKE = ['#d9d9d9', '#bdbdbd', '#efefef'];

const particles = [];

// { x, y, speedX, speedY, secondsLeft, fullLife, colour, size, gravity }; a particle fades near the end of its life.
export function addParticle(particle) {
  particles.push(particle);
}

export function burst(x, y, colours, count = 8, spread = 60) {
  for (let i = 0; i < count; i++) {
    addParticle({
      x,
      y,
      speedX: randomBetween(-spread, spread) * .5,
      speedY: randomBetween(-spread, -spread * .2),
      secondsLeft: randomBetween(.4, .9),
      fullLife: .9,
      colour: Array.isArray(colours) ? pickRandom(colours) : colours,
      size: randomBetween(1.5, 3),
      gravity: 220,
    });
  }
}

export function puff(x, y, colours = GREY_SMOKE) {
  for (let i = 0; i < 10; i++) {
    addParticle({
      x: x + randomBetween(-8, 8),
      y: y - randomBetween(0, 24),
      speedX: randomBetween(-12, 12),
      speedY: randomBetween(-30, -8),
      secondsLeft: randomBetween(.5, 1.1),
      fullLife: 1.1,
      colour: pickRandom(colours),
      size: randomBetween(3, 5),
      gravity: -20,
    });
  }
}

export function moveParticles(seconds) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i];
    particle.secondsLeft -= seconds;
    if (particle.secondsLeft <= 0) {
      particles.splice(i, 1);
      continue;
    }
    particle.x += particle.speedX * seconds;
    particle.y += particle.speedY * seconds;
    particle.speedY += particle.gravity * seconds;
  }
}

export function drawParticles() {
  const { pen, scale } = view;
  const top = landTop();
  for (const particle of particles) {
    const size = particle.size * scale;
    pen.globalAlpha = clamp(particle.secondsLeft / (particle.fullLife * .6));
    pen.fillStyle = particle.colour;
    pen.fillRect(screenX(particle.x), top + particle.y * scale, size, size);
  }
  pen.globalAlpha = 1;
}
