// Hidden canvases and colours: the tools every picture in the scene is painted with.
import { clamp } from './numbers.js';

// Character parts are painted this many times larger, so they stay clean when limbs turn.
const PART_SCALE = 4;
const FAR_LIMB_SHADOW = .28;

export function newCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// `draw` receives paint(x, y, width, height, colour), measured in picture pixels.
export function paintedPart(width, height, draw) {
  const canvas = newCanvas(width * PART_SCALE, height * PART_SCALE);
  const pen = canvas.getContext('2d');
  draw((x, y, boxWidth, boxHeight, colour) => {
    pen.fillStyle = colour;
    pen.fillRect(x * PART_SCALE, y * PART_SCALE, boxWidth * PART_SCALE, boxHeight * PART_SCALE);
  });
  return partFrom(canvas, width, height);
}

// A part painted from a list of boxes: [x, y, width, height, colour].
export function picture(width, height, boxes) {
  return paintedPart(width, height, paint => {
    for (const box of boxes) paint(...box);
  });
}

// A part keeps a darker copy for the arm and leg on the far side.
export function partFrom(canvas, width, height) {
  return { canvas, dark: darkenedCopy(canvas, FAR_LIMB_SHADOW), width, height };
}

export function partColour(part, x, y) {
  const pixel = part.canvas.getContext('2d').getImageData(x * PART_SCALE + 1, y * PART_SCALE + 1, 1, 1).data;
  return `rgb(${pixel[0]},${pixel[1]},${pixel[2]})`;
}

// The far-away creatures of the Nether are painted at their real size, a few pixels big.
export function tinySprite(width, height, draw) {
  const canvas = newCanvas(width, height);
  const pen = canvas.getContext('2d');
  draw((x, y, boxWidth, boxHeight, colour) => {
    pen.fillStyle = colour;
    pen.fillRect(x, y, boxWidth, boxHeight);
  });
  return canvas;
}

// A tiny picture painted from a list of boxes: [x, y, width, height, colour].
export function tinyPicture(width, height, boxes) {
  return tinySprite(width, height, paint => {
    for (const box of boxes) paint(...box);
  });
}

export function darkenedCopy(original, amount) {
  const copy = newCanvas(original.width, original.height);
  const pen = copy.getContext('2d');
  pen.drawImage(original, 0, 0);
  pen.globalCompositeOperation = 'source-atop';
  pen.fillStyle = `rgba(0,0,0,${amount})`;
  pen.fillRect(0, 0, copy.width, copy.height);
  return copy;
}

export function redGreenBlue(hex) {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16));
}

export function shaded(hex, brightness) {
  const channels = redGreenBlue(hex).map(value => Math.round(clamp(value * brightness, 0, 255)));
  return `rgb(${channels.join(',')})`;
}
