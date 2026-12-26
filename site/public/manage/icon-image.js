// Checking and drawing the server's icon: Minecraft only takes a PNG of 64 by 64.

export const ICON_SIDE = 64;

const PNG_START = [137, 80, 78, 71, 13, 10, 26, 10];
const PNG_HEADER_BYTES = 24;   // the start, and the first block with the width and the height
const WIDTH_PLACE = 16;
const HEIGHT_PLACE = 20;
const LARGEST_ICON_BYTES = 1024 * 1024;

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const LARGEST_CHOICE_BYTES = 8 * 1024 * 1024;

/** The icon the host sent, as an address for an <img>. Fails when it is not a PNG of the right size. */
export async function readIconImage(response) {
  if (Number(response.headers.get('content-length')) > LARGEST_ICON_BYTES) throw Error();
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!isIcon(bytes)) throw Error();

  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const canvas = iconCanvas();
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas.toDataURL();
}

/** The middle of a chosen picture as an icon: `url` to show it and `file` to send it. Fails when it is no picture. */
export async function cropToIcon(file, name) {
  if (!ACCEPTED_TYPES.includes(file.type) || file.size > LARGEST_CHOICE_BYTES) throw Error();

  const bitmap = await createImageBitmap(file);
  try {
    const canvas = iconCanvas();
    drawMiddle(canvas.getContext('2d'), bitmap);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob || blob.type !== 'image/png') throw Error();
    return { url: canvas.toDataURL(), file: new File([blob], name, { type: 'image/png' }) };
  } finally {
    bitmap.close();
  }
}

function drawMiddle(context, bitmap) {
  const { width, height } = bitmap;
  const side = Math.min(width, height);
  const left = (width - side) / 2;
  const top = (height - side) / 2;
  context.imageSmoothingEnabled = side > ICON_SIDE;   // small pixel art stays sharp
  context.drawImage(bitmap, left, top, side, side, 0, 0, ICON_SIDE, ICON_SIDE);
}

function isIcon(bytes) {
  if (bytes.length > LARGEST_ICON_BYTES || bytes.length < PNG_HEADER_BYTES) return false;
  if (!PNG_START.every((byte, place) => bytes[place] === byte)) return false;

  const header = new DataView(bytes.buffer);
  return header.getUint32(WIDTH_PLACE) === ICON_SIDE && header.getUint32(HEIGHT_PLACE) === ICON_SIDE;
}

function iconCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = ICON_SIDE;
  canvas.height = ICON_SIDE;
  return canvas;
}
