// The sky behind the land: its colours, the sun, the moon, the stars and the clock, all ordinary page elements.
import { clamp, wrap } from '../numbers.js';
import { lightAt } from './colours.js';
import { currentSeason, isFullMoon, isStormy, minutesToday, moonPhase } from './time.js';

const MINUTES_BETWEEN_UPDATES = .25;
const HALF_DAY_MINUTES = 720;
const SUN_START_MINUTE = 360;
const MOON_START_MINUTE = 1080;
const MOON_SIZE = 96;
const SEASON_COLOURS = ['#e2f6ff', '#ffb6cd', '#ffe887', '#ec8834'];

// What the drawing of the land needs to know about the light: 0 is none and 1 is full.
export const sky = { warmth: 0, darkness: 0, seasonColour: undefined };

const elements = { sky: null, stars: null, sun: null, moon: null, distantLayers: [] };
let lastMinute = -1;

// False when this page has no sky.
export function findSky() {
  elements.sky = document.querySelector('#sky');
  elements.stars = document.querySelector('.stars');
  elements.sun = document.querySelector('.sun');
  elements.moon = document.querySelector('.moon');
  elements.distantLayers = [...document.querySelectorAll('.layer, .clouds')];
  return Boolean(elements.sky);
}

export function updateSky(isForced) {
  const minute = minutesToday();
  if (!isForced && Math.abs(minute - lastMinute) < MINUTES_BETWEEN_UPDATES) return;
  lastMinute = minute;

  const stormy = isStormy();
  const light = lightAt(minute, stormy);
  paintBands(light.bands);
  sky.warmth = light.warmth;
  sky.darkness = 1 - light.daylight;
  sky.seasonColour = SEASON_COLOURS[currentSeason()];

  elements.stars.style.opacity = stormy ? 0 : clamp(1 - light.daylight * 2.4);
  moveSunAndMoon(minute, stormy);
  paintMoonPhase();
  lightDistantLayers(light, stormy);
  writeClock(minute);
}

function paintBands(bands) {
  const stops = bands.map((colour, band) => `rgb(${colour}) ${band * 10}% ${(band + 1) * 10}%`);
  elements.sky.style.backgroundImage = `linear-gradient(${stops.join(',')})`;
}

function moveSunAndMoon(minute, stormy) {
  const sunProgress = (minute - SUN_START_MINUTE) / HALF_DAY_MINUTES;
  const moonProgress = wrap(minute - MOON_START_MINUTE, HALF_DAY_MINUTES * 2) / HALF_DAY_MINUTES;
  const isSunUp = !stormy && sunProgress > -.08 && sunProgress < 1.08;
  const isMoonUp = !stormy && moonProgress < 1.08;
  placeOnArc(elements.sun, clamp(sunProgress, -.1, 1.1), isSunUp);
  placeOnArc(elements.moon, clamp(moonProgress, -.1, 1.1), isMoonUp);
}

function placeOnArc(element, progress, isUp) {
  const x = (.08 + .84 * progress) * innerWidth;
  const y = elements.sky.offsetHeight * (.92 - .84 * Math.sin(Math.PI * progress));
  element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  element.style.opacity = isUp ? 1 : 0;
}

function paintMoonPhase() {
  const phase = moonPhase();
  const litPart = 1 - Math.abs(phase - .5) * 2;
  const shadow = Math.round((1 - litPart) * MOON_SIZE) * (phase < .5 ? 1 : -1);
  const halo = isFullMoon() ? '18px #dfe6f044, 0 0 0 36px #dfe6f01a' : '12px #dfe6f022';
  elements.moon.style.boxShadow = `inset ${shadow}px 0 0 #0c1233, inset 24px 24px 0 #c4cddb,`
    + ` inset -12px -12px 0 #eef2f8, 0 0 0 ${halo}`;
}

function lightDistantLayers({ daylight, warmth }, stormy) {
  const hillFilter = `brightness(${(.34 + .66 * daylight).toFixed(3)})`
    + ` saturate(${(.62 + .38 * daylight).toFixed(3)}) sepia(${(warmth * .28).toFixed(3)})`;
  const cloudBrightness = (.30 + .70 * daylight) * (stormy ? .62 : 1);
  const cloudFilter = `brightness(${cloudBrightness.toFixed(3)}) sepia(${(warmth * .5).toFixed(3)})`;
  for (const layer of elements.distantLayers) {
    layer.style.filter = layer.classList.contains('clouds') ? cloudFilter : hillFilter;
  }
}

function writeClock(minute) {
  const clock = document.querySelector('#world-clock span');
  if (!clock) return;
  const hours = String(Math.floor(minute / 60)).padStart(2, '0');
  const minutes = String(Math.floor(minute % 60)).padStart(2, '0');
  clock.textContent = `${hours}:${minutes}`;
}
