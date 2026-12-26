// The camera: it travels along the world by itself, and visitors can drag or scroll the scene sideways.
import { CRUISE_SPEED, DRAG_THRESHOLD, RESUME_AFTER_MS } from '../camera.js';
import { WORLD_WIDTH } from '../grid.js';
import { wrap } from '../numbers.js';
import { view } from '../view.js';
import { drawScene } from './drawing.js';

const LINE_PIXELS = 16;
const CONTROLS = 'a, button, input, .join-address';

let speed = CRUISE_SPEED;
let resumeAt = 0;
// While a pointer is down: { area, pointerId, x, y, isMoving }.
let drag = null;
const boundAreas = new WeakSet();

export function cruise(seconds) {
  if (drag?.isMoving || performance.now() < resumeAt) return;
  speed += (CRUISE_SPEED - speed) * Math.min(1, seconds * 4);
  view.left = wrap(view.left + speed * seconds, WORLD_WIDTH);
}

// The page is built again now and then, so the area may be a new one.
export function bindPan() {
  const area = document.querySelector('.overview-world-wrap');
  if (drag && drag.area !== area) drag = null;
  if (!area || boundAreas.has(area)) return;
  boundAreas.add(area);
  area.addEventListener('pointerdown', startDrag);
  area.addEventListener('pointermove', moveDrag);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) area.addEventListener(type, endDrag);
  area.addEventListener('wheel', scrollSideways, { passive: false });
}

function startDrag(event) {
  if (!event.isPrimary || event.button !== 0 || isOnControl(event)) return;
  const area = event.currentTarget;
  drag = { area, pointerId: event.pointerId, x: event.clientX, y: event.clientY, isMoving: false };
  area.setPointerCapture(event.pointerId);
}

function isOnControl(event) {
  return event.target.closest(CONTROLS);
}

function moveDrag(event) {
  if (drag?.pointerId !== event.pointerId) return;
  const distance = drag.x - event.clientX;
  if (!drag.isMoving) {
    if (Math.abs(distance) < DRAG_THRESHOLD) return;
    // More up or down than sideways: the visitor is scrolling the page.
    if (Math.abs(distance) < Math.abs(drag.y - event.clientY)) {
      drag = null;
      return;
    }
    drag.isMoving = true;
    event.currentTarget.classList.add('panning');
  }
  moveCamera(distance);
  drag.x = event.clientX;
}

function endDrag(event) {
  if (drag?.pointerId !== event.pointerId) return;
  if (drag.isMoving) waitBeforeCruising();
  event.currentTarget.classList.remove('panning');
  drag = null;
}

function scrollSideways(event) {
  if (event.ctrlKey || isOnControl(event)) return;
  const distance = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
  if (!distance || (!event.shiftKey && Math.abs(distance) <= Math.abs(event.deltaY))) return;
  event.preventDefault();
  moveCamera(distance * pixelsPerStep(event));
}

// A wheel may report pixels, lines or whole pages.
function pixelsPerStep({ deltaMode, currentTarget }) {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return LINE_PIXELS;
  return deltaMode === WheelEvent.DOM_DELTA_PAGE ? currentTarget.clientWidth : 1;
}

function moveCamera(distance) {
  view.left = wrap(view.left + distance / view.scale, WORLD_WIDTH);
  speed = 0;
  waitBeforeCruising();
  if (view.still) drawScene();
}

function waitBeforeCruising() {
  resumeAt = performance.now() + RESUME_AFTER_MS;
}
