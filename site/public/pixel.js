// Draws the page's pixel icons as crisp inline SVG: single icons, Steve's face, and gauges made of icons.
import { palette, sprites } from './pixel/sprites.js';

const EMPTY = '.';
const HALF_ICON = 4;

// Steve, drawn here in his likeness (not Mojang's texture). An 8x8 grid: show it at multiples of 8 px.
const STEVE = {
  h: '#3a2412',
  H: '#2b190b',
  l: '#d0a07c',
  f: '#bd8b68',
  F: '#a87757',
  b: '#4b3fa8',
  n: '#8a5a3c',
  m: '#4d2f1a',
  t: '#8f4f3d',
};

// Gauge icons without a reading, and those the reading doesn't reach.
const UNKNOWN = { r: '#6f6f6f', R: '#585858', w: '#858585', e: '#6f6f6f', E: '#585858', c: '#858585' };
const SPENT = { r: '#3b3b3b', R: '#2e2e2e', w: '#4a4a4a', e: '#3b3b3b', E: '#2e2e2e', c: '#4a4a4a' };

// colors: other colors for some of the letters.
export function sprite(name, cls = '', colors) {
  const rows = sprites[name] || sprites.cube;
  return svg(rows, `px ${cls}`, squares(rows, { colors }));
}

export function face(cls = '') {
  return sprite('face', `face ${cls}`, STEVE);
}

// A gauge of icons. `amount` runs 0..count in halves; null means "no reading", which must not look like zero.
export function gauge(name, count, amount) {
  return Array.from({ length: count }, (_, i) => {
    if (amount === null) {
      return `<span class="pip unknown">${sprite(name, '', UNKNOWN)}<b aria-hidden="true">?</b></span>`;
    }
    return `<span class="pip">${gaugeIcon(name, amount - i)}</span>`;
  }).join('');
}

// left: how much of the reading remains for this icon.
function gaugeIcon(name, left) {
  if (left >= 1) return sprite(name);
  if (left < .25) return sprite(name, '', SPENT);

  const rows = sprites[name];
  return svg(rows, 'px', squares(rows, { colors: SPENT }) + squares(rows, { columns: HALF_ICON }));
}

function svg(rows, cls, content) {
  const width = Math.max(...rows.map(row => row.length));
  return `<svg class="${cls}" viewBox="0 0 ${width} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">`
    + `${content}</svg>`;
}

// Neighbours of one color become one wide rectangle. columns: draw only the first ones.
function squares(rows, { colors = {}, columns = Infinity }) {
  let rectangles = '';
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const letter = row[x];
      const end = endOfRun(row, x);
      const width = Math.min(end, columns) - x;
      const fill = colors[letter] ?? palette[letter];
      if (letter !== EMPTY && fill && width > 0) {
        rectangles += `<rect x="${x}" y="${y}" width="${width}" height="1" fill="${fill}"/>`;
      }
      x = end;
    }
  });
  return rectangles;
}

function endOfRun(row, start) {
  let end = start + 1;
  while (end < row.length && row[end] === row[start]) end++;
  return end;
}
