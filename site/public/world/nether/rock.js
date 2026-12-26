// Paints the back wall of the Nether, the glow above the lava, and the rock of the ground and the ceiling.
import { shaded } from '../canvas.js';
import { BIOMES, biomeOf } from './biomes.js';
import { CELL, nether } from './stage.js';

const GLOW_BANDS = 5;
const CEILING_BRIGHTNESS = .72;

export function paintBackWall(pen, columns, random) {
  for (let column = 0; column < columns; column++) {
    const colours = BIOMES[biomeOf(column, columns)].back;
    for (let y = 0; y < nether.height; y += CELL) {
      pen.fillStyle = colours[Math.floor(random() * 2)];
      pen.fillRect(column * CELL, y, CELL, CELL);
    }
  }
  paintDistantPillars(pen, random);
  paintLavaGlow(pen);
}

function paintDistantPillars(pen, random) {
  pen.fillStyle = 'rgba(0,0,0,.26)';
  for (let x = 0; x < nether.width; x += 12 + Math.floor(random() * 26)) {
    const height = 40 + Math.floor(random() * 90);
    const width = 8 + Math.floor(random() * 16);
    pen.fillRect(x, nether.seaTop - height, width, height);
  }
}

function paintLavaGlow(pen) {
  for (let band = 0; band < GLOW_BANDS; band++) {
    pen.fillStyle = `rgba(255,110,30,${.04 + band * .03})`;
    pen.fillRect(0, nether.seaTop - (GLOW_BANDS - band) * 12, nether.width, 12);
  }
}

export function paintRock(paint, ceiling, random) {
  const columns = ceiling.length;
  for (let column = 0; column < columns; column++) {
    const { rock, top } = BIOMES[biomeOf(column, columns)];
    const randomRock = () => rock[Math.floor(random() * 3)];
    const ground = nether.ground[column];
    for (let y = ground; y < nether.height; y += CELL) {
      const isSurface = y === ground && y < nether.seaTop;
      paint(column * CELL, y, CELL, CELL, isSurface ? top : randomRock());
    }
    for (let y = 0; y < ceiling[column]; y += CELL) {
      paint(column * CELL, y, CELL, CELL, shaded(randomRock(), CEILING_BRIGHTNESS));
    }
  }
}
