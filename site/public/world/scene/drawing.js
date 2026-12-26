// Draws one frame of the scene, from back to front.
import { actors } from '../actors/actors.js';
import { drawFlash } from '../effects/flash.js';
import { drawLightning } from '../effects/lightning.js';
import { drawParticles } from '../effects/particles.js';
import { drawShots } from '../effects/shots.js';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../grid.js';
import { zoomedLand } from '../land/picture.js';
import { wrap } from '../numbers.js';
import { isStormy } from '../sky/time.js';
import { landTop, view } from '../view.js';
import { drawActor } from './actor-drawing.js';
import { drawMiningCracks, drawPortalSurface, drawSeasonFlecks } from './land-details.js';
import { drawCaveLight, drawNightLights, drawPortalLight, tintLand } from './light.js';

export function drawScene() {
  drawLand();
  drawSeasonFlecks();
  for (const actor of actors) drawActor(actor);
  drawMiningCracks();
  drawShots();
  drawPortalSurface();
  drawParticles();
  tintLand();
  drawCaveLight();
  drawNightLights();
  drawPortalLight();
  if (isStormy()) {
    drawLightning();
    drawFlash();
  }
}

// The land is one finished picture. Where it ends, it starts again from its left side.
function drawLand() {
  const { pen, scale, density } = view;
  pen.setTransform(density, 0, 0, density, 0, 0);
  pen.clearRect(0, 0, view.width, view.height);
  const worldWidth = WORLD_WIDTH * scale;
  const height = WORLD_HEIGHT * scale;
  const left = wrap(view.left * scale, worldWidth);
  const top = landTop();
  pen.imageSmoothingEnabled = true;
  const firstWidth = Math.min(view.width, worldWidth - left);
  pen.drawImage(zoomedLand, left, 0, firstWidth, height, 0, top, firstWidth, height);
  if (firstWidth >= view.width) return;
  const restWidth = view.width - firstWidth;
  // Starts a quarter of a pixel earlier, so no gap shows between the two parts.
  pen.drawImage(zoomedLand, 0, 0, restWidth, height, firstWidth - .25, top, restWidth + .25, height);
}
