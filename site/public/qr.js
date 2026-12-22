// Draws one QR code size: version 5, level L, up to 106 bytes. Made here, so the authenticator secret never
// goes to somebody else's QR service.
const SIZE = 37, DATA = 108, CHECK = 26;
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
const times = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;

function codewords(text) {
  const bytes = new TextEncoder().encode(text); if (bytes.length > DATA - 2) throw new Error('Too long for this QR code');
  const bits = '0100' + bytes.length.toString(2).padStart(8, '0') + [...bytes].map(b => b.toString(2).padStart(8, '0')).join('') + '0000';
  const data = bits.match(/.{8}/g).map(b => parseInt(b, 2));
  for (let pad = 0xec; data.length < DATA; pad ^= 0xec ^ 0x11) data.push(pad);
  let divisor = [1];
  for (let i = 0; i < CHECK; i++) { const next = [...divisor, 0]; divisor.forEach((c, j) => { next[j + 1] ^= times(c, EXP[i]); }); divisor = next; }
  const rest = [...data, ...Array(CHECK).fill(0)];
  for (let i = 0; i < DATA; i++) { const lead = rest[i]; divisor.forEach((c, j) => { rest[i + j] ^= times(c, lead); }); }
  return [...data, ...rest.slice(DATA)];
}
/** Rows of true (dark) and false. */
export function qr(text) {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const square = (top, left, n, dark) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (grid[top + y]?.[left + x] !== undefined) grid[top + y][left + x] = dark(y, x); };
  const ring = n => (y, x) => Math.max(Math.abs(y - n), Math.abs(x - n));
  for (const [y, x] of [[0, 0], [0, SIZE - 7], [SIZE - 7, 0]]) { const r = ring(4); square(y - 1, x - 1, 9, (a, b) => ![2, 4].includes(r(a, b))); }
  { const r = ring(2); square(28, 28, 5, (a, b) => r(a, b) !== 1); }
  for (let i = 8; i < SIZE - 8; i++) grid[6][i] = grid[i][6] = i % 2 === 0;
  // Level L with mask 0, and its own check bits.
  const format = 0b111011111000100, bit = i => !!(format >> i & 1);
  for (let i = 0; i < 15; i++) {
    const a = i < 6 ? i : i < 8 ? i + 1 : SIZE - 15 + i, b = i < 8 ? SIZE - 1 - i : i < 9 ? 7 : 14 - i;
    grid[a][8] = bit(i); grid[8][b] = bit(i);
  }
  grid[SIZE - 8][8] = true;
  const stream = codewords(text).map(c => c.toString(2).padStart(8, '0')).join(''); let at = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < SIZE; i++) for (const x of [right, right - 1]) {
      const y = up ? SIZE - 1 - i : i;
      if (grid[y][x] === null) grid[y][x] = (stream[at++] === '1') !== ((y + x) % 2 === 0);
    }
  }
  return grid;
}
export function qrPicture(text, label) {
  const full = SIZE + 8, dark = qr(text).map((row, y) => row.map((on, x) => on ? `M${x + 4} ${y + 4}h1v1h-1z` : '').join('')).join('');
  return `<svg class="qr" viewBox="0 0 ${full} ${full}" role="img" aria-label="${label}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${full}v${full}H0z"/><path d="${dark}"/></svg>`;
}
