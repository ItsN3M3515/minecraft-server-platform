// Light and darkness over the scene: the colour of the evening, torches at night, lava in the caves and the portal.
import { newCanvas } from '../canvas.js';
import { clock } from '../clock.js';
import { BLOCK_SIZE, columnCenter, rowTop } from '../grid.js';
import { PORTAL_CENTER } from '../land/buildings.js';
import { caverns } from '../land/caverns.js';
import { lights } from '../land/picture.js';
import { clamp, wrap } from '../numbers.js';
import { sky } from '../sky/sky.js';
import { landTop, screenX, view } from '../view.js';

const HALO_SIZE = 96;
const NIGHT_SHADOW = .58;
const TORCH_HALO = [[0, 'rgba(255,190,90,.9)'], [.35, 'rgba(255,160,60,.28)'], [1, 'rgba(255,140,40,0)']];
const PORTAL_HALO = [[0, 'rgba(162,75,220,.75)'], [1, 'rgba(91,37,148,0)']];

let torchHalo;
let portalHalo;

export function paintHalos() {
  torchHalo = paintHalo(TORCH_HALO);
  portalHalo = paintHalo(PORTAL_HALO);
}

function paintHalo(colourStops) {
  const canvas = newCanvas(HALO_SIZE, HALO_SIZE);
  const pen = canvas.getContext('2d');
  const middle = HALO_SIZE / 2;
  const gradient = pen.createRadialGradient(middle, middle, 2, middle, middle, middle);
  for (const [position, colour] of colourStops) gradient.addColorStop(position, colour);
  pen.fillStyle = gradient;
  pen.fillRect(0, 0, HALO_SIZE, HALO_SIZE);
  return canvas;
}

// Colours only what is already drawn, so the sky behind the land keeps its own colours.
export function tintLand() {
  const { pen } = view;
  const shadow = nightShadow();
  pen.globalCompositeOperation = 'source-atop';
  if (shadow > .01) coverWith(`rgba(10,14,46,${shadow.toFixed(3)})`);
  if (sky.warmth > .01) coverWith(`rgba(255,140,60,${(.16 * sky.warmth).toFixed(3)})`);
  pen.globalCompositeOperation = 'source-over';
}

function nightShadow() {
  return NIGHT_SHADOW * sky.darkness;
}

function coverWith(colour) {
  view.pen.fillStyle = colour;
  view.pen.fillRect(0, 0, view.width, view.height);
}

export function drawNightLights() {
  const shadow = nightShadow();
  if (shadow <= .08) return;
  const { pen, scale } = view;
  const size = 72 * scale;
  pen.globalCompositeOperation = 'lighter';
  pen.globalAlpha = clamp(shadow * 1.5);
  for (const [column, row] of lights.values()) {
    const x = screenX((column + .5) * BLOCK_SIZE);
    if (x <= -size || x >= view.width + size) continue;
    pen.drawImage(torchHalo, x - size / 2, landTop() + (rowTop(row) + 8) * scale - size / 2, size, size);
  }
  pen.globalAlpha = 1;
  pen.globalCompositeOperation = 'source-over';
}

export function drawPortalLight() {
  const { pen, scale } = view;
  const x = screenX(columnCenter(PORTAL_CENTER));
  if (x <= -120 * scale || x >= view.width + 120 * scale) return;
  const size = 150 * scale;
  pen.globalCompositeOperation = 'lighter';
  pen.globalAlpha = .35 + .45 * sky.darkness;
  pen.drawImage(portalHalo, x - size / 2, landTop() + rowTop(9) * scale - size / 2, size, size);
  pen.globalAlpha = 1;
  pen.globalCompositeOperation = 'source-over';
}

// Pixel embers and reflected light use the cached torch halo, even at noon.
export function drawCaveLight() {
  const { pen, scale } = view;
  const y = landTop() + rowTop(2) * scale;
  pen.save();
  for (const cavern of caverns) {
    const x = Math.round(screenX(columnCenter(cavern + 4)));
    if (x < -90 * scale || x > view.width + 90 * scale) continue;
    drawLavaPool(x, y);
    drawLavaGlow(x, y, cavern);
    drawCaveEmbers(x, y, cavern);
    drawOreTwinkle(x, y, cavern);
  }
  pen.restore();
}

function drawLavaPool(x, y) {
  const { pen, scale } = view;
  pen.globalAlpha = 1;
  pen.fillStyle = '#b43813';
  pen.fillRect(x - 24 * scale, y + 11 * scale, 64 * scale, 5 * scale);
  pen.fillStyle = '#ff9526';
  pen.fillRect(x - 21 * scale, y + 10 * scale, 56 * scale, 3 * scale);
}

function drawLavaGlow(x, y, cavern) {
  const { pen, scale } = view;
  pen.globalAlpha = .55 + .08 * Math.sin(clock.seconds * 4 + cavern) + .05 * Math.sin(clock.seconds * 7 + cavern);
  pen.drawImage(torchHalo, x - 48 * scale, y - 40 * scale, 96 * scale, 96 * scale);
  pen.drawImage(torchHalo, x - 60 * scale, y - 38 * scale, 56 * scale, 56 * scale);
}

function drawCaveEmbers(x, y, cavern) {
  const { pen, scale } = view;
  pen.fillStyle = '#ffdf70';
  for (let i = 0; i < 3; i++) {
    const lift = Math.floor(wrap(clock.seconds * 6 + cavern + i * 9, 24));
    pen.fillRect(x + (i * 16 - 12) * scale, y + (10 - lift) * scale, 2 * scale, 2 * scale);
  }
}

function drawOreTwinkle(x, y, cavern) {
  const { pen, scale } = view;
  pen.globalAlpha = Math.max(0, Math.sin(clock.seconds * 1.3 + cavern)) ** 12;
  pen.fillStyle = '#fff';
  pen.fillRect(x + 29 * scale, y - 25 * scale, 7 * scale, scale);
  pen.fillRect(x + 32 * scale, y - 28 * scale, scale, 7 * scale);
}
