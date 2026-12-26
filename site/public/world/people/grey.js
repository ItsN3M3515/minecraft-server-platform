// Grey copies of a player's pictures, for when they are offline. Made once per player, so drawing stays cheap.
import { newCanvas, partFrom } from '../canvas.js';

const DARKER = .8;
const PALER = 34;

export function greyKind(kind) {
  return {
    ...kind,
    chestPlate: undefined,
    head: greyPart(kind.head),
    torso: greyPart(kind.torso),
    arm: greyPart(kind.arm),
    leg: greyPart(kind.leg),
  };
}

function greyPart(part) {
  return partFrom(greyCopy(part.canvas), part.width, part.height);
}

export function greyCopy(original) {
  const copy = newCanvas(original.width, original.height);
  const pen = copy.getContext('2d', { willReadFrequently: true });
  pen.drawImage(original, 0, 0);
  const image = pen.getImageData(0, 0, copy.width, copy.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const brightness = data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11;
    data[i] = data[i + 1] = data[i + 2] = Math.round(brightness * DARKER + PALER);
  }
  pen.putImageData(image, 0, 0);
  return copy;
}
