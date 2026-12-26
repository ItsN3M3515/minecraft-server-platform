// Builds a player's looks from a real 64x64 skin. A skin is one image with every side of every body part,
// and an overlay layer (hat, jacket, sleeves) stored in other places of the same image.
import { newCanvas, paintedPart, tinySprite } from '../canvas.js';

const SKIN_SIZE = 64;
const OVERLAY_BELOW = 16;
const MOSTLY_VISIBLE = .4;

// The world draws people side-on, so this reads each body part's side strip, plus its overlay layer.
export function kindFromSkin(image) {
  const skin = readSkin(image);
  return {
    build: 'person',
    height: 32,
    scale: 1,
    head: paintedPart(11, 12, paint => {
      copyPixels(skin, paint, { fromX: 0, fromY: 8, width: 8, height: 8, toX: 1, toY: 3 });
      copyPixels(skin, paint, { fromX: 32, fromY: 8, width: 8, height: 8, toX: 1, toY: 3 });
    }),
    torso: sideStrip(skin, 16, 20),
    arm: sideStrip(skin, 40, 20),
    leg: sideStrip(skin, 0, 20),
  };
}

function readSkin(image) {
  const pen = newCanvas(SKIN_SIZE, SKIN_SIZE).getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0);
  return pen;
}

function sideStrip(skin, fromX, fromY) {
  const strip = { fromX, fromY, width: 4, height: 12, toX: 0, toY: 0 };
  return paintedPart(4, 12, paint => {
    copyPixels(skin, paint, strip);
    copyPixels(skin, paint, { ...strip, fromY: fromY + OVERLAY_BELOW });
  });
}

function copyPixels(skin, paint, { fromX, fromY, width, height, toX, toY }) {
  const { data } = skin.getImageData(fromX, fromY, width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [red, green, blue, alpha] = data.subarray((y * width + x) * 4);
      if (alpha) paint(toX + x, toY + y, 1, 1, `rgba(${red},${green},${blue},${alpha / 255})`);
    }
  }
}

// A small front-on figure sampled from the skin, base layer plus overlay.
export function tinyFigureFromSkin(image) {
  const skin = readSkin(image);
  return tinySprite(6, 12, paint => {
    const paintPixel = (x, y, colour) => {
      if (colour) paint(x, y, 1, 1, colour);
    };
    paintTinyHead(skin, paintPixel);
    paintTinyBody(skin, paintPixel);
    paintTinyLegs(skin, paintPixel);
  });
}

function paintTinyHead(skin, paintPixel) {
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const face = { x: 8 + x * 2, y: 8 + y * 2, width: 2, height: 2 };
      paintPixel(1 + x, y, layeredColour(skin, face, { x: 40 + x * 2, y: face.y }));
    }
  }
}

function paintTinyBody(skin, paintPixel) {
  for (let row = 0; row < 5; row++) {
    const y = 20 + Math.floor(row * 12 / 5);
    const overlayY = y + OVERLAY_BELOW;
    for (let x = 0; x < 4; x++) {
      const chest = { x: 20 + x * 2, y, width: 2, height: 2 };
      paintPixel(1 + x, 4 + row, layeredColour(skin, chest, { x: chest.x, y: overlayY }));
    }
    const arm = layeredColour(skin, { x: 44, y, width: 4, height: 2 }, { x: 44, y: overlayY });
    paintPixel(0, 4 + row, arm);
    paintPixel(5, 4 + row, arm);
  }
}

function paintTinyLegs(skin, paintPixel) {
  for (let row = 0; row < 3; row++) {
    const y = 20 + row * 4;
    const leg = layeredColour(skin, { x: 4, y, width: 4, height: 4 }, { x: 4, y: y + OVERLAY_BELOW });
    for (let x = 1; x <= 4; x++) paintPixel(x, 9 + row, leg);
  }
}

// The overlay's colour where it covers the area, otherwise the skin below it.
function layeredColour(skin, area, overlay) {
  return averageColour(skin, { ...area, ...overlay }) || averageColour(skin, area);
}

// Null when most of the area is transparent.
function averageColour(skin, { x, y, width, height }) {
  const { data } = skin.getImageData(x, y, width, height);
  let red = 0;
  let green = 0;
  let blue = 0;
  let weight = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    red += data[i] * alpha;
    green += data[i + 1] * alpha;
    blue += data[i + 2] * alpha;
    weight += alpha;
  }
  if (weight < 255 * (width * height) * MOSTLY_VISIBLE) return null;
  return `rgb(${Math.round(red / weight)},${Math.round(green / weight)},${Math.round(blue / weight)})`;
}
