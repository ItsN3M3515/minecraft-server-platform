// Draws one QR code size: version 5, level L, up to 106 bytes. Made here, so the authenticator secret never
// goes to somebody else's QR service.

const SIZE = 37;                 // squares on each side
const DATA_BYTES = 108;
const CHECK_BYTES = 26;
const LENGTH_AND_MODE_BYTES = 2;
const PADDING = [0xec, 0x11];    // written in turns after the text
const BYTE_MODE = '0100';
const END_OF_TEXT = '0000';

const CORNER_SIZE = 9;           // a corner square with its light border
const ALIGNMENT_START = 28;
const ALIGNMENT_SIZE = 5;
const TIMING_LINE = 6;

// Level L with mask 0, and its own check bits.
const FORMAT = 0b111011111000100;
const FORMAT_BITS = 15;

const QUIET_BORDER = 4;

/** Rows of true (dark) and false. */
export function qr(text) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  drawCorners(grid);
  drawAlignmentSquare(grid);
  drawTimingLines(grid);
  drawFormat(grid);
  drawText(grid, codewords(text));
  return grid;
}

function drawCorners(grid) {
  const farSide = SIZE - 7;
  for (const [top, left] of [[0, 0], [0, farSide], [farSide, 0]]) {
    drawRings(grid, { top: top - 1, left: left - 1, size: CORNER_SIZE, lightRings: [2, 4] });
  }
}

function drawAlignmentSquare(grid) {
  drawRings(grid, { top: ALIGNMENT_START, left: ALIGNMENT_START, size: ALIGNMENT_SIZE, lightRings: [1] });
}

// Rings are counted from the middle square, which is ring 0.
function drawRings(grid, { top, left, size, lightRings }) {
  const middle = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const isInside = grid[top + y]?.[left + x] !== undefined;
      const ring = Math.max(Math.abs(y - middle), Math.abs(x - middle));
      if (isInside) grid[top + y][left + x] = !lightRings.includes(ring);
    }
  }
}

function drawTimingLines(grid) {
  for (let i = 8; i < SIZE - 8; i++) {
    const isDark = i % 2 === 0;
    grid[TIMING_LINE][i] = isDark;
    grid[i][TIMING_LINE] = isDark;
  }
}

function drawFormat(grid) {
  for (let i = 0; i < FORMAT_BITS; i++) {
    const isDark = Boolean(FORMAT >> i & 1);
    grid[formatRow(i)][8] = isDark;
    grid[8][formatColumn(i)] = isDark;
  }
  grid[SIZE - 8][8] = true;
}

// Both copies of the format step over the timing line.
function formatRow(i) {
  if (i < 6) return i;
  if (i < 8) return i + 1;
  return SIZE - FORMAT_BITS + i;
}

function formatColumn(i) {
  if (i < 8) return SIZE - 1 - i;
  if (i === 8) return 7;
  return FORMAT_BITS - 1 - i;
}

function drawText(grid, bytes) {
  const bits = bytes.map(inBits).join('');
  let next = 0;
  for (const [y, x] of writingOrder()) {
    if (grid[y][x] !== null) continue;
    const isMasked = (y + x) % 2 === 0;
    grid[y][x] = (bits[next++] === '1') !== isMasked;
  }
}

// Two columns at a time from the right, first upwards, then downwards, and so on.
function* writingOrder() {
  let goesUp = true;
  for (let right = SIZE - 1; right > 0; right -= 2) {
    if (right === TIMING_LINE) right--;
    for (let i = 0; i < SIZE; i++) {
      const y = goesUp ? SIZE - 1 - i : i;
      yield [y, right];
      yield [y, right - 1];
    }
    goesUp = !goesUp;
  }
}

function codewords(text) {
  const data = dataBytes(text);
  return [...data, ...checkBytes(data)];
}

function dataBytes(text) {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > DATA_BYTES - LENGTH_AND_MODE_BYTES) throw new Error('Too long for this QR code');

  const bits = BYTE_MODE + inBits(bytes.length) + bytes.map(inBits).join('') + END_OF_TEXT;
  const data = bits.match(/.{8}/g).map(byte => parseInt(byte, 2));
  for (let i = 0; data.length < DATA_BYTES; i++) data.push(PADDING[i % 2]);
  return data;
}

// Reed-Solomon error correction: the remainder of dividing the data by a fixed polynomial.
function checkBytes(data) {
  const divisor = checkDivisor();
  const remainder = [...data, ...Array(CHECK_BYTES).fill(0)];
  for (let i = 0; i < DATA_BYTES; i++) {
    const lead = remainder[i];
    divisor.forEach((factor, j) => { remainder[i + j] ^= multiply(factor, lead); });
  }
  return remainder.slice(DATA_BYTES);
}

function checkDivisor() {
  let divisor = [1];
  for (let i = 0; i < CHECK_BYTES; i++) {
    const longer = [...divisor, 0];
    divisor.forEach((factor, j) => { longer[j + 1] ^= multiply(factor, powers[i]); });
    divisor = longer;
  }
  return divisor;
}

function inBits(byte) {
  return byte.toString(2).padStart(8, '0');
}

// Multiplication as QR codes define it for bytes: add the logarithms, look the power up.
const powers = [];
const logarithms = [];
for (let i = 0, value = 1; i < 255; i++) {
  powers[i] = value;
  logarithms[value] = i;
  value <<= 1;
  if (value > 255) value ^= 0x11d;
}

function multiply(a, b) {
  if (!a || !b) return 0;
  return powers[(logarithms[a] + logarithms[b]) % 255];
}

export function qrPicture(text, label) {
  const side = SIZE + 2 * QUIET_BORDER;
  const darkSquares = qr(text).flatMap((row, y) => row.map((isDark, x) => {
    return isDark ? `M${x + QUIET_BORDER} ${y + QUIET_BORDER}h1v1h-1z` : '';
  })).join('');

  return `<svg class="qr" viewBox="0 0 ${side} ${side}" role="img" aria-label="${label}" shape-rendering="crispEdges">`
    + `<path fill="#fff" d="M0 0h${side}v${side}H0z"/>`
    + `<path d="${darkSquares}"/>`
    + '</svg>';
}
