// The layers of the scene shift a little with the mouse, the near ones more than the far ones.
import { view } from '../view.js';

let layers = [];
let mousePosition = 0;                          // from -.5 (left) to .5 (right)
let shownPosition = 0;                          // follows the mouse with a delay

export function findLayers() {
  layers = [
    { element: document.querySelector('.layer.far'), reach: 4 },
    { element: document.querySelector('.clouds'), reach: 7 },
    { element: document.querySelector('.layer.mid'), reach: 9 },
    { element: view.stage, reach: 16 },
  ];
}

export function followMouse(event) {
  if (!view.still) mousePosition = event.clientX / innerWidth - .5;
}

export function moveParallax(seconds) {
  shownPosition += (mousePosition - shownPosition) * Math.min(1, seconds * 5);
  for (const { element, reach } of layers) {
    element.style.translate = `${(-shownPosition * reach).toFixed(2)}px`;
  }
}

export function stopParallax() {
  for (const { element } of layers) element.style.translate = '';
  mousePosition = 0;
  shownPosition = 0;
}
