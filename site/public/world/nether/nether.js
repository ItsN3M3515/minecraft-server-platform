// Below bedrock: the whole Nether seen from far away. Decoration only: no controls, its own canvas, drawn only
// while it is on the screen.
import { placeCreatures } from './creatures.js';
import { drawNether } from './frame.js';
import { layOutNether } from './layout.js';
import { nether } from './stage.js';

const NARROW_SCREEN = 640;
const TOP_WITHOUT_TEXT = 80;

let isVisible = false;
let visibilityObserver = null;
let shownLayout = '';

// The page is built again now and then, so its canvas may be another one than last time.
export function bindNether() {
  const canvas = document.querySelector('#nether-stage');
  if (canvas !== nether.canvas) useCanvas(canvas);
  if (nether.canvas) resizeNether();
}

function useCanvas(canvas) {
  visibilityObserver?.disconnect();
  nether.canvas = canvas;
  isVisible = false;
  nether.pen = canvas?.getContext('2d') ?? null;
  if (!canvas) return;
  visibilityObserver = new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
  });
  visibilityObserver.observe(canvas);
}

function resizeNether() {
  const { canvas, pen } = nether;
  const box = canvas.getBoundingClientRect();
  const text = document.querySelector('.nether-text')?.getBoundingClientRect();
  const screenDensity = Math.min(devicePixelRatio || 1, 2);
  nether.zoom = box.width < NARROW_SCREEN ? 1 : 2;
  const width = Math.ceil(box.width / nether.zoom);
  const height = Math.ceil(box.height / nether.zoom);
  if (!width || !height) return;

  canvas.width = Math.round(box.width * screenDensity);
  canvas.height = Math.round(box.height * screenDensity);
  nether.density = screenDensity * nether.zoom;
  pen.imageSmoothingEnabled = false;
  nether.top = text ? Math.ceil((text.bottom - box.top) / nether.zoom) + 6 : TOP_WITHOUT_TEXT;
  const layout = `${width}x${height}:${nether.top}`;
  if (layout !== shownLayout) {
    shownLayout = layout;
    nether.width = width;
    nether.height = height;
    layOutNether();
  }
  drawNether(0);
}

// After a change of the people or their pets.
export function refreshNether() {
  if (!nether.width) return;
  placeCreatures();
  drawNether(0);
}

export function moveNether(seconds) {
  if (isVisible) drawNether(seconds);
}
