// Embers that rise from the lava for ever, and sparks that fly once.
import { pickRandom, randomBetween } from '../numbers.js';
import { groundAt, nether } from './stage.js';

const EMBER_COLOURS = ['#ffb02e', '#ff7a1f', '#ffd35a'];
const FEWEST_EMBERS = 20;
const TELEPORT_SPARKS = 6;

export function makeEmbers() {
  const count = Math.max(FEWEST_EMBERS, Math.round(nether.width / 9));
  nether.embers = Array.from({ length: count }, () => launchEmber({}, true));
}

// New embers start anywhere, so the air is full at once. One that left the picture starts again at the sea.
function launchEmber(ember, isNew) {
  ember.x = randomBetween(0, nether.width);
  ember.y = isNew ? randomBetween(nether.top, nether.height) : nether.seaTop - randomBetween(2, 12);
  ember.speedX = randomBetween(-4, 4);
  ember.speedY = -randomBetween(8, 22);
  ember.size = Math.random() < .2 ? 2 : 1;
  ember.colour = pickRandom(EMBER_COLOURS);
  return ember;
}

export function addTeleportSparks(x, y) {
  for (let i = 0; i < TELEPORT_SPARKS; i++) {
    nether.sparks.push({
      x: x + randomBetween(-3, 3),
      y: y - randomBetween(0, 14),
      speedX: randomBetween(-6, 6),
      speedY: randomBetween(-10, 2),
      gravity: 0,
      colour: '#c084fc',
      size: 1,
      secondsLeft: randomBetween(.3, .8),
    });
  }
}

export function addFireball(ghast) {
  nether.sparks.push({
    x: ghast.x,
    y: ghast.y + 8,
    speedX: ghast.facing * randomBetween(14, 34),
    speedY: 8,
    gravity: 34,
    colour: '#ff7a1f',
    size: 3,
    secondsLeft: Infinity,
  });
}

// `seconds` is 0 when the picture is only drawn again.
export function drawSparks(pen, seconds) {
  nether.sparks = nether.sparks.filter(spark => {
    if (seconds) moveSpark(spark, seconds);
    pen.fillStyle = spark.colour;
    pen.fillRect(spark.x, spark.y, spark.size, spark.size);
    return spark.y < nether.seaTop && spark.y < groundAt(spark.x) && spark.secondsLeft > 0;
  });
}

function moveSpark(spark, seconds) {
  spark.x += spark.speedX * seconds;
  spark.speedY += spark.gravity * seconds;
  spark.y += spark.speedY * seconds;
  spark.secondsLeft -= seconds;
}

export function drawEmbers(pen, seconds) {
  for (const ember of nether.embers) {
    if (seconds) moveEmber(ember, seconds);
    pen.fillStyle = ember.colour;
    pen.fillRect(ember.x, ember.y, ember.size, ember.size);
  }
}

function moveEmber(ember, seconds) {
  ember.x += ember.speedX * seconds;
  ember.y += ember.speedY * seconds;
  const hasLeft = ember.y < nether.top || ember.x < 0 || ember.x > nether.width;
  if (hasLeft) launchEmber(ember, false);
}
