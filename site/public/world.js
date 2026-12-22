// The living world behind the panel. Decorative only: no server data, controls or network.
// Every texture and character is drawn here from code; nothing is copied from any game.
const BLOCK = 16, COLS = 480, ROWS = 30, WORLD = COLS * BLOCK, PX = 4, SEA = 4;
const B = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, WATER: 5, LOG: 6, PLANK: 7, LEAF: 8, ROOF: 9, GLASS: 10, COBBLE: 11, DARK: 12, BED: 13, COAL: 14, GOLD: 15, GEM: 16, RED: 17, CAVE: 18, TORCH: 19, CROP: 20, FLOWER: 21, TUFT: 22, HAY: 23, BANNER: 24, DOOR: 25, SNOW: 26, ICE: 27, SPRUCE: 28, SNOWLEAF: 29, FGRASS: 30, GATE: 31, SHROOM: 32 };
const THIN = new Set([B.TORCH, B.CROP, B.FLOWER, B.TUFT, B.WATER, B.CAVE, B.BANNER, B.GLASS, B.SHROOM]);
const LIGHTS = new Set([B.GLASS, B.TORCH]);
const mod = (a, b) => ((a % b) + b) % b;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const shade = (hex, f) => `rgb(${rgb(hex).map(v => Math.round(clamp(v * f, 0, 255))).join(',')})`;

/* ---- Textures ---- */
const PAL = { dirt: ['#866043', '#79553a', '#6b4a30', '#96694a', '#59402c'], stone: ['#7f7f7f', '#747474', '#888888', '#6d6d6d'], grass: ['#6fb03f', '#5f9f35', '#7cbd48', '#4f8a2c'], sand: ['#dbcf8e', '#d0c280', '#e4d99c'], log: ['#6b4f2a', '#5a4122', '#755831'], plank: ['#a88b58', '#9c7f4e', '#8f7345', '#b09560'], leaf: ['#2f7a25', '#3a8c2e', '#25661e', '#458f35'], roof: ['#9a4a35', '#8a3f2c', '#a85540'], cobble: ['#6e6e6e', '#8a8a8a', '#585858', '#7b7b7b'], dark: ['#3a2c22', '#2f241b', '#443428'], bed: ['#2a2a2a', '#1a1a1a', '#3d3d3d', '#111111'], cave: ['#35353c', '#2d2d33', '#3b3b43'], hay: ['#d9b945', '#c4a236', '#e6c95a'], snow: ['#f4f7fa', '#e6edf3', '#ffffff'], fgrass: ['#3f7f2c', '#357024', '#4a8a33'], spruce: ['#3f2d18', '#352512', '#4a3620'], sleaf: ['#2a5a30', '#24502a', '#2f6638'], gate: ['#14101f', '#1c1630', '#0f0b18', '#2a2145'] };
const FACE = { [B.GRASS]: '#8fd052', [B.DIRT]: '#96694a', [B.STONE]: '#9a9a9a', [B.SAND]: '#ece2ac', [B.LOG]: '#8a6c3d', [B.PLANK]: '#c0a26c', [B.LEAF]: '#4aa33a', [B.ROOF]: '#bd6650', [B.COBBLE]: '#9c9c9c', [B.DARK]: '#54402f', [B.BED]: '#444444', [B.COAL]: '#9a9a9a', [B.GOLD]: '#9a9a9a', [B.GEM]: '#9a9a9a', [B.RED]: '#9a9a9a', [B.HAY]: '#ecd36e', [B.DOOR]: '#6b4f2a', [B.SNOW]: '#ffffff', [B.ICE]: '#cfeaf7', [B.SPRUCE]: '#54402a', [B.SNOWLEAF]: '#e8f0f2', [B.FGRASS]: '#5a9a3c', [B.GATE]: '#3b2f5c' };
function tile(type, seed) {
  const r = seeded(seed * 97 + type * 13), c = cv(BLOCK, BLOCK), g = c.getContext('2d');
  const set = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const fill = pal => { for (let y = 0; y < BLOCK; y++) for (let x = 0; x < BLOCK; x++) set(x, y, pal[Math.floor(r() * pal.length)]); };
  const ore = cols => { fill(PAL.stone); for (let i = 0; i < 4; i++) { const x = 1 + Math.floor(r() * 10), y = 1 + Math.floor(r() * 10); g.fillStyle = cols[i % cols.length]; g.fillRect(x, y, 4, 3); g.fillRect(x + 1, y + 2, 3, 2); } };
  switch (type) {
    case B.GRASS: fill(PAL.dirt); for (let x = 0; x < BLOCK; x++) { const h = 4 + Math.floor(r() * 3); for (let y = 0; y < h; y++) set(x, y, PAL.grass[Math.floor(r() * 4)]); } break;
    case B.DIRT: fill(PAL.dirt); break; case B.STONE: fill(PAL.stone); break; case B.SAND: fill(PAL.sand); break; case B.BED: fill(PAL.bed); break; case B.CAVE: fill(PAL.cave); break; case B.HAY: fill(PAL.hay); g.fillStyle = '#9c7f2a'; g.fillRect(0, 7, 16, 2); break;
    case B.WATER: for (let y = 0; y < BLOCK; y++) for (let x = 0; x < BLOCK; x++) set(x, y, `rgba(${r() < .5 ? '63,118,228' : '74,130,236'},.82)`); g.fillStyle = 'rgba(190,220,255,.55)'; g.fillRect(0, 0, 16, 2); break;
    case B.LOG: fill(PAL.log); g.fillStyle = '#4a3519'; for (const x of [3, 9, 13]) g.fillRect(x, 0, 1, 16); break;
    case B.PLANK: fill(PAL.plank); g.fillStyle = '#6a5430'; for (const y of [3, 7, 11, 15]) g.fillRect(0, y, 16, 1); g.fillRect(5, 0, 1, 4); g.fillRect(12, 4, 1, 4); g.fillRect(3, 8, 1, 4); g.fillRect(10, 12, 1, 4); break;
    case B.LEAF: fill(PAL.leaf); for (let i = 0; i < 18; i++) g.clearRect(Math.floor(r() * 16), Math.floor(r() * 16), 1, 1); break;
    case B.ROOF: fill(PAL.roof); g.fillStyle = '#6a2c1d'; for (const y of [3, 7, 11, 15]) g.fillRect(0, y, 16, 1); break;
    case B.COBBLE: fill(PAL.cobble); g.fillStyle = '#3f3f3f'; for (const [x, y, w, h] of [[0, 5, 7, 1], [7, 0, 1, 5], [0, 11, 5, 1], [5, 11, 1, 5], [8, 7, 8, 1], [8, 7, 1, 5], [11, 12, 5, 1]]) g.fillRect(x, y, w, h); break;
    case B.DARK: fill(PAL.dark); g.fillStyle = '#1c140e'; for (const x of [4, 11]) g.fillRect(x, 0, 1, 16); break;
    case B.COAL: ore(['#1f1f1f', '#2d2d2d']); break; case B.GOLD: ore(['#fcee4b', '#c9a227']); break; case B.GEM: ore(['#5decf5', '#2bb4bd']); break; case B.RED: ore(['#e23d2e', '#9c1f15']); break;
    case B.GLASS: g.fillStyle = 'rgba(190,230,245,.75)'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#6b4f2a'; g.fillRect(0, 0, 16, 2); g.fillRect(0, 14, 16, 2); g.fillRect(0, 0, 2, 16); g.fillRect(14, 0, 2, 16); g.fillRect(7, 0, 2, 16); g.fillRect(0, 7, 16, 2); break;
    case B.DOOR: fill(PAL.log); g.fillStyle = '#3f2c14'; g.fillRect(2, 2, 12, 12); g.fillStyle = '#8a6c3d'; g.fillRect(3, 3, 10, 10); g.fillStyle = '#fcd34d'; g.fillRect(11, 8, 2, 2); break;
    case B.TORCH: g.fillStyle = '#6b4f2a'; g.fillRect(7, 7, 2, 9); g.fillStyle = '#ffb02e'; g.fillRect(6, 3, 4, 5); g.fillStyle = '#fff3b0'; g.fillRect(7, 4, 2, 3); break;
    case B.CROP: g.fillStyle = '#4f8a2c'; for (const x of [2, 7, 12]) g.fillRect(x, 6, 2, 10); g.fillStyle = '#d9b945'; for (const x of [1, 6, 11]) g.fillRect(x, 2 + (x % 3), 4, 6); break;
    case B.FLOWER: g.fillStyle = '#3a8c2e'; g.fillRect(7, 8, 2, 8); g.fillStyle = r() < .5 ? '#e2574c' : '#f2d44b'; g.fillRect(5, 3, 6, 5); g.fillStyle = '#fff3b0'; g.fillRect(7, 5, 2, 2); break;
    case B.TUFT: g.fillStyle = '#4f8a2c'; for (const [x, h] of [[3, 6], [6, 9], [9, 7], [12, 5]]) g.fillRect(x, 16 - h, 1, h); break;
    case B.SNOW: fill(PAL.dirt); for (let x = 0; x < BLOCK; x++) { const h = 5 + Math.floor(r() * 3); for (let y = 0; y < h; y++) set(x, y, PAL.snow[Math.floor(r() * 3)]); } break;
    case B.ICE: for (let y = 0; y < BLOCK; y++) for (let x = 0; x < BLOCK; x++) set(x, y, r() < .5 ? '#bfe3f4' : '#a8d6ee'); g.fillStyle = '#e8f6fc'; for (const [x, y, w] of [[2, 3, 7], [8, 9, 6], [1, 12, 5]]) g.fillRect(x, y, w, 1); break;
    case B.SPRUCE: fill(PAL.spruce); g.fillStyle = '#241a0e'; for (const x of [4, 10]) g.fillRect(x, 0, 1, 16); break;
    case B.SNOWLEAF: fill(PAL.sleaf); for (let x = 0; x < BLOCK; x++) { const h = 3 + Math.floor(r() * 5); for (let y = 0; y < h; y++) if (r() < .85) set(x, y, PAL.snow[Math.floor(r() * 3)]); } break;
    case B.FGRASS: fill(PAL.dirt); for (let x = 0; x < BLOCK; x++) { const h = 4 + Math.floor(r() * 3); for (let y = 0; y < h; y++) set(x, y, PAL.fgrass[Math.floor(r() * 3)]); } break;
    case B.GATE: fill(PAL.gate); g.fillStyle = '#3b2f5c'; g.fillRect(3, 4, 3, 1); g.fillRect(10, 11, 3, 1); break;
    case B.SHROOM: g.fillStyle = '#efe6d0'; g.fillRect(7, 9, 3, 7); g.fillStyle = r() < .5 ? '#c43a2e' : '#a8743a'; g.fillRect(3, 4, 11, 6); g.fillStyle = '#ffffff'; g.fillRect(5, 5, 2, 2); g.fillRect(10, 7, 2, 2); break;
    case B.BANNER: g.fillStyle = '#2a1a1a'; g.fillRect(2, 0, 12, 16); g.fillStyle = '#b23225'; g.fillRect(4, 2, 8, 12); g.fillStyle = '#efe6d0'; g.fillRect(7, 4, 2, 8); g.fillRect(5, 6, 6, 2); break;
  }
  return c;
}
function darken(c, a) { const d = cv(c.width, c.height), g = d.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, 0, d.width, d.height); return d; }
const tex = {}, backTex = {};
for (const t of Object.values(B)) if (t) { tex[t] = [0, 1, 2, 3].map(v => tile(t, v + 1)); backTex[t] = tex[t].map(c => darken(c, t === B.CAVE ? 0 : .16)); }

/* ---- Terrain: a solid layer that collides, and a back layer that characters walk in front of ---- */
const grid = () => Array.from({ length: COLS }, () => new Uint8Array(ROWS));
const solid = grid(), back = grid();
const yOf = r => (ROWS - 1 - r) * BLOCK;
const heights = (() => { const r = seeded(61), w = [1.6, 1.2, .9].map((a, i) => [a, (i + 2) * 2 + Math.floor(r() * 3), r() * 6.283]); return Array.from({ length: COLS }, (_, c) => Math.round(6 + w.reduce((s, [a, k, p]) => s + a * Math.sin(6.283 * k * c / COLS + p), 0))); })();
const taken = [];
function flatten(a, b, h, blend = 4, blendB = blend) {
  taken.push([a - 1, b + 1]);
  const edgeA = heights[mod(a - blend - 1, COLS)], edgeB = heights[mod(b + blendB + 1, COLS)];
  for (let c = a; c <= b; c++) heights[c] = h;
  for (let i = 1; i <= blend; i++) heights[mod(a - i, COLS)] = Math.round(lerp(h, edgeA, i / (blend + 1)));
  for (let i = 1; i <= blendB; i++) heights[mod(b + i, COLS)] = Math.round(lerp(h, edgeB, i / (blendB + 1)));
}
const FOREST = [240, 288], PEAKS = [288, 344], TUNDRA = [344, 400];
const biome = c => c >= FOREST[0] && c < FOREST[1] ? 'forest' : c >= PEAKS[0] && c < PEAKS[1] ? 'peaks' : c >= TUNDRA[0] && c < TUNDRA[1] ? 'tundra' : 'plains';
const VILLAGE = 6, FLOOR = 6, TOWER_H = 6, LAKE = [100, 116], HILL = [173, 208], BUILD = 133;
flatten(40, 82, VILLAGE); flatten(84, 98, TOWER_H, 1); flatten(LAKE[0], LAKE[1], 2, 2); flatten(126, 148, 6); flatten(HILL[0], HILL[1], 12, 6); flatten(160, 172, FLOOR, 3, 0);
flatten(216, 236, 6); flatten(360, 376, 3, 2); flatten(402, 426, 6); flatten(428, 472, 6);
for (let c = PEAKS[0] + 2; c < PEAKS[1] - 2; c++) { const t = (c - PEAKS[0]) / (PEAKS[1] - PEAKS[0]); const h = 7 + 12 * Math.abs(Math.sin(t * Math.PI * 2.1)) * Math.sin(t * Math.PI) + Math.sin(c * .7) * .9; heights[c] = Math.max(heights[c], Math.round(h)); }
const worldRand = seeded(211);
for (let c = 0; c < COLS; c++) {
  const top = heights[c], b = biome(c), beach = b === 'plains' && top <= SEA + 1 && (top < SEA || heights.some((t, i) => t < SEA && Math.min(Math.abs(i - c), COLS - Math.abs(i - c)) < 3));
  for (let r = 0; r <= top; r++) {
    const surface = b === 'tundra' ? B.SNOW : b === 'forest' ? B.FGRASS : b === 'peaks' ? (top >= 14 ? B.SNOW : top >= 12 ? B.STONE : B.GRASS) : (beach || top < SEA ? B.SAND : B.GRASS);
    let t = r === 0 ? B.BED : r === top ? surface : top - r < (b === 'peaks' && top >= 12 ? 1 : 4) ? (beach ? B.SAND : B.DIRT) : B.STONE;
    if (t === B.STONE && worldRand() < .07) t = [B.COAL, B.COAL, B.GOLD, B.GEM, B.RED][Math.floor(worldRand() * 5)];
    solid[c][r] = t;
    if (r < top) back[c][r] = B.CAVE;
  }
  for (let r = top + 1; r <= SEA; r++) solid[c][r] = b === 'tundra' && r === SEA ? B.ICE : B.WATER;
}
const freeCol = c => !taken.some(([a, b]) => c >= a && c <= b);
const ground = c => { for (let r = ROWS - 1; r >= 0; r--) if (solid[mod(c, COLS)][r]) return r; return 0; };
function surfaceAt(x) {
  const c = col(x), top = ground(c); let bed = top;
  while (bed > 0 && solid[c][bed] === B.WATER) bed--;
  return { water: solid[c][top] === B.WATER, y: yOf(top), depth: (top - bed) * BLOCK };
}
function waterWidthAhead(x, dir) {
  let width = 0;
  for (let i = 0; i < 3; i++) {
    if (!surfaceAt(x + dir * i * BLOCK).water) return width;
    width += BLOCK;
  }
  return width;
}
const setBack = (c, r, t) => { if (r >= 0 && r < ROWS) back[mod(c, COLS)][r] = t; };
function tree(c, g) {
  const h = 4 + Math.floor(worldRand() * 2);
  for (let i = 1; i <= h; i++) setBack(c, g + i, B.LOG);
  for (let dy = 0; dy < 3; dy++) { const s = dy === 2 ? 1 : 2; for (let dx = -s; dx <= s; dx++) if (!(Math.abs(dx) === 2 && dy === 1 && worldRand() < .5)) if (dx || dy === 2) setBack(c + dx, g + h - 1 + dy, B.LEAF); }
  setBack(c, g + h + 2, B.LEAF);
}
function spruce(c, g) {
  const h = 5 + Math.floor(worldRand() * 3);
  for (let i = 1; i <= h; i++) setBack(c, g + i, B.SPRUCE);
  for (let lv = 0; lv < 4; lv++) { const s = 3 - lv, y = g + 2 + lv * 2 - (h < 6 ? 1 : 0); for (let dx = -s; dx <= s; dx++) if (dx) { setBack(c + dx, y, B.SNOWLEAF); if (s > 1 && Math.abs(dx) < s) setBack(c + dx, y + 1, B.SNOWLEAF); } }
  setBack(c, g + h + 1, B.SNOWLEAF);
}
const smokes = [];
function house(c, g, w = 7) {
  for (let y = 1; y <= 3; y++) for (let x = 0; x < w; x++) setBack(c + x, g + y, x === 0 || x === w - 1 ? B.LOG : B.PLANK);
  const door = c + (w >> 1); setBack(door, g + 1, B.DOOR); setBack(door, g + 2, B.DOOR);
  setBack(c + 1, g + 2, B.GLASS); setBack(c + w - 2, g + 2, B.GLASS);
  for (let l = 0; l < 3; l++) for (let x = -1 + l; x <= w - l; x++) setBack(c + x, g + 4 + l, B.ROOF);
  for (let y = 5; y <= 7; y++) setBack(c + w - 2, g + y, B.COBBLE);
  smokes.push({ x: (c + w - 1.5) * BLOCK, y: yOf(g + 8) });
  return door;
}
const doors = [house(42, VILLAGE), house(50, VILLAGE), house(72, VILLAGE)];
for (let x = 0; x < 3; x++) setBack(59 + x, VILLAGE + 1, x === 1 ? B.AIR : B.COBBLE);
solid[60][VILLAGE] = B.WATER;
for (const x of [59, 61]) for (let y = 2; y <= 3; y++) setBack(x, VILLAGE + y, B.LOG);
for (let x = 58; x <= 62; x++) setBack(x, VILLAGE + 4, B.PLANK);
for (let c = 63; c <= 70; c++) { solid[c][VILLAGE] = B.DIRT; setBack(c, VILLAGE + 1, B.CROP); }
// Bandit watchtower
for (let y = 1; y <= 11; y++) for (let x = 0; x < 5; x++) if (x === 0 || x === 4 || y === 11) setBack(88 + x, TOWER_H + y, B.DARK); else if (y % 3 === 0) setBack(88 + x, TOWER_H + y, B.PLANK);
for (let y = 5; y <= 9; y++) setBack(90, TOWER_H + y, B.BANNER);
for (let x = -1; x <= 5; x++) setBack(88 + x, TOWER_H + 11, B.DARK);
for (const x of [87, 93]) setBack(x, TOWER_H + 12, B.TORCH);
setBack(96, TOWER_H + 1, B.HAY); setBack(96, TOWER_H + 2, B.HAY);
// Nether portal and the ruin at the end of the old road
for (let x = 410; x <= 415; x++) solid[x][6] = B.GATE;
for (let y = 1; y <= 7; y++) for (const x of [410, 415]) setBack(x, 6 + y, B.GATE);
for (let x = 411; x <= 414; x++) setBack(x, 14, B.GATE);
for (const x of [410, 415]) setBack(x, 13, B.GATE);
for (let x = 411; x <= 414; x++) setBack(x, 13, B.GATE);
for (const [x, h] of [[462, 4], [463, 5], [468, 5], [469, 3]]) for (let y = 1; y <= h; y++) setBack(x, 6 + y, B.COBBLE);
for (let x = 463; x <= 468; x++) if (x !== 465) setBack(x, 12, B.COBBLE);
for (let x = 464; x <= 467; x++) { setBack(x, 7, B.DARK); }
for (let c = 0; c < COLS; c++) {
  const g = heights[c], b = biome(c), top = solid[c][g];
  if (top !== B.GRASS && top !== B.FGRASS && top !== B.SNOW) continue;
  const open = freeCol(c) && freeCol(c - 2) && freeCol(c + 2);
  if (open && b === 'forest' && worldRand() < .42) { tree(c, g); c += 2 + Math.floor(worldRand() * 2); continue; }
  if (open && b === 'tundra' && worldRand() < .1) { spruce(c, g); c += 5; continue; }
  if (open && b === 'peaks' && g < 12 && worldRand() < .14) { spruce(c, g); c += 5; continue; }
  if (open && b === 'plains' && worldRand() < .13) { tree(c, g); c += 4; continue; }
  if (!back[c][g + 1] && top !== B.SNOW) { const v = worldRand(); if (b === 'forest' && v < .1) setBack(c, g + 1, B.SHROOM); else if (b !== 'forest' && v < .14) setBack(c, g + 1, B.FLOWER); else if (v < .42) setBack(c, g + 1, B.TUFT); }
}
for (const c of [176, 186, 198]) tree(c, 12);
const base = cv(WORLD, ROWS * BLOCK), bg = base.getContext('2d');
// Carve below the surface only. Walkable heights and the miner's tunnel stay intact.
const caverns = [];
for (const start of [12, 35, 56, 83, 130, 154, 184, 218, 252, 281, 314, 348, 380, 406, 438, 462]) {
  if (heights.slice(start, start + 10).some(h => h < 6)) continue;
  for (const [offset, roof] of [2, 3, 3, 4, 4, 3, 3, 4, 3, 2].entries()) {
    const c = start + offset;
    for (let r = 2; r <= roof; r++) solid[c][r] = B.AIR;
    if (offset === 2) back[c][3] = B.TORCH;
    if (offset === 6) solid[c][4] = start % 2 ? B.GOLD : B.GEM;
    if (offset === 8) solid[c][2] = B.SHROOM;
  }
  caverns.push(start);
}
const lights = new Map();
function drawFaces(g, c, r, layer) {
  const t = layer[c][r]; if (!t || THIN.has(t)) return;
  const col = FACE[t] || '#888888', x = c * BLOCK, y = yOf(r), up = r < ROWS - 1 ? layer[c][r + 1] : 0, right = c < COLS - 1 ? layer[c + 1][r] : 0;
  const depth = layer === solid ? 4 : 3;
  if (!up || THIN.has(up)) { g.fillStyle = layer === solid ? col : shade(col, .84); for (let i = 1; i <= depth; i++) g.fillRect(x + i, y - i, BLOCK, 1); }
  if (!right || THIN.has(right)) { g.fillStyle = shade(col, layer === solid ? .52 : .46); for (let i = 1; i <= depth; i++) g.fillRect(x + BLOCK - 1 + i, y - i + 1, 1, BLOCK); }
}
function paint(c0, c1, r0, r1) {
  c0 = clamp(c0, 0, COLS - 1); c1 = clamp(c1, 0, COLS - 1); r0 = clamp(r0, 0, ROWS - 1); r1 = clamp(r1, 0, ROWS - 1);
  const x = c0 * BLOCK, y = yOf(r1) - 6, w = (c1 - c0 + 1) * BLOCK + 6, h = (r1 - r0 + 1) * BLOCK + 6;
  bg.save(); bg.beginPath(); bg.rect(x, y, w, h); bg.clip(); bg.clearRect(x, y, w, h);
  const a = Math.max(0, c0 - 1), b = Math.min(COLS - 1, c1 + 1), lo = Math.max(0, r0 - 1), hi = Math.min(ROWS - 1, r1 + 1);
  for (const [layer, set] of [[back, backTex], [solid, tex]]) {
    for (let c = a; c <= b; c++) for (let r = lo; r <= hi; r++) drawFaces(bg, c, r, layer);
    for (let c = a; c <= b; c++) for (let r = lo; r <= hi; r++) { const t = layer[c][r]; if (!t) continue; if (layer === back && t === B.TORCH && r < heights[c]) bg.drawImage(backTex[B.CAVE][0], c * BLOCK, yOf(r)); bg.drawImage(set[t][(c * 7 + r * 13) % 4], c * BLOCK, yOf(r)); }
  }
  bg.restore();
  if (scaled !== base && scaled) { sg.save(); sg.beginPath(); sg.rect(x * R, y * R, w * R, h * R); sg.clip(); sg.clearRect(x * R, y * R, w * R, h * R); sg.imageSmoothingEnabled = false; sg.drawImage(base, x, y, w, h, x * R, y * R, w * R, h * R); sg.restore(); }
}
function refreshLight(c, r) { const key = c * ROWS + r, on = LIGHTS.has(back[c][r]) || LIGHTS.has(solid[c][r]); if (on) lights.set(key, [c, r]); else lights.delete(key); }
function setBlock(layer, c, r, t) { c = mod(c, COLS); if (r < 0 || r >= ROWS) return; layer[c][r] = t; refreshLight(c, r); paint(c - 1, c + 1, r - 1, r + 1); }
for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) refreshLight(c, r);
// Block placing was removed, so forget anything older visits saved.
const edits = {};
try { localStorage.removeItem('panel:world-edits'); } catch {}

/* ---- Character parts, prescaled so rotated limbs stay clean ---- */
function part(w, h, draw) { const c = cv(w * PX, h * PX), g = c.getContext('2d'); draw((x, y, W, H, col) => { g.fillStyle = col; g.fillRect(x * PX, y * PX, W * PX, H * PX); }); return { c, d: darken(c, .28), w, h }; }
function headPart(o) {
  return part(11, 12, p => {
    p(1, 3, 8, 8, o.skin);
    if (o.hair) { p(1, 3, 8, 2, o.hair); p(1, 5, 3, 3, o.hair); }
    p(6, 6, 1, 2, '#ffffff'); p(7, 6, 1, 2, o.eye || '#2a2a55'); if (o.mouth !== false) p(6, 9, 2, 1, o.mouthCol || '#8a5a45');
    if (o.brow) p(4, 5, 5, 1, o.brow);
    if (o.nose) p(8, 6, 3, 4, o.nose);
    if (o.snout) { p(8, 7, 3, 3, o.snout); p(9, 8, 1, 1, '#7a3a2a'); }
    if (o.hat === 'straw') { p(0, 2, 11, 1, '#d9b945'); p(2, 0, 7, 2, '#e6c95a'); p(2, 2, 7, 1, '#a0522d'); }
    if (o.hat === 'cap') { p(1, 1, 8, 3, o.hatCol); p(8, 3, 3, 1, o.hatCol); }
    if (o.hat === 'hood') { p(0, 1, 9, 3, o.hatCol); p(0, 4, 3, 7, o.hatCol); p(5, 9, 5, 2, o.scarf); }
    if (o.hat === 'helm') { const metal = o.hatCol || '#aeb8bf'; p(0, 1, 10, 4, metal); p(0, 4, 2, 5, metal); p(7, 5, 3, 1, metal); }
  });
}
function biped(o) { return { draw: drawBiped, height: 32 * (o.scale || 1), scale: o.scale || 1, head: headPart(o), torso: part(o.tw || 4, 12, p => { p(0, 0, o.tw || 4, 12, o.shirt); if (o.belt) p(0, 8, o.tw || 4, 2, o.belt); if (o.moss) { p(0, 2, 2, 3, o.moss); p((o.tw || 4) - 3, 7, 3, 3, o.moss); } }), arm: part(o.aw || 4, o.al || 12, p => { const l = o.al || 12, w = o.aw || 4; p(0, 0, w, l, o.sleeve || o.shirt); p(0, l - 4, w, 4, o.hand || o.skin); }), leg: part(o.lw || 4, 12, p => { p(0, 0, o.lw || 4, 12, o.pants); p(0, 9, o.lw || 4, 3, o.boots || '#4a3519'); }) }; }
// Some keys are historical: keg is the creeper, shade the enderman, tusker the piglin, guardian the iron golem, bandit the pillager, and smith, baker, weaver and farmer are villagers.
const KINDS = {
  builder: biped({ skin: '#e0a98a', hair: '#7a4a22', shirt: '#2f8fd1', pants: '#27457a', hat: 'cap', hatCol: '#e6a12e' }),
  miner: biped({ skin: '#c98d68', hair: '#2b1f14', shirt: '#7a6a55', pants: '#3a3a44', hat: 'helm' }),
  fisherman: biped({ skin: '#bd8a6b', brow: '#503524', nose: '#aa765d', shirt: '#876646', pants: '#695038', hat: 'straw', belt: '#41382d', mouth: false, tw: 6 }),
  trader: biped({ skin: '#bd8a6b', nose: '#aa765d', brow: '#503524', shirt: '#345397', pants: '#253861', hat: 'hood', hatCol: '#324f91', scarf: '#bd4936', belt: '#dfad4c', tw: 6, mouth: false }),
  farmer: biped({ skin: '#bd8a6b', brow: '#5a3a22', nose: '#a9785c', shirt: '#8a6336', pants: '#8a6336', hat: 'straw', belt: '#4a3519', mouth: false }),
  smith: biped({ skin: '#bd8a6b', brow: '#5a3a22', nose: '#a9785c', shirt: '#3a3a44', pants: '#3a3a44', belt: '#2a2a2a', mouth: false }),
  baker: biped({ skin: '#bd8a6b', brow: '#5a3a22', nose: '#a9785c', shirt: '#efe6d0', pants: '#efe6d0', belt: '#b23a2c', mouth: false }),
  weaver: biped({ skin: '#bd8a6b', brow: '#5a3a22', nose: '#a9785c', shirt: '#7d4bb5', pants: '#7d4bb5', belt: '#e6c95a', mouth: false }),
  guardian: biped({ skin: '#d6d3ca', shirt: '#c4c0b6', pants: '#aeaa9f', sleeve: '#d6d3ca', hand: '#bdb9af', boots: '#8f8b80', moss: '#4f8a2c', eye: '#7a1f12', brow: '#8f8b80', nose: '#bdb9af', mouth: false, tw: 13, aw: 6, al: 18, lw: 6, scale: 1.5 }),
  bandit: biped({ skin: '#a3a296', shirt: '#4a4453', pants: '#2f2b38', eye: '#2a2a2a', brow: '#2a2a2a', nose: '#8f8e82', mouth: false, belt: '#6b4f2a' }),
  zombie: biped({ skin: '#6f9a63', hair: '#3f5f3a', shirt: '#3f6f8a', pants: '#2f3a55', eye: '#20180f', mouth: false, belt: '#2a2a2a' }),
  skeleton: biped({ skin: '#d9d7cc', shirt: '#c9c6b8', pants: '#b6b3a4', sleeve: '#d9d7cc', hand: '#c9c6b8', boots: '#a09d8e', eye: '#1a1a1a', mouth: false, belt: '#8a8778' }),
  frost: biped({ skin: '#c7dfea', shirt: '#9cc4d8', pants: '#8ab0c4', sleeve: '#c7dfea', hand: '#b6d4e2', boots: '#7a9cb0', eye: '#2a4a6a', mouth: false, hair: '#e8f6fc' }),
  shade: biped({ skin: '#16121e', shirt: '#1d1828', pants: '#16121e', sleeve: '#16121e', hand: '#16121e', boots: '#0e0b14', eye: '#d946ef', mouth: false, tw: 3, aw: 3, al: 20, lw: 3, scale: 1.55 }),
  tusker: biped({ skin: '#e0a090', snout: '#efb9a6', shirt: '#7a4a28', pants: '#4a2c1a', eye: '#2a1a10', mouth: false, belt: '#c9a227', scale: 1.1 }),
  knight: biped({ skin: '#e0a98a', hair: '#7a4a22', shirt: '#9aa6ad', pants: '#7b8790', sleeve: '#b4bfc6', boots: '#5e6a73', hat: 'helm', belt: '#c9a227' }),
  paladin: biped({ skin: '#c98d68', hair: '#2b1f14', shirt: '#d9b945', pants: '#a88a2a', sleeve: '#e6c95a', boots: '#7a6420', hat: 'helm', hatCol: '#dfbc48', belt: '#2f6fb2' }),
  voyager: biped({ skin: '#f0c3a4', hair: '#7d2f7d', shirt: '#4ad0d8', pants: '#2e8c93', sleeve: '#6fe0e6', boots: '#1f6168', hat: 'helm', hatCol: '#64ccc8', belt: '#efe6d0' }),
  ranger: biped({ skin: '#d8a07f', hair: '#3f2d18', shirt: '#3f7a3a', pants: '#4a3a24', hat: 'hood', hatCol: '#2f5f2c', scarf: '#2f5f2c', belt: '#6b4f2a' }),
  scout: biped({ skin: '#a87452', hair: '#191919', shirt: '#8a4a2a', pants: '#3a3a44', hat: 'cap', hatCol: '#2f5f2c', belt: '#2a1c0e' }),
  homesteader: biped({ skin: '#f0c3a4', hair: '#b5502f', shirt: '#b84a3a', pants: '#3f6f8a', hat: 'straw', belt: '#6b4f2a' }),
  seeker: biped({ skin: '#c9926f', hair: '#d7d7d7', shirt: '#2f6f6a', pants: '#2a3a44', hat: 'hood', hatCol: '#1f4f4a', scarf: '#a7f3d0', belt: '#c9a227' }),
  runner: biped({ skin: '#e0a98a', hair: '#e6a12e', shirt: '#f2d44b', pants: '#3a3a55', hat: 'cap', hatCol: '#e0392d' }),
  speed: biped({ skin: '#d8a07f', hair: '#191919', shirt: '#ff5ab0', pants: '#2a2a3a', hat: 'cap', hatCol: '#5decf5', belt: '#5decf5' }),
  keg: { draw: drawKeg, height: 26, bw: 10 },
  spider: { draw: drawSpider, height: 16, bw: 22 },
  wolf: wolfKind('#d3cfc7', '#999991', '#efece6'),
  fox: foxKind('#cd682c', '#994722', '#f5e8cb'),
  snowfox: foxKind('#e8edf3', '#bbc6ce', '#ffffff'),
  rabbit: quad({ bw: 9, bh: 6, lh: 3, lw: 2, gait: 18, fur: '#a8835a', spots: '#8a6a44', chest: '#efe6d0', ear: '#a8835a', long: true, head: 6 }),
  snowrabbit: quad({ bw: 9, bh: 6, lh: 3, lw: 2, gait: 18, fur: '#f4f6f8', spots: '#dfe6ec', chest: '#ffffff', ear: '#f4f6f8', long: true, head: 6 }),
  goat: quad({ bw: 18, bh: 11, lh: 9, lw: 3, gait: 9, fur: '#e6e2d6', spots: '#c9c4b4', chest: '#f4f1e8', ear: '#a89f88', horns: true, head: 9 }),
  bear: quad({ bw: 28, bh: 16, lh: 11, lw: 6, gait: 6, fur: '#f2efe6', spots: '#ddd8cb', chest: '#ffffff', ear: '#c9c4b4', head: 12 }),
  cow: { draw: drawQuad, height: 26, bw: 24, bh: 13, lh: 9, lw: 4, gait: 7,
    body: part(24, 13, p => { p(0, 0, 24, 13, '#efeae0'); p(3, 0, 7, 8, '#26262a'); p(14, 3, 6, 8, '#26262a'); p(10, 10, 5, 3, '#26262a'); p(9, 11, 5, 2, '#f0a8b0'); }),
    leg: part(4, 9, p => { p(0, 0, 4, 9, '#efeae0'); p(0, 7, 4, 2, '#3a3a3a'); }), head: part(11, 11, p => { p(0, 0, 10, 10, '#efeae0'); p(0, 0, 5, 5, '#26262a'); p(0, -0, 2, 2, '#c9c0b0'); p(5, 6, 5, 4, '#f0a8b0'); p(6, 3, 2, 2, '#191919'); p(1, 0, 2, 1, '#c9c0b0'); }) },
  sheep: { draw: drawQuad, height: 24, bw: 20, bh: 13, lh: 8, lw: 3, gait: 8,
    body: part(20, 13, p => { p(0, 0, 20, 13, '#f2eee6'); for (const [x, y] of [[2, 1], [8, 4], [14, 2], [5, 8], [12, 9]]) p(x, y, 4, 3, '#d9d3c6'); }),
    leg: part(3, 8, p => { p(0, 0, 3, 8, '#4a443c'); }), head: part(9, 9, p => { p(0, 0, 8, 8, '#4a443c'); p(0, 0, 4, 3, '#f2eee6'); p(5, 3, 2, 2, '#ffffff'); p(6, 3, 1, 2, '#191919'); }) },
  hen: { draw: drawQuad, height: 13, bw: 9, bh: 8, lh: 4, lw: 1, gait: 16,
    body: part(9, 8, p => { p(0, 0, 9, 8, '#f4f1e8'); p(0, 1, 3, 4, '#d9d3c6'); }), leg: part(1, 4, p => { p(0, 0, 1, 4, '#e6a12e'); }), head: part(6, 7, p => { p(0, 2, 5, 5, '#f4f1e8'); p(1, 0, 3, 2, '#d83a2e'); p(5, 4, 1, 1, '#e6a12e'); p(3, 3, 1, 1, '#191919'); }) },
};
const ITEM = {
  pick: part(9, 12, p => { p(4, 3, 1, 9, '#6b4f2a'); p(1, 1, 7, 2, '#9aa6ad'); p(0, 2, 2, 2, '#9aa6ad'); p(7, 2, 2, 2, '#9aa6ad'); }),
  hammer: part(7, 11, p => { p(3, 3, 1, 8, '#6b4f2a'); p(0, 0, 7, 4, '#7b7b7b'); }),
  hoe: part(7, 13, p => { p(3, 2, 1, 11, '#6b4f2a'); p(3, 1, 4, 2, '#9aa6ad'); }),
  rod: part(3, 20, p => { p(1, 0, 1, 20, '#7a5c31'); }),
  bow: Object.assign(part(9, 18, p => { const w = '#6b4a22'; p(1, 0, 3, 1, w); p(3, 1, 2, 2, w); p(5, 3, 1, 3, w); p(6, 6, 1, 6, w); p(5, 12, 1, 3, w); p(3, 15, 2, 2, w); p(1, 17, 3, 1, w); p(1, 1, 1, 16, '#e8e8e8'); }), { ay: .5 }),
  sword: part(5, 15, p => { p(2, 0, 1, 11, '#d6dde2'); p(1, 1, 3, 9, '#b6c0c8'); p(0, 11, 5, 1, '#c9a227'); p(2, 12, 1, 3, '#5a4122'); }),
  axe: part(9, 13, p => { p(4, 2, 1, 11, '#6b4f2a'); p(0, 0, 5, 6, '#9aa6ad'); p(0, 1, 1, 4, '#d6dde2'); }),
  spear: Object.assign(part(3, 28, p => { p(1, 5, 1, 23, '#7a5c31'); p(0, 1, 3, 4, '#b6c0c8'); p(1, 0, 1, 1, '#d6dde2'); }), { ay: .7 }),
  club: part(7, 13, p => { p(3, 6, 1, 7, '#6b4f2a'); p(1, 0, 5, 7, '#7a5c31'); p(2, 1, 1, 1, '#c9a227'); p(4, 4, 1, 1, '#c9a227'); }),
  shield: part(8, 11, p => { p(0, 0, 8, 9, '#2f6fb2'); p(1, 9, 6, 1, '#2f6fb2'); p(3, 10, 2, 1, '#2f6fb2'); p(3, 0, 2, 10, '#efd26a'); p(0, 4, 8, 2, '#efd26a'); }),
  flower: part(5, 8, p => { p(2, 3, 1, 5, '#3a8c2e'); p(0, 0, 5, 4, '#e2574c'); p(2, 1, 1, 2, '#fff3b0'); }),
  emerald: part(6, 8, p => { p(1, 0, 4, 8, '#176c45'); p(0, 2, 6, 4, '#176c45'); p(1, 1, 4, 5, '#30bf70'); p(2, 1, 2, 2, '#a8f5bf'); }),
};
const EMOTE = {
  heart: part(9, 8, p => { p(1, 1, 3, 2, '#e0392d'); p(5, 1, 3, 2, '#e0392d'); p(0, 2, 9, 2, '#e0392d'); p(1, 4, 7, 1, '#e0392d'); p(2, 5, 5, 1, '#e0392d'); p(3, 6, 3, 1, '#e0392d'); p(4, 7, 1, 1, '#e0392d'); }),
  gem: part(9, 8, p => { p(2, 0, 5, 1, '#7ee8ea'); p(0, 1, 9, 3, '#37d67a'); p(2, 4, 5, 2, '#16834a'); p(4, 6, 1, 2, '#16834a'); }),
  note: part(7, 9, p => { p(4, 0, 3, 2, '#fcd34d'); p(4, 0, 1, 7, '#fcd34d'); p(1, 6, 4, 3, '#fcd34d'); }),
  ask: part(6, 9, p => { p(1, 0, 4, 1, '#ffffff'); p(4, 1, 2, 2, '#ffffff'); p(2, 3, 3, 1, '#ffffff'); p(2, 4, 2, 2, '#ffffff'); p(2, 7, 2, 2, '#ffffff'); }),
  anger: part(8, 8, p => { p(1, 1, 2, 2, '#e0392d'); p(5, 1, 2, 2, '#e0392d'); p(3, 3, 2, 2, '#e0392d'); p(1, 5, 2, 2, '#e0392d'); p(5, 5, 2, 2, '#e0392d'); }),
  fish: part(10, 6, p => { p(1, 1, 6, 4, '#7fb6f0'); p(7, 0, 3, 6, '#4a82ec'); p(2, 2, 1, 1, '#191919'); }),
  alert: part(4, 9, p => { p(1, 0, 2, 6, '#fcd34d'); p(1, 7, 2, 2, '#fcd34d'); }),
  shine: part(7, 7, p => { p(3, 0, 1, 7, '#fff3b0'); p(0, 3, 7, 1, '#fff3b0'); p(2, 2, 3, 3, '#fff3b0'); }),
  sleep: part(8, 9, p => { p(3, 0, 5, 1, '#e8eefc'); p(6, 1, 1, 1, '#e8eefc'); p(5, 2, 1, 1, '#e8eefc'); p(4, 3, 1, 1, '#e8eefc'); p(3, 4, 5, 1, '#e8eefc'); p(0, 5, 3, 1, '#b9c4e0'); p(1, 6, 1, 1, '#b9c4e0'); p(0, 7, 3, 1, '#b9c4e0'); }),
  bark: part(9, 8, p => { p(0, 3, 2, 2, '#ffffff'); p(3, 1, 1, 2, '#ffffff'); p(4, 0, 1, 1, '#ffffff'); p(3, 5, 1, 2, '#ffffff'); p(4, 7, 1, 1, '#ffffff'); p(6, 0, 1, 3, '#ffffff'); p(7, 3, 1, 2, '#ffffff'); p(6, 5, 1, 3, '#ffffff'); }),
};
function wolfKind(fur, mane, muzzle) {
  const wolf = quad({ bw: 16, bh: 8, lh: 8, lw: 2, gait: 10, fur, spots: mane, chest: muzzle, ear: mane, head: 7 });
  wolf.body = part(16, 8, paint => {
    paint(0, 1, 16, 7, fur); paint(9, 0, 7, 8, mane);
  });
  wolf.head = part(11, 10, paint => {
    paint(0, 0, 2, 4, mane); paint(4, 0, 2, 4, fur); paint(0, 3, 7, 6, fur);
    paint(5, 4, 1, 2, '#292727'); paint(6, 6, 5, 3, muzzle); paint(9, 5, 2, 2, '#292727');
  });
  wolf.tail = part(3, 9, paint => paint(0, 0, 3, 9, fur));
  wolf.tailA = 0.85;
  return wolf;
}
function foxKind(coat, shadow, bib) {
  const fox = quad({ bw: 16, bh: 6, lh: 5, lw: 2, gait: 12, fur: coat, spots: shadow, chest: bib, ear: shadow, head: 7 });
  fox.body = part(16, 6, paint => { paint(0, 0, 16, 6, coat); paint(1, 5, 11, 1, shadow); paint(13, 2, 3, 4, bib); });
  fox.leg = part(2, 5, paint => { paint(0, 0, 2, 5, shadow); paint(0, 2, 2, 3, '#352e32'); });
  fox.head = part(11, 10, paint => {
    paint(0, 0, 3, 5, shadow); paint(4, 0, 3, 5, coat); paint(0, 0, 3, 1, '#352e32'); paint(4, 0, 3, 1, '#352e32');
    paint(0, 4, 8, 5, coat); paint(5, 5, 2, 1, '#292727'); paint(2, 7, 9, 2, bib); paint(9, 6, 2, 2, '#352e32');
  });
  fox.tail = part(5, 13, paint => { paint(0, 0, 5, 13, coat); paint(0, 9, 5, 4, bib); });
  fox.tailA = 1.35;
  return fox;
}
function quad(o) {
  const b = o.bw, h = o.bh, hd = o.head;
  return { draw: drawQuad, height: o.lh + h + 4, bw: b, bh: h, lh: o.lh, lw: o.lw, gait: o.gait,
    body: part(b, h, p => { p(0, 0, b, h, o.fur); p(2, 1, Math.max(2, b >> 2), Math.max(2, h >> 1), o.spots); p(b - (b >> 2) - 2, h - (h >> 1), b >> 2, h >> 1, o.spots); }),
    leg: part(o.lw, o.lh, p => { p(0, 0, o.lw, o.lh, o.spots); }),
    head: part(hd + 3, hd + 4, p => { p(0, 3, hd, hd, o.fur); p(hd - 3, hd - 1, 3, 4, o.chest); p(hd - 3, 6, 2, 2, '#191919'); if (o.long) { p(1, 0, 2, 4, o.ear); p(4, 0, 2, 4, o.ear); } else { p(0, 1, 3, 3, o.ear); p(hd - 4, 1, 3, 3, o.ear); } if (o.horns) { p(0, 0, 2, 4, '#a89f88'); p(1, 0, 4, 2, '#a89f88'); } }),
    tail: o.tail ? part(4, Math.max(8, b >> 1), p => { p(1, 0, 3, Math.max(8, b >> 1) - 2, o.fur); p(1, Math.max(8, b >> 1) - 3, 3, 3, o.chest); }) : null };
}
/* Cats follow the blocky Minecraft cat build, drawn in code, no
   textures: a long box body held high on chunky legs, a flat-faced box head with square ear nubs,
   a small light muzzle with a pink nose, green eyes, a long thin tail angled up and back; darker
   back, lighter belly. Markings follow the breed. Sitting is its own drawing (body angled up,
   front legs straight, head level, tail on the ground), never the walking body tilted. */
const CAT_MARKS = { tabby: 'stripe', red: 'stripe', british_shorthair: 'stripe', siamese: 'points', ragdoll: 'points', calico: 'patch', jellie: 'patch' };
const tone = (hex, f) => '#' + [1, 3, 5].map(i => Math.round(Math.min(255, Math.max(0, parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join('');
function catKind(fur, spots, chest, ear, marks = 'plain') {
  const b = 14, h = 5, pt = marks === 'points', back = tone(fur, .9), under = tone(chest, .88), eye = pt ? '#4a8fd8' : '#7ccf4a', nose = '#d97a96';
  const muzzle = pt ? spots : chest, paw = pt ? ear : chest, tip = pt ? ear : marks === 'stripe' ? spots : back;
  return { draw: drawQuad, height: 16, bw: b, bh: h, lh: 5, lw: 2, gait: 11, tailA: 2.25,
    body: part(b, h, p => {
      p(0, 0, b, h, fur); p(0, 0, b, 1, back); p(1, h - 2, b - 2, 2, chest); p(1, h - 1, b - 2, 1, under);
      if (marks === 'stripe') for (const x of [2, 5, 8, 11]) p(x, 0, 2, 2, spots);
      if (marks === 'patch') { p(1, 0, 4, 2, spots); p(8, 0, 4, 3, ear); }
      if (pt) p(0, 0, 3, 3, spots);
    }),
    leg: part(2, 5, p => { p(0, 0, 2, 5, fur); p(0, 4, 2, 1, paw); }),
    head: part(10, 8, p => {
      p(3, 1, 1, 1, ear); p(5, 1, 1, 1, ear);
      p(3, 2, 5, 4, fur); p(3, 2, 5, 1, back);
      if (marks === 'stripe') { p(4, 2, 1, 1, spots); p(6, 2, 1, 1, spots); }
      if (pt) p(5, 3, 3, 3, spots);
      p(6, 3, 1, 1, eye); p(8, 4, 2, 2, muzzle); p(9, 4, 1, 1, nose);
    }),
    tail: part(1, 11, p => { p(0, 0, 1, 11, fur); p(0, 8, 1, 3, tip); }),
    sit: part(15, 14, p => {
      p(0, 13, 6, 1, fur); p(0, 13, 2, 1, tip);                                   // tail on the ground
      for (const [y, x0, x1] of [[12, 3, 8], [11, 3, 8], [10, 4, 9], [9, 5, 10], [8, 6, 10], [7, 7, 11], [6, 8, 11], [5, 8, 11]]) p(x0, y, x1 - x0 + 1, 1, fur);
      for (const [y, x] of [[11, 3], [10, 4], [9, 5], [8, 6], [7, 7], [6, 8]]) p(x, y, 1, 1, back);  // darker back line
      if (marks === 'stripe') for (const [y, x] of [[11, 4], [9, 6], [7, 8]]) p(x, y, 2, 1, spots);
      if (marks === 'patch') { p(4, 10, 3, 2, spots); p(8, 6, 3, 2, ear); }
      p(4, 12, 5, 1, under); p(5, 13, 4, 1, paw);                               // folded hind leg
      p(10, 8, 2, 6, fur); p(10, 13, 2, 1, paw); p(11, 6, 1, 2, chest);          // straight front legs, chest
      p(9, 1, 5, 4, fur); p(9, 1, 5, 1, back); p(9, 0, 1, 1, ear); p(11, 0, 1, 1, ear);
      if (pt) p(11, 2, 3, 3, spots); else if (marks === 'stripe') p(10, 1, 1, 1, spots);
      p(12, 2, 1, 1, eye); p(13, 3, 2, 2, muzzle); p(14, 3, 1, 1, nose);
    }) };
}
const CREEP = ['#5fa34a', '#4f8f3e', '#6fb85a', '#3f7a33', '#82c56c'];
const KEG = { body: part(6, 13, p => { for (let y = 0; y < 13; y++) for (let x = 0; x < 6; x++) p(x, y, 1, 1, CREEP[(x * 7 + y * 13 + x * y) % 5]); }), head: part(8, 8, p => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) p(x, y, 1, 1, CREEP[(x * 11 + y * 5 + x * y) % 5]); p(5, 2, 2, 2, '#16121e'); p(6, 4, 2, 1, '#16121e'); p(5, 5, 3, 2, '#16121e'); p(5, 7, 1, 1, '#16121e'); }), leg: part(3, 5, p => { for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) p(x, y, 1, 1, CREEP[(x * 3 + y * 7) % 5]); }) };
function drawKeg(g, a) {
  const sw = Math.sin(a.walk) * .6 * a.mv, pulse = a.hiss ? 1 + Math.sin(NOW * 28) * .08 : 1;
  limb(g, KEG.leg, -2, -5, sw, true); limb(g, KEG.leg, 2, -5, -sw, true); limb(g, KEG.leg, -2, -5, -sw); limb(g, KEG.leg, 2, -5, sw);
  g.save(); g.translate(0, -5); g.scale(pulse, pulse); g.drawImage(KEG.body.c, -3, -13, 6, 13); g.drawImage(KEG.head.c, -4, -21, 8, 8);
  if (a.hiss) { g.globalAlpha = .4 + .4 * Math.sin(NOW * 28); g.fillStyle = '#ffffff'; g.fillRect(-4, -21, 8, 21); g.globalAlpha = 1; }
  g.restore();
}
const SPIDER = { body: part(14, 9, p => { p(0, 0, 14, 9, '#2a2430'); p(3, 2, 8, 2, '#3f3648'); }), head: part(8, 7, p => { p(0, 0, 8, 7, '#1d1924'); p(4, 2, 2, 2, '#e0392d'); p(6, 3, 2, 2, '#e0392d'); }), leg: part(2, 12, p => { p(0, 0, 2, 12, '#1d1924'); }) };
function drawSpider(g, a) {
  if (a.strong) g.globalAlpha = .55;
  const sw = Math.sin(a.walk) * .35 * (a.mv + .15);
  for (let i = 0; i < 4; i++) { limb(g, SPIDER.leg, -4 + i * 3, -8, .9 - i * .55 + (i % 2 ? sw : -sw), true); limb(g, SPIDER.leg, -4 + i * 3, -8, -.9 + i * .3 + (i % 2 ? -sw : sw)); }
  g.drawImage(SPIDER.body.c, -9, -14, 14, 9); g.drawImage(SPIDER.head.c, 3, -13, 8, 7);
}
function limb(g, p, x, y, a, dark, after) { g.save(); g.translate(x, y); g.rotate(a); g.drawImage(dark ? p.d : p.c, -p.w / 2, 0, p.w, p.h); if (after) after(); g.restore(); }
const ARMOR_HELM = part(11, 12, p => { p(0, 2, 10, 4, '#c9a227'); p(1, 1, 8, 1, '#f2d76b'); p(0, 6, 3, 3, '#8a6d16'); p(4, 0, 2, 2, '#a24bdc'); });
function drawBiped(g, a) {
  // Endermen never wear the storm and full-moon armour; their power is the teleport.
  const k = a.kind, sw = Math.sin(a.walk) * .75 * a.mv, armour = a.strong && k !== KINDS.shade;
  if (k.scale !== 1) g.scale(k.scale, k.scale);
  if (a.swimming) g.rotate(.65 + Math.sin(NOW * 3 + a.x * .01) * .04);
  limb(g, k.arm, 0, -23, -sw + (a.armBShown ?? 0), true);
  limb(g, k.leg, -k.leg.w * .1, -12, sw, true);
  g.drawImage(k.torso.c, -k.torso.w / 2, -24, k.torso.w, 12);
  if (armour) { k.plate ||= part(k.torso.w + 2, 10, p => { p(0, 0, k.torso.w + 2, 10, '#c9a227'); p(1, 1, k.torso.w, 2, '#f2d76b'); p(0, 7, k.torso.w + 2, 3, '#8a6d16'); }); g.drawImage(k.plate.c, -(k.torso.w + 2) / 2, -25, k.torso.w + 2, 10); }
  if (a.shield) g.drawImage(ITEM.shield.c, 1, -21, 8, 11);
  limb(g, k.leg, k.leg.w * .1, -12, -sw);
  g.save(); g.translate(0, -24); g.rotate(a.headA || 0); g.drawImage(k.head.c, -5, -11, k.head.w, k.head.h); if (armour) g.drawImage(ARMOR_HELM.c, -5, -11, 11, 12); g.restore();
  limb(g, k.arm, 0, -23, sw + (a.armShown || 0), false, a.item ? () => { const it = ITEM[a.item]; g.save(); g.translate(0, k.arm.h - 2); g.rotate(a.itemA ?? 1.1); g.drawImage(it.c, -it.w / 2, -it.h * (it.ay ?? 1) + 2, it.w, it.h); g.restore(); } : null);
}
function heldItemTip(a) {
  const k = a.kind, it = ITEM[a.item], arm = Math.sin(a.walk) * .75 * a.mv + (a.armShown || 0);
  const angle = arm + (a.itemA ?? 1.1), reach = it.h * (it.ay ?? 1) - 2;
  const handX = -Math.sin(arm) * (k.arm.h - 2), handY = -23 + Math.cos(arm) * (k.arm.h - 2);
  const scale = k.scale || 1;
  return { x: a.x + a.dir * scale * (handX + Math.sin(angle) * reach), y: a.y + a.yo + scale * (handY - Math.cos(angle) * reach) };
}
// Resting poses for pets: sit (front up, back legs folded), stretch (front low, paws forward) and sleep (lying flat, head down).
function drawPose(g, a) {
  if (a.pose === 'sit' && a.kind.sit) {
    const k = a.kind; g.drawImage(k.sit.c, -7, -13, k.sit.w, k.sit.h);
    if (a.collar) { g.fillStyle = a.collar; g.fillRect(2, -8, 2, 1); }
    return;
  }
  const k = a.kind, pose = a.pose, lift = pose === 'sit' ? k.lh * .6 : pose === 'sleep' ? k.lh - 1 : 0, tilt = pose === 'sit' ? -.42 : pose === 'stretch' ? .24 : 0;
  const px = -k.bw / 2, py = -k.lh + lift + 1, c = Math.cos(tilt), s = Math.sin(tilt), at = d => [px + d * c, py + d * s];
  if (pose === 'sit') { g.drawImage(k.leg.d, px + 1, -k.lw, k.lh, k.lw); const [fx, fy] = at(k.bw - k.lw - 1); g.drawImage(k.leg.d, fx - k.lw - 1, fy, k.lw, -fy); g.drawImage(k.leg.c, fx, fy, k.lw, -fy); }
  if (pose === 'stretch') { const [rx, ry] = at(k.lw + 1); g.drawImage(k.leg.d, rx - 1, ry, k.lw, -ry); g.drawImage(k.leg.c, rx + 1, ry, k.lw, -ry); const [fx] = at(k.bw - 2); g.drawImage(k.leg.c, fx - 1, -k.lw, k.lh + 2, k.lw); }
  g.save(); g.translate(px, py); g.rotate(tilt);
  if (k.tail) limb(g, k.tail, 1, -k.bh + 1, pose === 'sleep' ? (k.tailA ? 1.65 : 2.3) : pose === 'sit' ? (k.tailA ? 1.95 : .5) + Math.sin(NOW * 2 + a.x) * .15 : (k.tailA ?? 1) + Math.sin(NOW * 6 + a.x) * .3);
  g.drawImage(k.body.c, 0, -k.bh + (pose === 'sleep' ? Math.sin(NOW * 2) * .3 : 0), k.bw, k.bh);
  if (a.collar) { g.fillStyle = a.collar; if (k.sit) g.fillRect(k.bw - 2, -k.bh, 1, k.bh - 1); else g.fillRect(k.bw - 3, -k.bh + 1, 2, Math.max(2, k.bh - 3)); }
  g.translate(k.bw - 1, -k.bh + 3); g.rotate((pose === 'sleep' ? .35 : 0) + (a.headA || 0) - tilt * .6); g.drawImage(k.head.c, -2, -6, k.head.w, k.head.h);
  g.restore();
}
function drawQuad(g, a) {
  if (a.baby) g.scale(.62, .62);
  if (a.pose) return drawPose(g, a);
  const k = a.kind, sw = Math.sin(a.walk) * .55 * a.mv, xs = k.bw / 2 - k.lw;
  limb(g, k.leg, -xs + 2, -k.lh, sw, true); limb(g, k.leg, xs - 2, -k.lh, -sw, true);
  g.drawImage(k.body.c, -k.bw / 2, -k.lh - k.bh + 1 + Math.sin(a.walk * 2) * .4 * a.mv, k.bw, k.bh);
  limb(g, k.leg, -xs, -k.lh, -sw); limb(g, k.leg, xs, -k.lh, sw);
  if (k.tail) limb(g, k.tail, -k.bw / 2, -k.lh - k.bh + 2, (k.tailA ?? 1) + Math.sin(NOW * (k.tailA ? 3 : 8) + a.x) * .35 * (a.mv * .5 + .5));
  if (a.collar) { g.fillStyle = a.collar; if (k.sit) g.fillRect(k.bw / 2 - 2, -k.lh - k.bh + 1, 1, k.bh - 1); else g.fillRect(k.bw / 2 - 3, -k.lh - k.bh + 2, 2, Math.max(2, k.bh - 3)); }
  g.save(); g.translate(k.bw / 2 - 1, -k.lh - k.bh + 4); g.rotate(a.headA || 0); g.drawImage(k.head.c, -2, -6, k.head.w, k.head.h); g.restore();
}

/* ---- Time of day, on the visitor's own clock ---- */
const clockMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
const SKIES = {
  night: ['#060a20', '#080d27', '#0a102e', '#0d1435', '#10183c', '#131c44', '#17204b', '#1a2552', '#1e2a59', '#222f61'],
  dawn: ['#2b3768', '#3a4279', '#4d4c88', '#6a5592', '#8d5f94', '#b26a8d', '#d27c7c', '#e8926a', '#f4aa66', '#ffd38a'],
  day: ['#3a79d4', '#4585db', '#5191e1', '#5f9de7', '#6fa9ec', '#80b5f0', '#93c1f4', '#a7cdf7', '#bbd9fa', '#d0e6fc'],
  dusk: ['#1f2a5e', '#35306e', '#573a7c', '#7d4583', '#a55080', '#c95f6f', '#e2745a', '#ef8f4d', '#f7ab4f', '#fcc865'],
};
const KEYS = [[0, 'night', 0, 0], [325, 'night', 0, 0], [375, 'dawn', .55, 1], [450, 'day', 1, 0], [1000, 'day', 1, 0], [1072, 'dusk', .55, 1], [1130, 'night', 0, 0], [1440, 'night', 0, 0]];
const storm = ['#242a33', '#293039', '#2f3640', '#343c47', '#39424e', '#3f4955', '#444f5c', '#4a5563', '#505b6a', '#566171'].map(rgb);
let sky = { day: 1, warm: 0, night: 0 }, skyEl, stars, sun, moon, far = [], lastSky = -1;
function updateSky(force) {
  const m = clockMinutes();
  if (!force && Math.abs(m - lastSky) < .25) return; lastSky = m;
  let i = 0; while (i < KEYS.length - 2 && m >= KEYS[i + 1][0]) i++;
  const [m0, a, d0, w0] = KEYS[i], [m1, b, d1, w1] = KEYS[i + 1], t = clamp((m - m0) / (m1 - m0));
  const stormy = document.documentElement.dataset.sky === 'unavailable';
  const cols = SKIES[a].map((c, n) => { const A = rgb(c), Z = rgb(SKIES[b][n]); return [0, 1, 2].map(k => { const v = lerp(A[k], Z[k], t); return Math.round(stormy ? lerp(v, storm[n][k], .85) : v); }); });
  skyEl.style.backgroundImage = `linear-gradient(${cols.map((c, n) => `rgb(${c}) ${n * 10}% ${(n + 1) * 10}%`).join(',')})`;
  const day = lerp(d0, d1, t) * (stormy ? .55 : 1), warm = stormy ? 0 : lerp(w0, w1, t);
  sky = { day, warm, night: 1 - day };
  const month = new Date().getMonth();
  sky.accent = ['#e2f6ff', '#ffb6cd', '#ffe887', '#ec8834'][Math.floor(((month + 1) % 12) / 3)];
  stars.style.opacity = stormy ? 0 : clamp(1 - day * 2.4);
  const place = (el, p, up) => { const W = innerWidth, H = skyEl.offsetHeight; el.style.transform = `translate3d(${(.08 + .84 * p) * W}px, ${H * (.92 - .84 * Math.sin(Math.PI * p))}px, 0)`; el.style.opacity = up ? 1 : 0; };
  const sunP = (m - 360) / 720, moonP = mod(m - 1080, 1440) / 720;
  place(sun, clamp(sunP, -.1, 1.1), !stormy && sunP > -.08 && sunP < 1.08); place(moon, clamp(moonP, -.1, 1.1), !stormy && moonP < 1.08);
  const phase = moonPhase(), shadow = Math.round((1 - (1 - Math.abs(phase - .5) * 2)) * 96) * (phase < .5 ? 1 : -1);
  moon.style.boxShadow = `inset ${shadow}px 0 0 #0c1233, inset 24px 24px 0 #c4cddb, inset -12px -12px 0 #eef2f8, 0 0 0 ${fullMoon() ? '18px #dfe6f044, 0 0 0 36px #dfe6f01a' : '12px #dfe6f022'}`;
  const f = `brightness(${(.34 + .66 * day).toFixed(3)}) saturate(${(.62 + .38 * day).toFixed(3)}) sepia(${(warm * .28).toFixed(3)})`;
  far.forEach(el => { el.style.filter = el.classList.contains('clouds') ? `brightness(${((.30 + .70 * day) * (stormy ? .62 : 1)).toFixed(3)}) sepia(${(warm * .5).toFixed(3)})` : f; });
  const clock = document.querySelector('#world-clock span');
  if (clock) { const h = Math.floor(m / 60), n = Math.floor(m % 60); clock.textContent = `${String(h).padStart(2, '0')}:${String(n).padStart(2, '0')}`; }
}
const isNight = () => { const m = clockMinutes(); return m < 345 || m > 1110; };
const stormActive = () => document.documentElement.dataset.sky === 'unavailable';
const danger = () => isNight() || stormActive();
// Real lunar phase: 0 new, 0.5 full (29.53-day cycle from the new moon of 2000-01-06 18:14 UTC).
const moonPhase = () => mod((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588, 1);
const fullMoon = () => Math.abs(moonPhase() - .5) < .035;

/* ---- Characters and their stories, written as generators that run one frame at a time ---- */
// Rule that keeps animation sane: one thing drives a character at a time. A scene "holds" its
// cast, which pauses their own brains, and "release" returns them to a neutral pose.
let DT = 0, NOW = 0;
const G = {};
const actors = [], parts = [], timers = [], shots = [], directors = [];
const col = x => Math.floor(mod(x, WORLD) / BLOCK);
const X = c => (c + .5) * BLOCK;
function actor(kind, x, extra = {}) {
  const a = { kind: KINDS[kind], x, y: 0, yo: 0, vy: 0, dir: Math.random() < .5 ? -1 : 1, walk: 0, mv: 0, moving: false, speed: 26, arm: 0, armShown: 0, armBShown: 0, headA: 0, swimming: false, waterHop: null, hidden: false, held: false, emote: null, ...extra };
  a.baseItem = a.item ?? null; a.baseItemA = a.itemA; a.baseArm = a.arm; a.baseArmB = a.armB;
  a.y = a.floor ?? yOf(ground(col(x))); actors.push(a); return a;
}
const after = (t, fn) => timers.push({ t, fn });
function* wait(t) { while ((t -= DT) > 0) yield; }
function stepTo(a, x, speed = a.speed) {
  const d = x - a.x; if (Math.abs(d) < 2) return true;
  a.dir = d > 0 ? 1 : -1; a.moving = true;
  const here = surfaceAt(a.x), ahead = a.x + a.dir * 7;
  if (a.floor === undefined && !here.water && !a.vy && !a.yo && surfaceAt(ahead).water && waterWidthAhead(ahead, a.dir) <= BLOCK) {
    a.vy = -220; a.waterHop = { y: a.y };
  }
  const pace = a.waterHop ? Math.max(speed, 48) : here.water && a.floor === undefined ? speed * .55 : speed;
  a.x += a.dir * Math.min(Math.abs(d), pace * DT); a.walk += DT * pace * .3;
  return false;
}
function* walkTo(a, x, speed = a.speed) { let guard = Math.abs(x - a.x) / (speed * .55) + 3; while (!stepTo(a, x, speed) && (guard -= DT) > 0) yield; }
function followSurface(a, dt) {
  const surface = surfaceAt(a.x), wet = a.floor === undefined && surface.water;
  const airborneHop = a.waterHop && (a.yo < 0 || a.vy < 0);
  a.swimming = wet && !airborneHop && a.yo > -6;
  a.waterY = surface.y;
  const immersion = Math.min(a.kind.height * .36, Math.max(0, surface.depth - 2));
  const target = a.floor ?? (wet ? airborneHop ? a.waterHop.y : surface.y + immersion + Math.sin(NOW * 3 + a.x * .04) * 1.3 : surface.y);
  a.y += (target - a.y) * Math.min(1, dt * 11);
  if (a.vy || a.yo) { a.vy += 620 * dt; a.yo += a.vy * dt; if (a.yo >= 0) { a.yo = 0; a.vy = 0; } }
  if (a.waterHop && !a.yo && !a.vy) a.waterHop = null;
}
function* all(...gens) { let live = gens; while (live.length) { live = live.filter(g => !g.next().done); if (live.length) yield; } }
const free = list => list.filter(a => !a.held && !a.hidden);
function release(...cast) { for (const a of cast) { a.held = false; a.arm = a.baseArm; a.armB = a.baseArmB; a.headA = 0; a.item = a.baseItem; a.itemA = a.baseItemA; } }
function* scene(cast, story) { cast.forEach(a => { a.held = true; }); yield* story; release(...cast); }
function emote(a, name, t = 1.8) { a.emote = { name, t, life: t }; }
function burst(x, y, color, n = 8, spread = 60) { for (let i = 0; i < n; i++) parts.push({ x, y, vx: rand(-spread, spread) * .5, vy: rand(-spread, -spread * .2), life: rand(.4, .9), max: .9, color: Array.isArray(color) ? pick(color) : color, s: rand(1.5, 3), g: 220 }); }
function puff(x, y, cols = ['#d9d9d9', '#bdbdbd', '#efefef']) { for (let i = 0; i < 10; i++) parts.push({ x: x + rand(-8, 8), y: y - rand(0, 24), vx: rand(-12, 12), vy: rand(-30, -8), life: rand(.5, 1.1), max: 1.1, color: pick(cols), s: rand(3, 5), g: -20 }); }
function shoot(from, tx, ty, opts = {}) { const v = opts.v ?? 210, sx = from.x + from.dir * 12, sy = from.y - 22, t = Math.max(.08, Math.abs(tx - sx) / v), g = opts.g ?? 240; shots.push({ x: sx, y: sy, vx: (tx - sx) / t, vy: (ty - sy) / t - .5 * g * t, g, left: t, kind: 'arrow', ...opts }); }
function hurt(mob, n = 1, dir = 1) {
  if (mob.hidden || mob.hp === undefined) return;
  mob.hp -= n; mob.vy = -110; mob.x += dir * 8; burst(mob.x, mob.y - 18, ['#ffffff', '#e0392d'], 5, 50);
  if (mob.hp <= 0) { puff(mob.x, mob.y); mob.hidden = true; }
}
function* swing(a, t, angle = -1.5, rate = 11) { const start = t; while ((t -= DT) > 0) { a.arm = angle + Math.sin((start - t) * rate) * .75; yield; } a.arm = a.baseArm; }
function* wander(a, x0, x1, pause = [1, 4]) { for (;;) { yield* walkTo(a, rand(x0, x1)); yield* wait(rand(...pause)); } }
function* graze(a) {
  a.grazing = true; const c = col(a.x + a.dir * a.kind.bw / 2), r = ground(c);
  yield* wait(1.2);
  if (solid[c][r] === B.GRASS && !edits[`${c},${r}`]) { burst(c * BLOCK + 8, yOf(r), ['#6fb03f', '#4f8a2c', '#7cbd48'], 9, 40); if (back[c][r + 1] === B.TUFT || back[c][r + 1] === B.FLOWER) setBlock(back, c, r + 1, 0); setBlock(solid, c, r, B.DIRT); after(rand(22, 40), () => { if (solid[c][r] === B.DIRT) setBlock(solid, c, r, B.GRASS); }); }
  yield* wait(rand(2, 4)); a.grazing = false; yield* wait(.5);
}
function* animal(a, x0, x1) { for (;;) { yield* walkTo(a, rand(x0, x1)); yield* wait(rand(.6, 2.5)); if (Math.random() < .75) yield* graze(a); if (Math.random() < .2) emote(a, 'note', 1.4); } }
function* roamer(a, x0, x1, hop = 0) { for (;;) { yield* walkTo(a, rand(x0, x1)); yield* wait(rand(.8, 3)); if (Math.random() < hop) a.vy = -rand(130, 210); } }
function* hopper(a, x0, x1) { for (;;) { const t = rand(x0, x1); let g = 6; while (!stepTo(a, t, a.speed) && (g -= DT) > 0) { if (!a.yo && !a.vy) a.vy = -105; yield; } yield* wait(rand(.8, 3)); } }
function* peck(a, x0, x1) { for (;;) { yield* walkTo(a, rand(x0, x1)); let t = rand(1.5, 4); while ((t -= DT) > 0) { a.headA = Math.sin(NOW * 9) > .3 ? .9 : .1; yield; } a.headA = 0; yield* wait(rand(.3, 1.2)); } }

/* Villagers head home at dusk and run if they are caught outside */
function* folkBrain(a, door, isFarmer) {
  for (;;) {
    if (danger()) { emote(a, 'alert', 1.2); yield* walkTo(a, X(door), 62); a.hidden = true; while (danger()) yield; a.hidden = false; continue; }
    if (isFarmer) { yield* walkTo(a, X(rand(64, 70))); yield* swing(a, 2.2, -.9, 7); burst(a.x + a.dir * 10, a.y, ['#6b4a30', '#d9b945'], 4, 30); yield* wait(rand(.5, 2)); }
    else { yield* walkTo(a, X(rand(44, 80))); yield* wait(rand(1, 4)); }
  }
}
function* chat(a, b, cx) {
  yield* all(walkTo(a, cx - 14), walkTo(b, cx + 14)); a.dir = 1; b.dir = -1;
  for (let i = 0; i < 4; i++) { const t = i % 2 ? b : a; emote(t, pick(['gem', 'note', 'ask']), 1.4); t.arm = -.5; yield* wait(1.5); t.arm = 0; }
  if (Math.random() < .5) { emote(a, 'heart'); emote(b, 'heart'); yield* wait(1.2); }
}
function* flowerGift(g, friend) { yield* walkTo(g, friend.x - 22, 18); g.dir = 1; friend.dir = -1; g.item = 'flower'; g.itemA = 1.3; g.arm = -1.3; yield* wait(1.2); emote(friend, 'heart', 2.4); friend.arm = -.8; yield* wait(2.6); }
function* raid(g, bandit) {
  bandit.hidden = false; bandit.x = X(88); bandit.hp = 3; emote(bandit, 'anger', 2);
  yield* all(walkTo(bandit, X(80), 34), walkTo(g, X(76), 30)); g.dir = 1; bandit.dir = -1;
  bandit.arm = -1.5; emote(g, 'anger', 2); yield* wait(.8);
  for (let i = 0; i < 3 && !bandit.hidden; i++) { g.arm = -2.4; yield* wait(.28); g.arm = .3; hurt(bandit, 1, 1); yield* wait(.5); }
  emote(g, 'gem', 1.6); after(14, () => { bandit.hidden = false; bandit.x = X(92); bandit.hp = 3; });
}
function* catEgg(cat, keg) {
  keg.hidden = false; keg.x = cat.x + 150; puff(keg.x, keg.y);
  yield* walkTo(keg, cat.x + 72, 24); cat.dir = 1; cat.vy = -140; emote(cat, 'heart', 1.4); emote(keg, 'alert', 1.4); yield* wait(.8);
  yield* walkTo(keg, cat.x + 240, 78); puff(keg.x, keg.y); keg.hidden = true;
}
function* villageDirector() {
  const { folk, guardian: g, raider, cat, catKeg } = G;
  for (;;) {
    yield* wait(rand(4, 9));
    if (danger()) continue;
    const pool = free(folk), roll = Math.random();
    if (roll < .4 && pool.length >= 2) { const [a, b] = pool; yield* scene([a, b], chat(a, b, X(60) + rand(-40, 40))); }
    else if (roll < .65 && pool.length && !g.held) { const f = pick(pool); yield* scene([g, f], flowerGift(g, f)); }
    else if (roll < .85 && !g.held) yield* scene([g, raider], raid(g, raider));
    else if (!cat.held) yield* scene([cat, catKeg], catEgg(cat, catKeg));
  }
}
function nearest(a, list, range) { let best = null, d = range; for (const b of list) { if (b.hidden || b === a) continue; const q = Math.abs(b.x - a.x); if (q < d) { d = q; best = b; } } return best; }
/* Night: hostile mobs spawn, burn or vanish at sunrise, and chase anyone still outside */
const hostiles = [], targets = [];
function* hostileBrain(a, x0, x1, o = {}) {
  a.hidden = true;
  for (;;) {
    while (!danger()) yield;
    a.x = rand(x0, x1); a.strong = stormActive() || (isNight() && fullMoon()); a.hp = a.maxHp * (a.strong ? 2 : 1); a.speed = (a.baseSpeed ??= a.speed) * (a.strong ? 1.3 : 1); a.hidden = false; puff(a.x, a.y, a.strong ? ['#a24bdc', '#e9d5ff', '#c084fc'] : undefined);
    // Rain hurts endermen, so in a storm they teleport every moment instead of every few seconds.
    const gap = () => stormActive() ? rand(.3, .8) : rand(3, 7);
    let goal = rand(x0, x1), attack = 0, blink = gap();
    while (danger() && !a.hidden) {
      attack -= DT; blink -= DT;
      if (o.blink && blink <= 0) { puff(a.x, a.y, ['#a24bdc', '#5b2594']); a.x = clamp(a.x + rand(-140, 140), x0, x1); puff(a.x, a.y, ['#a24bdc', '#5b2594']); blink = gap(); }
      const foe = nearest(a, targets, o.range ?? 130);
      if (foe) {
        const reach = o.ranged ? 110 : 16, d = Math.abs(foe.x - a.x);
        if (d > reach) stepTo(a, foe.x, a.speed);
        else { a.dir = foe.x > a.x ? 1 : -1; if (attack <= 0) { attack = o.ranged ? 2 : 1.4; if (o.ranged) shoot(a, foe.x, foe.y - 18); else { foe.vy = -90; emote(foe, 'alert', .9); } } }
      } else if (stepTo(a, goal, a.speed * .7)) goal = rand(x0, x1);
      yield;
    }
    if (!danger() && !a.hidden) { burst(a.x, a.y - 20, ['#ffb02e', '#e0392d', '#fff3b0'], 16, 50); puff(a.x, a.y); a.hidden = true; }
    yield* wait(rand(8, 18));
  }
}
/* Fighters patrol by day and hunt at night, with swords, bows or big stone fists */
function* hunterBrain(a, x0, x1, mode = 'melee') {
  let goal = rand(x0, x1), cool = 0, rest = 0;
  for (;;) {
    cool -= DT;
    const foe = danger() ? nearest(a, hostiles, 260) : null;
    if (foe && foe.x > x0 - 60 && foe.x < x1 + 60) {
      const reach = mode === 'bow' ? 130 : 20;
      if (Math.abs(foe.x - a.x) > reach) stepTo(a, foe.x, a.speed * 1.3);
      else {
        a.dir = foe.x > a.x ? 1 : -1;
        if (mode === 'bow') { a.arm = -1.55; a.itemA = 1.5; if (cool <= 0) { cool = 1.1; shoot(a, foe.x, foe.y - 20, { target: foe, dmg: 1 }); } }
        else if (cool <= 0) { cool = .75; a.arm = -2.5; after(.14, () => { a.arm = a.baseArm; hurt(foe, 1, a.dir); }); }
      }
    } else {
      if (mode === 'bow') { a.arm = 0; a.itemA = a.baseItemA; }
      if (rest > 0) rest -= DT; else if (stepTo(a, goal, a.speed)) { goal = rand(x0, x1); rest = rand(1, 4); }
    }
    yield;
  }
}
function* archer(a, hay) {
  for (;;) {
    yield* walkTo(a, hay - rand(70, 110)); a.dir = 1; a.arm = -1.55; a.itemA = 1.5;
    for (let i = 0; i < 3; i++) { yield* wait(1.1); shoot(a, hay, a.y - 22); yield* wait(.9); }
    a.arm = 0; a.itemA = a.baseItemA; yield* walkTo(a, X(rand(84, 88))); yield* wait(rand(2, 5));
  }
}
function* lookout(a) { for (;;) { yield* walkTo(a, X(rand(87, 93))); a.headA = -.2; yield* wait(rand(2, 4)); a.headA = 0; if (Math.random() < .4) emote(a, 'ask', 1.3); } }
function blueprint(c0, g) {
  const list = [], w = 8;
  for (let x = 0; x < w; x++) list.push([c0 + x, g + 1, x === 0 || x === w - 1 ? B.LOG : x === 4 ? B.DOOR : B.PLANK]);
  for (let x = 0; x < w; x++) list.push([c0 + x, g + 2, x === 0 || x === w - 1 ? B.LOG : x === 4 ? B.DOOR : x === 2 || x === 6 ? B.GLASS : B.PLANK]);
  for (let x = 0; x < w; x++) list.push([c0 + x, g + 3, x === 0 || x === w - 1 ? B.LOG : B.PLANK]);
  for (let l = 0; l < 3; l++) for (let x = -1 + l; x <= w - l; x++) list.push([c0 + x, g + 4 + l, B.ROOF]);
  return list;
}
function* builderBrain(a) {
  const plan = blueprint(BUILD, 6);
  for (;;) {
    for (const [c, r, t] of plan) {
      if (Math.abs(X(c) - a.x) > 28) yield* walkTo(a, X(c) + (a.x > X(c) ? 16 : -16), 34);
      a.dir = X(c) > a.x ? 1 : -1; if (r > 8) a.vy = -100;
      yield* swing(a, .42, -1.6 - (r - 7) * .16, 16);
      setBlock(back, c, r, t); burst(X(c), yOf(r) + 8, ['#a88b58', '#efe6d0'], 5, 40);
      yield* wait(.08);
    }
    yield* walkTo(a, X(BUILD - 5), 34); a.dir = 1; emote(a, 'heart', 3); a.arm = -2.6; yield* wait(1); a.arm = 0; yield* wait(16);
    for (const [c, r] of [...plan].reverse()) { if (Math.random() < .45) yield* wait(.05); setBlock(back, c, r, 0); burst(X(c), yOf(r) + 8, ['#a88b58', '#bd6650'], 3, 30); }
    yield* wait(4);
  }
}
const TUNNEL = [173, 196];
function* minerBrain(a) {
  const floorY = yOf(FLOOR);
  for (;;) {
    a.floor = floorY; a.x = X(166); yield* walkTo(a, X(TUNNEL[0] - 1) + 4, 30); emote(a, 'gem', 1.2);
    let found = 0;
    for (let c = TUNNEL[0]; c <= TUNNEL[1]; c++) {
      yield* walkTo(a, X(c - 1) + 6, 30); a.dir = 1;
      for (const r of [FLOOR + 2, FLOOR + 1]) {
        const t = solid[c][r]; if (!t) continue;
        const ore = t >= B.COAL && t <= B.RED, time = ore ? .95 : .55;
        a.mining = { c, r, p: 0 };
        let left = time; while ((left -= DT) > 0) { a.mining.p = 1 - left / time; a.arm = -1.5 + Math.sin(NOW * 15) * .7; yield; }
        a.mining = null; a.arm = 0; setBlock(solid, c, r, 0);
        burst(X(c), yOf(r) + 8, ore ? ['#fcee4b', '#5decf5', '#7f7f7f'] : ['#7f7f7f', '#6d6d6d', '#59402c'], 8, 50);
        if (ore) { found++; emote(a, 'shine', 1.1); yield* wait(.5); }
      }
      if ((c - TUNNEL[0]) % 6 === 5) { setBlock(back, c, FLOOR + 2, B.TORCH); burst(X(c), yOf(FLOOR + 2) + 8, '#ffb02e', 4, 20); }
    }
    emote(a, found ? 'heart' : 'note', 2.2); yield* wait(1.6);
    // On the way home, pause by one of the lamps the miner just placed.
    const lamp = TUNNEL[0] + pick([5, 11, 17]);
    yield* walkTo(a, X(lamp - 1), 40);
    a.dir = 1;
    yield* wait(rand(1, 2.5));
    burst(X(lamp), yOf(FLOOR + 2) + 5, '#ffd472', 3, 14);
    yield* walkTo(a, X(166), 40); a.dir = 1; yield* wait(7);
    for (let c = TUNNEL[0]; c <= TUNNEL[1]; c++) for (const r of [FLOOR + 1, FLOOR + 2]) { if (back[c][r] === B.TORCH) setBlock(back, c, r, B.CAVE); if (!edits[`${c},${r}`]) setBlock(solid, c, r, worldRand() < .12 ? pick([B.COAL, B.GOLD, B.GEM, B.RED]) : B.STONE); }
    puff(X(TUNNEL[0]), yOf(FLOOR));
  }
}
function* anglerBrain(a) {
  a.dir = 1; a.arm = -1.2; a.line = { x: 0, y: yOf(SEA) + 2, bob: 0 };
  for (;;) {
    a.dir = 1; a.arm = -1.2; a.line.x = a.x + rand(70, 120); a.line.active = true; burst(a.line.x, a.line.y, ['#bcdcff', '#ffffff'], 4, 30);
    yield* wait(rand(5, 11)); a.line.bob = 1; burst(a.line.x, a.line.y, ['#bcdcff', '#ffffff'], 6, 40); yield* wait(.5); a.line.bob = 0;
    a.arm = -2; a.line.active = false; shots.push({ x: a.line.x, y: a.line.y, vx: (a.x - a.line.x) / .55, vy: -130, g: 330, left: .55, kind: 'fish' });
    yield* wait(.55); a.arm = -1.2; emote(a, 'fish', 1.6); yield* wait(rand(1.5, 3));
  }
}
function* courierBrain(a) {
  const { builder, miner } = G;
  for (;;) {
    a.item = 'emerald'; a.arm = -1.3; yield* walkTo(a, builder.x - 24, 42); a.dir = 1; emote(a, 'note', 1.2); a.vy = -90; yield* wait(1.1); emote(builder, 'heart', 1.6); a.item = null; a.arm = -2.6; yield* wait(.5); a.arm = 0; yield* wait(1.4);
    yield* walkTo(a, X(170), 42); a.dir = 1; yield* wait(.5); emote(a, 'ask', 1.2); a.arm = -2.6; yield* wait(1); a.arm = 0; emote(miner, 'gem', 1.4); yield* wait(rand(3, 7));
  }
}
/* A player, their dog, and a farm that grows */
const FARM = [220, 233];
function* homesteader(a) {
  for (;;) {
    for (let c = FARM[0]; c <= FARM[1]; c += 2) {
      yield* walkTo(a, X(c) - 14, 30); a.dir = 1; yield* swing(a, .9, -1, 9);
      if (solid[c][6] === B.GRASS) setBlock(solid, c, 6, B.DIRT); setBlock(back, c, 7, B.CROP); burst(X(c), yOf(6), ['#6b4a30', '#7cbd48'], 6, 35);
    }
    emote(a, 'heart', 2); yield* wait(14);
    for (let c = FARM[1]; c >= FARM[0]; c -= 2) { yield* walkTo(a, X(c) + 14, 34); a.dir = -1; yield* swing(a, .5, -.8, 12); setBlock(back, c, 7, 0); burst(X(c), yOf(7), ['#d9b945', '#e6c95a'], 7, 40); }
    emote(a, 'gem', 1.6); yield* wait(5);
  }
}
function* follower(a, owner, gap = 26) {
  for (;;) {
    const near = Math.abs(owner.x - a.x) < gap + 8;
    if (!near) stepTo(a, owner.x - owner.dir * gap, a.speed); else { a.dir = owner.x > a.x ? 1 : -1; if (Math.random() < DT * .4) { a.vy = -120; emote(a, 'heart', 1.2); } }
    yield;
  }
}
/* The Nether portal: travellers come and go, and now and then a confused boar-person wanders out */
const GATE_X = X(412.5);
function* voyager(a, x0, x1) {
  for (;;) {
    yield* walkTo(a, GATE_X, 28); puff(a.x, a.y, ['#a24bdc', '#5b2594', '#e9d5ff']); a.hidden = true; yield* wait(rand(6, 18));
    a.hidden = false; a.x = GATE_X; puff(a.x, a.y, ['#a24bdc', '#5b2594', '#e9d5ff']); emote(a, pick(['gem', 'shine', 'alert']), 1.5);
    yield* walkTo(a, rand(x0, x1)); yield* wait(rand(3, 8));
  }
}
function* tuskerEgg(a) {
  a.hidden = true;
  for (;;) {
    yield* wait(rand(35, 70));
    a.hidden = false; a.x = GATE_X; puff(a.x, a.y, ['#a24bdc', '#5b2594', '#e9d5ff']); emote(a, 'ask', 2.2); yield* wait(1.4);
    for (let i = 0; i < 3; i++) { yield* walkTo(a, GATE_X + rand(-60, 60), 16); emote(a, pick(['ask', 'alert']), 1.2); yield* wait(1); }
    yield* walkTo(a, GATE_X, 40); puff(a.x, a.y, ['#a24bdc', '#5b2594', '#e9d5ff']); a.hidden = true;
  }
}
/* The seeker throws a glowing orb and follows it along the old road to a ruin */
const ROAD = [428, 468];
function* seeker(a) {
  for (;;) {
    a.x = X(ROAD[0]);
    while (a.x < X(ROAD[1] - 4)) {
      a.dir = 1; a.arm = -2.4; yield* wait(.4); a.arm = 0;
      const land = Math.min(a.x + rand(90, 150), X(ROAD[1] - 2));
      shoot(a, land, yOf(ground(col(land))) - 30, { kind: 'orb', g: -20, v: 80 }); emote(a, 'ask', 1);
      yield* wait(.6); yield* walkTo(a, land - 12, 36); burst(land, yOf(ground(col(land))) - 30, '#a7f3d0', 8, 30); yield* wait(rand(.6, 1.4));
    }
    emote(a, 'shine', 2.4); yield* wait(2.8); emote(a, 'heart', 2); yield* wait(rand(5, 9));
  }
}
const bolts = [], fires = [];
let nextBolt = 3;
function strike() {
  const x = mod(pan + rand(cw * .08, cw * .92) / R, WORLD), c = col(x), r = ground(c), y = yOf(r), top = -topY() / R;
  const path = (x0, y0, x1, y1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return { x: lerp(x0, x1, t) + (i && i < n ? rand(-16, 16) : 0), y: lerp(y0, y1, t) }; });
  const main = path(x + rand(-70, 70), top, x, y, 15), at = main[7], fork = path(at.x, at.y, at.x + rand(-90, 90), at.y + rand(50, 110), 5);
  bolts.push({ lines: [main, fork], life: .24 });
  flash = .9; after(.1, () => { flash = .6; });
  const t = solid[c][r];
  if (t === B.WATER || t === B.ICE) burst(x, y, ['#bcdcff', '#ffffff'], 12, 70);
  else {
    burst(x, y, ['#fff3b0', '#ffffff', '#a24bdc'], 14, 90); fires.push({ x, y, t: 2.6 });
    if ((t === B.GRASS || t === B.FGRASS || t === B.SNOW) && !edits[`${c},${r}`]) { setBlock(solid, c, r, B.DIRT); after(30, () => { if (solid[c][r] === B.DIRT) setBlock(solid, c, r, t); }); }
  }
  for (const a of actors) { if (a.hidden || Math.abs(a.x - x) > 70) continue; if (a.hp !== undefined) hurt(a, 2, Math.sign(a.x - x) || 1); else { a.vy = -140; emote(a, 'alert', 1.2); } }
}
function boom(x) {
  const c = col(x), r = ground(c), removed = [];
  for (let dx = -2; dx <= 2; dx++) for (let dy = 0; dy < 3 - Math.abs(dx); dy++) { const cc = c + dx, rr = ground(cc); const t = solid[mod(cc, COLS)][rr]; if (t && rr > 1) { removed.push([mod(cc, COLS), rr, t]); setBlock(solid, cc, rr, 0); } }
  for (let i = 0; i < 26; i++) parts.push({ x: x + rand(-30, 30), y: yOf(r) - rand(0, 34), vx: rand(-80, 80), vy: rand(-180, -40), life: rand(.4, 1.1), max: 1.1, color: pick(['#ffb02e', '#e0392d', '#fff3b0', '#3a3a3a', '#7f7f7f']), s: rand(3, 6), g: 260 });
  flash = 1;
  after(20, () => removed.reverse().forEach(([cc, rr, t]) => { if (!solid[cc][rr]) setBlock(solid, cc, rr, t); }));
}
function* chaseEgg(runner, keg) {
  for (;;) {
    runner.x = X(434); yield* wander2(runner);
    keg.hidden = false; keg.x = runner.x - 90; puff(keg.x, keg.y); emote(runner, 'alert', 1.4);
    let t = 3.6; while ((t -= DT) > 0) { stepTo(runner, runner.x + 200, 66); stepTo(keg, runner.x - 28, 58); if (Math.random() < DT * 5) { runner.vy = runner.yo ? runner.vy : -120; } yield; }
    runner.moving = false; emote(runner, 'alert', .9); yield* wait(.25);
    let fuse = 1.1; while ((fuse -= DT) > 0) { keg.hiss = 1; keg.moving = false; stepTo(runner, runner.x + 30, 70); yield; }
    keg.hiss = 0; boom(keg.x); keg.hidden = true; runner.vy = -180; emote(runner, 'heart', 2); yield* wait(rand(18, 34));
  }
}
function* wander2(a) { yield* wait(rand(3, 8)); }
function* speedrunner(a) {
  for (;;) {
    let t = rand(30, 55);
    while ((t -= DT) > 0) { const pace = surfaceAt(a.x).water ? .55 : 1; a.x = mod(a.x + 118 * pace * DT, WORLD); a.dir = 1; a.moving = true; a.walk += DT * 28 * pace; if (Math.random() < DT * 1.4 && !a.yo) a.vy = -190; yield; }
    a.moving = false; emote(a, 'alert', 1.2); yield* wait(.7);
  }
}
function buildCast() {
  const make = (kind, cols, x0, x1, brain, extra = {}) => cols.map(c => { const a = actor(kind, X(c), extra); a.brain = brain(a, X(x0), X(x1)); return a; });
  make('cow', [12, 22, 31], 6, 36, animal, { speed: 14 }); make('sheep', [17, 28], 8, 38, animal, { speed: 13 }); make('hen', [120, 123, 125], 119, 127, peck, { speed: 16 });
  make('wolf', [244, 250, 258], 240, 286, roamer, { speed: 30 }); make('fox', [264, 276], 240, 286, roamer, { speed: 28 }); make('rabbit', [248, 268, 280], 240, 286, hopper, { speed: 34 });
  for (const c of [300, 316, 332]) { const g = actor('goat', X(c), { speed: 22 }); g.brain = roamer(g, X(292), X(340), .7); }
  make('bear', [352, 384], 346, 396, roamer, { speed: 15 }); make('snowfox', [364, 390], 346, 398, roamer, { speed: 30 }); make('snowrabbit', [356, 376], 346, 398, hopper, { speed: 34 });
  G.folk = [['smith', 42], ['baker', 50], ['weaver', 72], ['farmer', 66]].map(([k, c], i) => { const a = actor(k, X(c + 2), { speed: 24 }); a.brain = folkBrain(a, doors[i % 3], k === 'farmer'); return a; });
  targets.push(...G.folk);
  G.guardian = actor('guardian', X(62), { speed: 18 }); G.guardian.brain = hunterBrain(G.guardian, X(40), X(82));
  G.raider = actor('bandit', X(86), { speed: 30, item: 'axe', itemA: 1.2, hp: 3 });
  const b1 = actor('bandit', X(85), { speed: 24, item: 'bow', itemA: 1.3 }); b1.brain = archer(b1, X(96));
  const b2 = actor('bandit', X(90), { speed: 16, floor: yOf(TOWER_H + 11), item: 'spear', itemA: .9 }); b2.brain = lookout(b2);
  const villageCat = fullMoon() ? 'black' : 'red';
  G.cat = actor(petKind({ type: 'cat', variant: villageCat }), X(38), { speed: 20 }); G.cat.brain = roamer(G.cat, X(35), X(41));
  G.catKeg = actor('keg', X(44), { speed: 20, hidden: true });
  G.builder = actor('builder', X(BUILD - 4), { speed: 34, item: 'hammer', itemA: 1.2 }); G.builder.brain = builderBrain(G.builder);
  G.miner = actor('miner', X(166), { speed: 30, item: 'pick', itemA: 1.1 }); G.miner.brain = minerBrain(G.miner);
  const angler = actor('fisherman', X(98), { item: 'rod', itemA: 2.1, arm: -1.2 }); angler.brain = anglerBrain(angler);
  const courier = actor('trader', X(150), { speed: 42 }); courier.brain = courierBrain(courier);
  const home = actor('homesteader', X(218), { speed: 30, item: 'hoe', itemA: 1 }); home.brain = homesteader(home);
  const dog = actor('wolf', X(216), { collar: '#aa302b', speed: 40 }); dog.brain = follower(dog, home);
  const knight = actor('knight', X(46), { speed: 30, item: 'sword', itemA: 1.1, shield: true }); knight.brain = hunterBrain(knight, X(36), X(82));
  const ranger = actor('ranger', X(14), { speed: 30, item: 'bow', itemA: 1.3 }); ranger.brain = hunterBrain(ranger, X(4), X(38), 'bow');
  const scout = actor('scout', X(262), { speed: 34, item: 'sword', itemA: 1.1 }); scout.brain = hunterBrain(scout, X(240), X(290));
  const warden = actor('knight', X(380), { speed: 28, item: 'sword', itemA: 1.1, shield: true }); warden.brain = hunterBrain(warden, X(346), X(398));
  for (const [kind, x0, x1] of [['paladin', 404, 425], ['voyager', 396, 426]]) { const v = actor(kind, X(x0 + 2), { speed: 28, item: 'sword', itemA: 1.1, shield: kind === 'paladin' }); v.brain = voyager(v, X(x0), X(x1)); }
  const tusker = actor('tusker', GATE_X, { speed: 18, hidden: true, item: 'club', itemA: 1.1 }); tusker.brain = tuskerEgg(tusker);
  const seek = actor('seeker', X(ROAD[0]), { speed: 36 }); seek.brain = seeker(seek);
  const runner = actor('runner', X(434), { speed: 40 }); G.runner = runner;
  const keg = actor('keg', X(430), { speed: 20, hidden: true });
  directors.push(villageDirector(), chaseEgg(runner, keg));
  const dash = actor('speed', X(100), { speed: 118 }); dash.brain = speedrunner(dash);
  targets.push(G.builder, G.miner, angler, courier, home, knight, ranger, scout, warden, runner, seek);
  const spawn = (kind, count, x0, x1, opts, extra = {}) => { for (let i = 0; i < count; i++) { const a = actor(kind, X(x0), { hp: extra.maxHp ?? 3, maxHp: extra.maxHp ?? 3, hidden: true, ...extra }); a.brain = hostileBrain(a, X(x0), X(x1), opts); hostiles.push(a); } };
  spawn('zombie', 4, 4, 38, {}, { speed: 15, arm: -1.4, armB: -1.4 }); spawn('zombie', 3, 42, 82, {}, { speed: 15, arm: -1.4, armB: -1.4 }); spawn('zombie', 2, 428, 468, {}, { speed: 15, arm: -1.4, armB: -1.4 });
  spawn('skeleton', 2, 6, 38, { ranged: true, range: 170 }, { speed: 18, item: 'bow', itemA: 1.5, arm: -1.55 }); spawn('skeleton', 2, 242, 286, { ranged: true, range: 170 }, { speed: 18, item: 'bow', itemA: 1.5, arm: -1.55 });
  spawn('frost', 3, 346, 398, { ranged: true, range: 170 }, { speed: 18, item: 'bow', itemA: 1.5, arm: -1.55 });
  spawn('spider', 3, 240, 288, { range: 150 }, { speed: 34, maxHp: 2 }); spawn('spider', 1, 6, 38, { range: 150 }, { speed: 34, maxHp: 2 });
  spawn('shade', 1, 120, 150, { blink: true, range: 60 }, { speed: 20, maxHp: 4 }); spawn('shade', 1, 296, 340, { blink: true, range: 60 }, { speed: 20, maxHp: 4 });
}
// Builds a character from a real 64x64 skin. The world draws people side-on, so this reads each body part's side strip, plus its overlay layer.
function skinKind(img) {
  const sheet = cv(64, 64), s = sheet.getContext('2d', { willReadFrequently: true }); s.drawImage(img, 0, 0);
  const blit = (p, sx, sy, w, h, dx, dy) => { const d = s.getImageData(sx, sy, w, h).data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3]) p(dx + x, dy + y, 1, 1, `rgba(${d[i]},${d[i + 1]},${d[i + 2]},${d[i + 3] / 255})`); } };
  const limbPart = (bx, by) => part(4, 12, p => { blit(p, bx, by, 4, 12, 0, 0); blit(p, bx, by + 16, 4, 12, 0, 0); });
  return { draw: drawBiped, height: 32, scale: 1, head: part(11, 12, p => { blit(p, 0, 8, 8, 8, 1, 3); blit(p, 32, 8, 8, 8, 1, 3); }), torso: limbPart(16, 20), arm: limbPart(40, 20), leg: limbPart(0, 20) };
}
/* ---- Real people: every player who has joined the server, and the pets they tamed ----
   Online players patrol with a sword and hostile mobs chase them. Offline players are drawn grey and stroll slowly;
   mobs ignore them. Pets are never grey. Everything here is still drawn in code, except a player's own skin. */
const PEOPLE = new Map();
let onlineNow = null, petsSig = '', petList = [];
const SPOTS = [[60, 92], [4, 38], [130, 165], [218, 236], [246, 286], [350, 396], [430, 466], [296, 338], [40, 58]];
const nameKey = s => String(s).toLowerCase();
const hashOf = s => { let h = 7; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
// A side-on character for a player without a custom skin, its colours picked from the name so it stays the same on every visit.
function namedKind(name) {
  const r = seeded(hashOf(name)), one = list => list[Math.floor(r() * list.length)];
  return biped({ skin: one(['#e0a98a', '#c98d68', '#f0c3a4', '#a87452', '#d8a07f', '#8a5a3c']), hair: one(['#2b1f14', '#7a4a22', '#c9a227', '#191919', '#b5502f', '#d7d7d7']),
    shirt: one(['#2f8fd1', '#3f9a6b', '#c44d8a', '#b84a3a', '#7d4bb5', '#e6a12e', '#2f6f6a']), pants: one(['#27457a', '#3a3a44', '#6b5430', '#2a3a44', '#333a55']) });
}
// A desaturated copy of each painted part, for offline players. Done once per player, so drawing stays cheap.
function greyCanvas(src) {
  const c = cv(src.width, src.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = Math.round((d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) * .8 + 34); d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(img, 0, 0); return c;
}
const greyPart = p => { const c = greyCanvas(p.c); return { c, d: darken(c, .28), w: p.w, h: p.h }; };
const greyKind = k => ({ ...k, plate: undefined, head: greyPart(k.head), torso: greyPart(k.torso), arm: greyPart(k.arm), leg: greyPart(k.leg) });
// A tiny front-on figure for the Nether when there is no custom skin.
const tinyNamed = k => nsprite(6, 12, p => { const at = (part, x, y) => part.c.getContext('2d').getImageData(x * PX + 1, y * PX + 1, 1, 1).data, col = d => `rgb(${d[0]},${d[1]},${d[2]})`;
  p(1, 0, 4, 4, col(at(k.head, 5, 8))); p(1, 0, 4, 1, col(at(k.head, 2, 3))); p(1, 4, 4, 5, col(at(k.torso, 1, 2))); p(0, 4, 1, 5, col(at(k.arm, 1, 2))); p(5, 4, 1, 5, col(at(k.arm, 1, 2))); p(1, 9, 4, 3, col(at(k.leg, 1, 2))); });

function applyOnline(who) {
  const a = who.a; if (!a) return;
  const [x0, x1] = who.spot;
  a.kind = who.online ? who.kind : who.grey; a.ghost = !who.online;
  const at = targets.indexOf(a);
  if (who.online) { if (at < 0) targets.push(a); a.item = a.baseItem = 'sword'; a.itemA = a.baseItemA = 1.1; a.speed = 30; a.brain = hunterBrain(a, X(x0), X(x1)); }
  else { if (at >= 0) targets.splice(at, 1); a.item = a.baseItem = null; a.speed = 14; a.brain = wander(a, X(x0), X(x1), [3, 9]); }
  if (who.nether) who.nether.ghost = !who.online;
}
function placePerson(who, kind, tiny) {
  who.kind = kind; who.grey = greyKind(kind);
  KINDS[who.key] = kind;
  const [x0, x1] = who.spot;
  who.a = actor(who.key, X(who.first ? 78 : rand(x0, x1)), { name: who.name, speed: 30, player: true });
  who.nether = { name: who.name, spr: tiny, grey: greyCanvas(tiny), ghost: true, slot: who.slot };
  applyOnline(who);
  for (const pet of petList) if (pet.ownerKey === nameKey(who.name)) pet.a.ownerActor = who.a;
  if (N.w) { layoutMobs(); netherFrame(0); }
}
// list: [{ name, skin (image URL or null) }], first entry is the owner. Unknown names are added; nobody is removed during a visit.
export function setPeople(list = []) {
  for (const p of Array.isArray(list) ? list : []) {
    const name = typeof p?.name === 'string' && /^[A-Za-z0-9_]{1,16}$/.test(p.name) ? p.name : null;
    if (!name || PEOPLE.has(nameKey(name)) || PEOPLE.size >= 40) continue;
    const slot = PEOPLE.size, who = { name, key: `player:${nameKey(name)}`, slot, first: slot === 0, spot: SPOTS[slot % SPOTS.length], online: onlineNow?.has(nameKey(name)) ?? false, a: null, nether: null };
    PEOPLE.set(nameKey(name), who);
    const plain = () => { const k = namedKind(name); placePerson(who, k, tinyNamed(k)); };
    if (typeof p.skin !== 'string' || !p.skin) { plain(); continue; }
    const img = new Image();
    img.onload = () => { try { placePerson(who, skinKind(img), tinySkin(img)); } catch { plain(); } };
    img.onerror = plain;
    img.src = p.skin;
  }
}
// names: the players online right now, or null for an unconfirmed roster. Only confirmed players hunt.
export function setOnline(names) {
  const now = new Set((Array.isArray(names) ? names : []).map(nameKey));
  onlineNow = now;
  for (const [key, who] of PEOPLE) { const online = now.has(key); if (online !== who.online) { who.online = online; applyOnline(who); } }
}
// Kept for older callers: one named player with a skin.
export function addSkinnedPlayer(name, url) { setPeople([{ name, skin: url }]); }

/* Pets, coloured by their in-game variant. The colours are hand-picked approximations, not sampled from game textures. */
const DYE = ['#f9fffe', '#f9801d', '#c74ebd', '#3ab3da', '#fed83d', '#80c71f', '#f38baa', '#474f52', '#9d9d97', '#169c9c', '#8932b8', '#3c44aa', '#835432', '#5e7c16', '#b02e26', '#1d1d21'];
const CAT_FUR = { tabby: ['#b98a52', '#7a5a34', '#efe6d0'], black: ['#23232b', '#16161c', '#f4f4f4'], red: ['#e6a12e', '#b56f18', '#f4e6c8'], siamese: ['#efe0c8', '#5a3f30', '#f4efe6', '#3f2c20'],
  british_shorthair: ['#9aa0a8', '#80868e', '#c4c8cc'], calico: ['#f4efe6', '#d87a2c', '#ffffff', '#3a2a1a'], persian: ['#e8c89a', '#d4ae7a', '#f4e6c8'], ragdoll: ['#f2ece0', '#8a7a6a', '#ffffff', '#6b5a4a'],
  white: ['#f4f4f4', '#dcdcdc', '#ffffff'], jellie: ['#8a8f94', '#f4f4f4', '#d9dde0'], all_black: ['#16161c', '#0e0e12', '#23232b'] };
const WOLF_FUR = { pale: ['#e6e2dc', '#c9c4bc', '#f4f1ec'], woods: ['#7a5a3a', '#5a3f28', '#d9cbb4'], ashen: ['#9a9ea4', '#7e8288', '#d4d7da'], black: ['#2a2a30', '#1c1c22', '#5a5a60'],
  chestnut: ['#a8724a', '#7a5032', '#e6d2b8'], rusty: ['#c46a3a', '#8f4a26', '#e8c8a8'], spotted: ['#e6dccc', '#8a6a44', '#f4efe6'], striped: ['#c9a878', '#7a5a34', '#efe0c8'], snowy: ['#f4f6f8', '#dfe6ec', '#ffffff'] };
const PARROT = [['#d83a2e', '#2f8fd1'], ['#3a5fd8', '#e6c95a'], ['#5fbf3a', '#2f6f2a'], ['#3fc4d8', '#e6c95a'], ['#a8a8a8', '#e6a12e']];
const HOOVES = { horse: ['#8a5a34', '#5a3a20', '#3a2414'], donkey: ['#8a8278', '#6b645a', '#4a443c'], mule: ['#5a3a24', '#3f2818', '#2a1a10'], llama: ['#e6dcc4', '#c9bc9c', '#a89c7c'], trader_llama: ['#e6dcc4', '#3a5fd8', '#a89c7c'], camel: ['#d9b47a', '#c09a5e', '#8a6a3a'] };
function petKind(pet) {
  const key = `pet:${pet.type}:${pet.variant ?? ''}`; if (KINDS[key]) return key;
  const v = String(pet.variant ?? '');
  if (pet.type === 'cat') { const [fur, spots, chest, ear] = CAT_FUR[v] || CAT_FUR.red; KINDS[key] = catKind(fur, spots, chest, ear || spots, CAT_MARKS[v]); }
  else if (pet.type === 'wolf') { const [fur, spots, chest] = WOLF_FUR[v] || WOLF_FUR.pale; KINDS[key] = wolfKind(fur, spots, chest); }
  else if (pet.type === 'parrot') { const [body, wing] = PARROT[Number(v) % 5] || PARROT[0]; KINDS[key] = { draw: drawQuad, height: 12, bw: 6, bh: 7, lh: 3, lw: 1, gait: 16,
    body: part(6, 7, p => { p(0, 0, 6, 7, body); p(0, 2, 4, 4, wing); }), leg: part(1, 3, p => { p(0, 0, 1, 3, '#5a5a5a'); }), head: part(6, 6, p => { p(0, 1, 4, 4, body); p(4, 2, 2, 3, '#3a3a3a'); p(2, 2, 1, 1, '#191919'); }) }; }
  else { const [fur, spots, chest] = HOOVES[pet.type] || HOOVES.horse; const big = pet.type === 'camel'; KINDS[key] = quad({ bw: big ? 26 : 22, bh: big ? 13 : 11, lh: big ? 15 : 12, lw: 3, gait: 7, fur, spots, chest, ear: spots, tail: pet.type !== 'llama' && pet.type !== 'trader_llama', head: big ? 10 : 9 }); }
  return key;
}
const BRAINS = { cat: catBrain, wolf: dogBrain, parrot: hopper };
/* A cat stretches, naps with a Z, sits, wanders, and now and then a creeper sneaks up and is scared away. */
function* catBrain(a, x0, x1) {
  const rest = () => { a.pose = a.sitting ? 'sit' : null; };
  for (;;) {
    rest(); const r = Math.random();
    if (!a.sitting && r < .3) yield* walkTo(a, rand(x0, x1), a.speed * .7);
    else if (r < .5) { a.pose = 'stretch'; a.headA = .25; yield* wait(rand(1.4, 2.2)); a.headA = 0; }
    else if (r < .75) { a.pose = 'sleep'; let t = rand(7, 14); while ((t -= DT) > 0) { if (!a.emote) emote(a, 'sleep', 1.6); yield; } }
    else if (r < .85 && a.keg) yield* scareCreeper(a, a.keg);
    else { a.pose = 'sit'; yield* wait(rand(2, 5)); if (Math.random() < .4) emote(a, 'heart', 1.2); }
    rest(); yield* wait(rand(.6, 2));
  }
}
function* scareCreeper(cat, keg) {
  const side = Math.random() < .5 ? -1 : 1; keg.x = cat.x + side * 120; keg.hidden = false; puff(keg.x, keg.y);
  yield* walkTo(keg, cat.x + side * 34, 20);
  cat.pose = null; cat.dir = side; cat.vy = -130; cat.headA = -.2; emote(cat, 'anger', 1.4); emote(keg, 'alert', 1.4); yield* wait(.8); cat.headA = 0;
  yield* walkTo(keg, cat.x + side * 220, 74); puff(keg.x, keg.y); keg.hidden = true;
}
const bark = a => { a.pose = null; a.vy = -70; a.headA = -.35; emote(a, 'bark', .9); after(.35, () => { a.headA = 0; }); };
/* A dog runs about and barks; when its owner is online it follows them. A sitting dog stays put, barks and stretches. */
function* dogBrain(a, x0, x1) {
  for (;;) {
    const owner = a.ownerActor && !a.ownerActor.ghost && !a.ownerActor.hidden ? a.ownerActor : null;
    if (a.sitting) { a.pose = 'sit'; yield* wait(rand(2, 5)); const r = Math.random(); if (r < .45) { bark(a); yield* wait(.6); } else if (r < .65) { a.pose = 'stretch'; yield* wait(1.5); } else if (r < .8) { a.pose = 'sleep'; let t = rand(5, 9); while ((t -= DT) > 0) { if (!a.emote) emote(a, 'sleep', 1.6); yield; } } continue; }
    if (owner) { let t = rand(8, 16); while ((t -= DT) > 0) { a.pose = null; const gap = 24; if (Math.abs(owner.x - a.x) > gap + 8) stepTo(a, owner.x - owner.dir * gap, a.speed * 1.2); else { a.dir = owner.x > a.x ? 1 : -1; if (Math.random() < DT * .25) bark(a); } yield; } continue; }
    a.pose = null; yield* walkTo(a, rand(x0, x1), a.speed * 1.5);
    if (Math.random() < .6) { bark(a); yield* wait(.5); if (Math.random() < .5) bark(a); }
    if (Math.random() < .3) { a.pose = 'sit'; yield* wait(rand(2, 4)); } else yield* wait(rand(.5, 1.5));
  }
}
// pets: [{ type, place, owner, ownerName, variant, name, sitting, baby, collar }]. Shown in both views beside their owner, never grey.
// A refresh with the same pets changes nothing; a different list replaces the old pets, so nobody is shown twice.
export function setPets(list = []) {
  const pets = (Array.isArray(list) ? list : []).filter(p => p && typeof p.type === 'string').slice(0, 40);
  const sig = JSON.stringify(pets.map(p => [p.type, p.owner, p.variant, p.name, !!p.sitting, !!p.baby, p.collar]));
  if (sig === petsSig) return; petsSig = sig;
  for (const old of petList) for (const a of [old.a, old.a.keg]) { const i = a ? actors.indexOf(a) : -1; if (i >= 0) actors.splice(i, 1); }
  petList = [];
  for (const p of pets) {
    const ownerKey = typeof p.ownerName === 'string' ? nameKey(p.ownerName) : null, owner = ownerKey && PEOPLE.get(ownerKey);
    const [x0, x1] = owner ? owner.spot : [34, 44], kind = petKind(p), wolf = p.type === 'wolf';
    const a = actor(kind, X(rand(x0, x1)), { speed: p.type === 'cat' ? 20 : wolf ? 34 : 18, sitting: !!p.sitting, baby: !!p.baby, collar: Number.isInteger(p.collar) ? DYE[p.collar] ?? null : null, name: typeof p.name === 'string' && p.name ? p.name.slice(0, 24) : null, pet: true });
    a.ownerActor = owner?.a ?? null;
    if (p.type === 'cat') a.keg = actor('keg', a.x, { speed: 20, hidden: true });
    a.brain = (BRAINS[p.type] || roamer)(a, X(x0), X(x1));
    petList.push({ a, ownerKey, type: p.type });
  }
  if (N.w) { layoutMobs(); netherFrame(0); }
}

/* ---- Below bedrock: the whole Nether seen from far away. Decoration only: no controls, its own canvas, drawn only while on screen. ---- */
let NS = 2;
const N = { canvas: null, g: null, io: null, visible: false, w: 0, h: 0, d: 1, top: 80, key: '', back: null, still: null, ground: [], sea: 0, deck: null, gate: null, mobs: [], sparks: [], embers: [], falls: [], lights: [], labels: [], t: 0 };
const NBIOMES = [
  { name: 'NETHER WASTES', back: ['#2c0c10', '#34100f'], rock: ['#4a1418', '#5c1b1c', '#3a0f14'], top: '#7a3a2a' },
  { name: 'CRIMSON FOREST', back: ['#36080f', '#3f0a14'], rock: ['#5a1222', '#6b1a2c', '#45101c'], top: '#b3203a' },
  { name: 'SOUL SAND VALLEY', back: ['#1d1a24', '#231f2b'], rock: ['#4a4136', '#5a5040', '#3a3229'], top: '#8a7f66' },
  { name: 'BASALT DELTAS', back: ['#17171c', '#1e1e24'], rock: ['#38383f', '#2b2b31', '#45454d'], top: '#5a5a63' },
  { name: 'WARPED FOREST', back: ['#0c2226', '#0f2a2e'], rock: ['#1c3a3c', '#234749', '#152e30'], top: '#2dd4bf' },
];
const nsprite = (w, h, paint) => { const c = cv(w, h), g = c.getContext('2d'); paint((x, y, W, H, col) => { g.fillStyle = col; g.fillRect(x, y, W, H); }); return c; };
const nlegs = (p, x, y, h, col, f) => { if (f) { p(x, y, 1, h, col); p(x + 2, y, 1, h, col); } else p(x + 1, y, 2, h, col); };
// Tiny far-away creatures, placed by hand here. Nothing is copied or traced from any game file.
const NSPR = {
  piglin: f => nsprite(8, 11, p => { p(1, 0, 5, 4, '#d9a08e'); p(0, 0, 1, 2, '#c98f7d'); p(5, 1, 2, 2, '#e8b7a4'); p(5, 1, 1, 1, '#2a1a10'); p(2, 4, 4, 4, '#6b4a2a'); p(2, 6, 4, 1, '#c9a227'); nlegs(p, 2, 8, 3, '#3f2c18', f); p(6, 3, 1, 5, '#f2d44b'); }),
  zombiePiglin: f => nsprite(8, 11, p => { p(1, 0, 5, 4, '#d99a8e'); p(1, 0, 2, 4, '#6f9a63'); p(5, 1, 2, 2, '#e0ab9b'); p(5, 1, 1, 1, '#1a1a1a'); p(2, 4, 4, 4, '#7f8f6a'); p(3, 5, 2, 1, '#e8e4d4'); nlegs(p, 2, 8, 3, '#5a6b4a', f); p(6, 2, 1, 6, '#f2d44b'); }),
  wither: f => nsprite(8, 13, p => { p(2, 0, 4, 4, '#1c1c20'); p(5, 1, 1, 1, '#6b6b70'); p(3, 4, 2, 5, '#26262b'); p(2, 4, 1, 5, '#1c1c20'); p(5, 4, 1, 5, '#1c1c20'); nlegs(p, 2, 9, 4, '#1c1c20', f); p(6, 2, 1, 7, '#8a8d92'); }),
  enderman: f => nsprite(5, 16, p => { p(1, 0, 3, 3, '#0e0b14'); p(3, 1, 1, 1, '#d946ef'); p(1, 3, 3, 5, '#16121e'); p(0, 3, 1, 9, '#0e0b14'); p(4, 3, 1, 9, '#0e0b14'); p(1, 8, 1, f ? 8 : 7, '#0e0b14'); p(3, 8, 1, f ? 7 : 8, '#0e0b14'); }),
  blaze: () => nsprite(6, 9, p => { p(1, 0, 4, 4, '#f2c744'); p(1, 1, 1, 1, '#1a1a1a'); p(4, 1, 1, 1, '#1a1a1a'); p(1, 3, 4, 1, '#c98a1e'); p(2, 4, 2, 5, '#e08a1e'); }),
  strider: f => nsprite(8, 13, p => { p(0, 0, 8, 6, '#9c3a3a'); p(0, 2, 8, 1, '#7a2c2c'); p(1, 1, 2, 1, '#ffd35a'); p(5, 1, 2, 1, '#ffd35a'); p(2, 6, 1, f ? 7 : 6, '#5a2a2a'); p(5, 6, 1, f ? 6 : 7, '#5a2a2a'); }),
  ghast: f => nsprite(14, 17, p => { p(0, 0, 14, 12, '#e8e6e6'); p(0, 10, 14, 2, '#c9c6c6'); p(3, 4, 2, 2, '#55555e'); p(9, 4, 2, 2, '#55555e'); p(6, 7, 2, 2, '#55555e'); for (const x of [1, 4, 7, 10, 12]) p(x, 12, 1, 3 + ((x + f) % 2) * 2, '#d4d1d1'); }),
  magma: () => nsprite(6, 5, p => { p(0, 0, 6, 5, '#5a1f14'); p(1, 2, 4, 1, '#ffb02e'); p(1, 1, 1, 1, '#ff5a1f'); p(4, 1, 1, 1, '#ff5a1f'); }),
  hoglin: f => nsprite(11, 8, p => { p(0, 1, 8, 4, '#9c6b55'); p(1, 0, 6, 1, '#6b4a3a'); p(7, 2, 3, 3, '#b07f68'); p(9, 4, 2, 1, '#efe6d0'); p(8, 2, 1, 1, '#1a1a1a'); for (const x of f ? [1, 6] : [2, 5]) p(x, 5, 1, 3, '#5a3f30'); }),
};
const NFRAMES = Object.fromEntries(Object.entries(NSPR).map(([k, make]) => [k, [make(0), make(1)]]));
const groundAt = x => N.ground[clamp(Math.floor(x / 4), 0, N.ground.length - 1)];
// A pet a few pixels big, coloured from its overworld body.
const tinyPet = (k, type) => { const px = (pt, x, y) => { const d = pt.c.getContext('2d').getImageData(x * PX + 1, y * PX + 1, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; }, fur = px(k.body, 0, 0), dark = px(k.leg, 0, 0);
  if (type === 'cat') return nsprite(10, 7, p => {
    const coat = px(k.body, 4, 1), bib = px(k.body, 3, 3);
    p(0, 1, 1, 3, coat); p(1, 3, 2, 1, coat); p(2, 3, 6, 3, coat);
    p(2, 6, 1, 1, bib); p(6, 6, 1, 1, bib);
    p(6, 0, 1, 2, coat); p(9, 0, 1, 2, coat); p(6, 1, 4, 3, coat);
    p(7, 2, 1, 1, '#91da57'); p(9, 2, 1, 1, '#91da57'); p(8, 3, 2, 1, bib);
  });
  if (type === 'parrot') return nsprite(3, 4, p => { p(0, 0, 3, 3, fur); p(0, 3, 1, 1, dark); p(2, 3, 1, 1, dark); });
  const big = type !== 'cat' && type !== 'wolf', w = big ? 8 : type === 'wolf' ? 6 : 5, h = big ? 7 : 4;
  return nsprite(w, h, p => { p(0, big ? 2 : 1, w - 2, big ? 3 : 2, fur); p(w - 3, 0, 3, big ? 3 : 2, fur); p(w - 1, 1, 1, 1, '#191919'); p(0, h - 1, 1, 1, dark); p(w - 3, h - 1, 1, 1, dark); if (big) { p(0, 5, 1, 2, dark); p(w - 3, 5, 1, 2, dark); } }); };
// A small front-on figure sampled from a real 64x64 skin, base layer plus overlay.
function tinySkin(img) {
  const sheet = cv(64, 64), s = sheet.getContext('2d', { willReadFrequently: true }); s.drawImage(img, 0, 0);
  const avg = (x, y, w, h) => { const d = s.getImageData(x, y, w, h).data; let r = 0, g = 0, b = 0, a = 0; for (let i = 0; i < d.length; i += 4) { const k = d[i + 3]; r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; a += k; } return a < 255 * (w * h) * .4 ? null : `rgb(${Math.round(r / a)},${Math.round(g / a)},${Math.round(b / a)})`; };
  const cell = (x, y, ox, oy, w, h) => avg(ox, oy, w, h) || avg(x, y, w, h);
  return nsprite(6, 12, p => {
    const put = (x, y, c) => { if (c) p(x, y, 1, 1, c); };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) put(1 + i, j, cell(8 + i * 2, 8 + j * 2, 40 + i * 2, 8 + j * 2, 2, 2));
    for (let j = 0; j < 5; j++) { const y = 20 + Math.floor(j * 12 / 5); for (let i = 0; i < 4; i++) put(1 + i, 4 + j, cell(20 + i * 2, y, 20 + i * 2, y + 16, 2, 2)); const arm = cell(44, y, 44, y + 16, 4, 2); put(0, 4 + j, arm); put(5, 4 + j, arm); }
    for (let j = 0; j < 3; j++) { const leg = cell(4, 20 + j * 4, 4, 36 + j * 4, 4, 4); put(1, 9 + j, leg); put(2, 9 + j, leg); put(3, 9 + j, leg); put(4, 9 + j, leg); }
  });
}
function layoutNether() {
  const W = N.w, H = N.h, cols = Math.ceil(W / 4), sea = N.sea = H - 30, r = seeded(W * 3 + 11), ph = [r() * 6, r() * 6, r() * 6];
  const n = t => (Math.sin(t * 31 + ph[0]) + Math.sin(t * 67 + ph[1]) * .6 + Math.sin(t * 113 + ph[2]) * .3) / 1.9;
  const gaps = [.2, .4, .6, .8], biome = c => Math.min(4, Math.max(0, Math.floor((c + .5) / cols * 5)));
  N.ground = Array.from({ length: cols }, (_, c) => { const t = (c + .5) / cols, land = clamp((Math.min(...gaps.map(g => Math.abs(t - g))) - .035) / .035); if (!land) return sea + 16; return Math.round((sea - land * (52 + n(t) * 16) * (biome(c) === 2 ? .7 : 1)) / 4) * 4; });
  const flat = (x0, x1) => { const a = Math.max(0, Math.floor(x0 / 4)), e = Math.min(cols - 1, Math.ceil(x1 / 4)), y = N.ground[Math.floor((a + e) / 2)]; for (let c = a; c <= e; c++) N.ground[c] = y; return y; };
  const holds = [W * .1, W * .655].map(x => ({ x: Math.round(x), y: flat(x - 28, x + 28) }));
  for (let c = 0; c < cols; c++) if (biome(c) === 3 && N.ground[c] < sea && Math.abs(c * 4 - holds[1].x) > 34 && r() < .3) { const up = (3 + Math.floor(r() * 12)) * 4; N.ground[c] -= up; if (c + 1 < cols && r() < .5) N.ground[c + 1] -= up; }
  const ceil = Array.from({ length: cols }, (_, c) => N.top + Math.round((n(c / cols * 1.7) + 1) * 4) * 2 + (r() < .12 ? 8 + Math.floor(r() * 5) * 4 : 0)).map(y => Math.round(y / 4) * 4);
  N.back = cv(W, H); N.still = cv(W, H); N.lights = [];
  const b = N.back.getContext('2d'), s = N.still.getContext('2d'), p = (x, y, w, h, col) => { s.fillStyle = col; s.fillRect(Math.round(x), Math.round(y), w, h); };
  for (let c = 0; c < cols; c++) for (let y = 0; y < H; y += 4) { const set = NBIOMES[biome(c)].back; b.fillStyle = set[Math.floor(r() * 2)]; b.fillRect(c * 4, y, 4, 4); }
  b.fillStyle = 'rgba(0,0,0,.26)'; for (let x = 0; x < W; x += 12 + Math.floor(r() * 26)) { const h = 40 + Math.floor(r() * 90), w = 8 + Math.floor(r() * 16); b.fillRect(x, sea - h, w, h); }
  for (let i = 0; i < 5; i++) { b.fillStyle = `rgba(255,110,30,${.04 + i * .03})`; b.fillRect(0, sea - (5 - i) * 12, W, 12); }
  for (let c = 0; c < cols; c++) { const bi = NBIOMES[biome(c)]; for (let y = N.ground[c]; y < H; y += 4) p(c * 4, y, 4, 4, y === N.ground[c] && y < sea ? bi.top : bi.rock[Math.floor(r() * 3)]); for (let y = 0; y < ceil[c]; y += 4) p(c * 4, y, 4, 4, shade(bi.rock[Math.floor(r() * 3)], .72)); }
  const light = (x, y, w, h, c) => N.lights.push({ x: Math.round(x), y: Math.round(y), w, h, c, p: r() * 6 });
  const span = i => [W * (i / 5 + .075), W * ((i + 1) / 5 - .075)];
  const fungus = (x, stem, cap, glow) => { const gy = groundAt(x); if (gy >= sea) return; const h = 18 + Math.floor(r() * 22); p(x - 1, gy - h, 3, h, stem); p(x - 7, gy - h - 4, 15, 4, cap); p(x - 5, gy - h - 8, 11, 4, cap); p(x - 3, gy - h - 10, 7, 2, cap); light(x - 4, gy - h - 3, 2, 2, glow); light(x + 3, gy - h - 6, 2, 2, glow); };
  for (const [i, stem, cap, glow] of [[1, '#8a1f2f', '#b3203a', '#ffb02e'], [4, '#155e63', '#0f766e', '#5eead4']]) { const [lo, hi] = span(i); for (let x = lo; x < hi; x += 18 + Math.floor(r() * 14)) if (i !== 4 || Math.abs(x - W * .92) > 18) fungus(x, stem, cap, glow); }
  { const [lo, hi] = span(2), cream = '#d9d3bf'; for (let x = lo; x < hi - 24; x += 34 + Math.floor(r() * 18)) { const gy = groundAt(x + 10); if (gy >= sea) continue; p(x, gy - 18, 24, 2, cream); for (let i = 0; i < 4; i++) { p(x + i * 7, gy - 16, 2, 16, cream); } light(x + 30, gy - 5, 2, 5, '#7dd3fc'); } }
  { const [lo, hi] = span(0); for (let x = lo - W * .05; x < hi + W * .02; x += 22 + Math.floor(r() * 26)) { const c = clamp(Math.floor(x / 4), 0, cols - 1); p(x, ceil[c], 8, 4, '#d9a74a'); light(x + 2, ceil[c] + 1, 3, 2, '#ffe9a0'); const gy = groundAt(x); if (gy < sea && r() < .6) light(x, gy - 4, 2, 4, '#ff8f1f'); } }
  for (const h of holds) {
    const stone = '#26222a', light2 = '#332e38', gold = '#f2d44b', { x, y } = h;
    p(x - 24, y - 14, 48, 14, stone); for (let i = 0; i < 8; i++) p(x - 24 + i * 6, y - 17, 3, 3, stone);
    p(x - 16, y - 26, 32, 12, light2); for (let i = 0; i < 5; i++) p(x - 16 + i * 7, y - 29, 3, 3, light2);
    p(x - 8, y - 36, 16, 10, stone); p(x - 16, y - 16, 32, 2, gold); p(x - 7, y - 37, 14, 1, gold); p(x - 3, y - 8, 6, 8, '#0d0b0f');
    light(x - 12, y - 22, 3, 3, '#ffb02e'); light(x + 9, y - 22, 3, 3, '#ffb02e'); light(x - 1, y - 32, 2, 3, gold); p(x + 12, y - 5, 8, 5, gold);
  }
  { const brick = '#3a1418', deep = '#2a0e12', x0 = Math.round(W * .31), x1 = Math.round(W * .49), y = Math.max(N.top + 62, sea - 112), cx = Math.round((x0 + x1) / 2);
    for (let x = x0; x < x1; x += 22) { const bottom = Math.min(groundAt(x + 4), sea + 8); p(x, y, 8, Math.max(0, bottom - y), brick); p(x + 2, y + 6, 1, Math.max(0, bottom - y - 8), deep); p(x + 8, y + 6, 14, 3, deep); }
    p(x0, y, x1 - x0, 6, brick); p(x0, y + 5, x1 - x0, 2, deep); for (let x = x0; x < x1; x += 6) p(x, y - 3, 3, 3, brick);
    for (const tx of [x0 - 8, x1 - 10]) { p(tx, y - 34, 18, 40, brick); for (let i = 0; i < 4; i++) p(tx + i * 5, y - 38, 3, 4, brick); light(tx + 4, y - 26, 3, 4, '#ffb02e'); light(tx + 11, y - 14, 3, 4, '#ffb02e'); }
    p(cx - 14, y - 20, 28, 20, deep); p(cx - 16, y - 23, 32, 3, brick); p(cx - 3, y - 11, 6, 11, '#120609'); light(cx - 10, y - 15, 3, 3, '#ff8f1f'); light(cx + 7, y - 15, 3, 3, '#ff8f1f');
    N.deck = { y, lo: x0 + 14, hi: x1 - 14, cx }; }
  { const gx = Math.round(W * .92), gy = groundAt(gx), ob = '#14101f', hi = '#2a2145'; p(gx - 10, gy - 28, 4, 28, ob); p(gx + 6, gy - 28, 4, 28, ob); p(gx - 10, gy - 32, 20, 4, ob); p(gx - 10, gy - 4, 20, 4, ob); p(gx - 9, gy - 22, 2, 2, hi); p(gx + 7, gy - 12, 2, 2, hi); p(gx - 3, gy - 31, 3, 1, hi); N.gate = { x: gx - 6, y: gy - 28, w: 12, h: 24 }; }
  N.falls = [.13, .36, .55, .74, .86].map(t => { const c = Math.floor(cols * t), g = N.ground[c]; return { x: c * 4, top: ceil[c], bottom: Math.min(g, sea + 2) }; });
  N.labels = NBIOMES.map((bi, i) => ({ t: bi.name, x: (i + .5) / 5 * W }));
  N.embers = Array.from({ length: Math.max(20, Math.round(W / 9)) }, () => ember({}, true));
  N.sparks = [];
  layoutMobs();
}
function layoutMobs() {
  const W = N.w, sea = N.sea, span = i => [W * (i / 5 + .075), W * ((i + 1) / 5 - .075)], out = [];
  const add = (k, mode, [lo, hi], count, extra = {}) => { for (let i = 0; i < count; i++) { const x = rand(lo, hi); out.push({ k, mode, x, y: mode === 'deck' ? N.deck.y : mode === 'wade' ? sea : groundAt(x), lo, hi, dir: Math.random() < .5 ? -1 : 1, v: rand(5, 9), p: rand(6), pause: rand(2), z: 0, vz: 0, wait: rand(2), jump: rand(3, 9), ...extra }); } };
  add('zombiePiglin', 'walk', span(0), 3); add('hoglin', 'walk', span(1), 2); add('piglin', 'walk', span(1), 2); add('piglin', 'walk', [W * .1 - 30, W * .1 + 30], 3);
  add('enderman', 'blink', span(2), 1); add('zombiePiglin', 'walk', span(2), 2); add('magma', 'hop', span(3), 4); add('piglin', 'walk', [W * .655 - 30, W * .655 + 30], 2); add('enderman', 'blink', span(4), 3);
  add('wither', 'deck', [N.deck.lo, N.deck.hi], 3);
  for (const g of [.2, .4, .6, .8]) add('strider', 'wade', [W * (g - .03), W * (g + .03)], 2);
  for (let i = 0; i < 4; i++) out.push({ k: 'blaze', mode: 'hover', cx: N.deck.cx + (i - 1.5) * W * .05, cy: N.deck.y - 44 - i % 2 * 12, rx: 10 + i * 3, ry: 6, a: .6 + i * .12, b: 1.3, x: 0, y: 0, p: rand(6), dir: 1 });
  for (const t of [.17, .52, .82]) out.push({ k: 'ghast', mode: 'hover', cx: W * t, cy: N.top + 30 + rand(24), rx: W * .05, ry: 8, a: .22, b: .5, x: 0, y: 0, p: rand(6), dir: 1, spit: rand(3, 8) });
  // Real players, spread over the five biomes (the first one, the owner, by the portal), and their pets beside them.
  const who = [...PEOPLE.values()].filter(p => p.nether).sort((a, b) => a.slot - b.slot), seat = new Map();
  for (const v of who) { const i = v.slot === 0 ? 4 : [0, 1, 3, 2][(v.slot - 1) % 4], [lo, hi0] = span(i), hi = i === 4 ? Math.min(hi0, W * .9) : hi0, x = i === 4 && v.slot === 0 ? W * .86 : rand(lo, hi);
    if (groundAt(x) >= sea) continue; const m = { who: v.nether, name: v.name, mode: 'walk', x, y: groundAt(x), lo, hi, dir: 1, v: 7, p: 0, pause: 1 }; out.push(m); seat.set(nameKey(v.name), m); }
  const taken = [...seat.values()].map(m => m.x);
  for (const pet of petList) { const host = seat.get(pet.ownerKey), [lo, hi] = host ? [host.lo, host.hi] : span(2);
    // Find dry ground near the owner, including the wider shore outside the walk range.
    const mid = host?.x ?? (lo + hi) / 2, spots = [];
    for (let pos = Math.max(6, lo - W * .045); pos <= Math.min(W - 6, hi + W * .045); pos += 2) {
      if (groundAt(pos) < sea && groundAt(pos - 3) < sea && groundAt(pos + 3) < sea)
        spots.push({ pos, gap: Math.min(12, ...taken.map(x => Math.abs(x - pos))) });
    }
    const x = spots.sort((a,b) => b.gap - a.gap || Math.abs(a.pos - mid) - Math.abs(b.pos - mid))[0]?.pos ?? mid;
    taken.push(x);
    if (groundAt(x) >= sea) continue; const k = pet.a.kind, f = tinyPet(k, pet.type); out.push({ spr: [f, f], mode: 'walk', x, y: groundAt(x), lo: Math.min(lo, x - 4), hi: Math.max(hi, x + 4), dir: 1, v: pet.a.sitting ? 0 : 9, p: rand(6), pause: pet.a.sitting ? Infinity : rand(2), small: pet.a.baby }); }
  N.mobs = out;
}
function ember(p, fresh) { p.x = rand(N.w); p.y = fresh ? rand(N.top, N.h) : N.sea - rand(2, 12); p.vx = rand(-4, 4); p.vy = -rand(8, 22); p.s = Math.random() < .2 ? 2 : 1; p.c = pick(['#ffb02e', '#ff7a1f', '#ffd35a']); return p; }
function stepMob(m, dt) {
  m.p += dt; m.moving = false;
  if (m.mode === 'hover') {
    const nx = m.cx + Math.sin(m.p * m.a) * m.rx; m.dir = nx >= m.x ? 1 : -1; m.x = nx; m.y = m.cy + Math.sin(m.p * m.b) * m.ry;
    if (m.k === 'ghast' && (m.spit -= dt) < 0) { m.spit = rand(4, 10); N.sparks.push({ x: m.x, y: m.y + 8, vx: m.dir * rand(14, 34), vy: 8, g: 34, c: '#ff7a1f', s: 3 }); }
    return;
  }
  if (m.mode === 'hop') {
    if (m.z < 0 || m.vz) { m.vz += 150 * dt; m.z += m.vz * dt; m.x = clamp(m.x + m.dir * 16 * dt, m.lo, m.hi); if (m.z >= 0) { m.z = 0; m.vz = 0; m.wait = rand(.6, 2.2); m.y = groundAt(m.x); } }
    else if ((m.wait -= dt) < 0) { m.vz = -rand(40, 70); m.dir = Math.random() < .5 ? -1 : 1; }
    return;
  }
  if (m.mode === 'blink' && (m.jump -= dt) < 0) { m.jump = rand(4, 11); for (const [x, y] of [[m.x, m.y], [m.x = rand(m.lo, m.hi), m.y = groundAt(m.x)]]) for (let i = 0; i < 6; i++) N.sparks.push({ x: x + rand(-3, 3), y: y - rand(0, 14), vx: rand(-6, 6), vy: rand(-10, 2), g: 0, c: '#c084fc', s: 1, life: rand(.3, .8) }); return; }
  if (m.pause > 0) { m.pause -= dt; return; }
  const nx = m.x + m.dir * m.v * dt, ny = m.mode === 'deck' ? m.y : m.mode === 'wade' ? N.sea : groundAt(nx);
  if (nx < m.lo || nx > m.hi || (m.mode === 'walk' || m.mode === 'blink') && (ny >= N.sea - 1 || Math.abs(ny - m.y) > 8)) { m.dir *= -1; m.pause = rand(.4, 1.6); return; }
  m.x = nx; m.y = ny; m.moving = true; if (Math.random() < dt * .2) m.pause = rand(.8, 3);
}
function netherFrame(dt) {
  const g = N.g; if (!g || !N.still) return;
  N.t += dt; const t = N.t, sea = N.sea;
  g.setTransform(N.d, 0, 0, N.d, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(N.back, 0, 0);
  for (const f of N.falls) for (let y = f.top; y < f.bottom; y += 3) { g.fillStyle = ['#ffb02e', '#ff8f1f', '#ffd35a'][mod(Math.floor((y - t * 70) / 3), 3)]; g.fillRect(f.x, y, 3, 3); }
  for (let x = 0; x < N.w; x += 2) { if (groundAt(x) <= sea) continue; const top = sea + Math.round(Math.sin(x * .13 + t * 1.5)); g.fillStyle = '#d9481a'; g.fillRect(x, top, 2, N.h - top); g.fillStyle = '#ff8f1f'; g.fillRect(x, top, 2, 3); g.fillStyle = '#ffd35a'; g.fillRect(x, top, 2, 1); }
  g.drawImage(N.still, 0, 0);
  for (const l of N.lights) { g.globalAlpha = .65 + .35 * Math.sin(t * 3 + l.p); g.fillStyle = l.c; g.fillRect(l.x, l.y, l.w, l.h); } g.globalAlpha = 1;
  if (N.gate) for (let y = N.gate.y; y < N.gate.y + N.gate.h; y += 2) for (let x = N.gate.x; x < N.gate.x + N.gate.w; x += 2) { g.fillStyle = PORTAL[mod(Math.floor(x * 3 + y * 5 + Math.sin((x + y) * .13 + t * 2) * 5), 4)]; g.fillRect(x, y, 2, 2); }
  for (const m of N.mobs) {
    if (dt) stepMob(m, dt); else if (m.mode === 'hover') { m.x = m.cx; m.y = m.cy; }
    const frames = m.who ? (m.who.ghost ? [m.who.grey, m.who.grey] : [m.who.spr, m.who.spr]) : m.spr || NFRAMES[m.k], c = frames[m.moving || m.mode === 'hover' ? Math.floor(m.p * 6) % 2 : 0], hover = m.mode === 'hover', top = hover ? m.y - c.height / 2 : m.y + (m.z || 0) - c.height;
    g.save(); g.translate(Math.round(m.x), Math.round(top)); g.scale(m.dir || 1, 1); if (m.who?.ghost) g.globalAlpha = .75; g.drawImage(c, -Math.floor(c.width / 2), 0); g.restore();
    if (m.k === 'blaze') for (let i = 0; i < 6; i++) { const a = m.p * 2.4 + i * Math.PI / 3; g.fillStyle = '#f2c744'; g.fillRect(Math.round(m.x + Math.cos(a) * 7), Math.round(m.y + 1 + Math.sin(a) * 3 + (i % 2) * 2), 1, 3); }
  }
  N.sparks = N.sparks.filter(p => { if (dt) { p.x += p.vx * dt; p.vy += p.g * dt; p.y += p.vy * dt; if (p.life !== undefined) p.life -= dt; } g.fillStyle = p.c; g.fillRect(p.x, p.y, p.s, p.s); return p.y < N.sea && p.y < groundAt(p.x) && (p.life === undefined || p.life > 0); });
  for (const p of N.embers) { if (dt) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.y < N.top || p.x < 0 || p.x > N.w) ember(p); } g.fillStyle = p.c; g.fillRect(p.x, p.y, p.s, p.s); }
  g.setTransform(N.d / NS, 0, 0, N.d / NS, 0, 0); g.font = '12px Monocraft, monospace'; g.textAlign = 'center';
  for (const m of N.mobs) if (m.name) { const x = m.x * NS, y = (m.y - 16) * NS, w = g.measureText(m.name).width; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - w / 2 - 4, y - 12, w + 8, 17); g.fillStyle = m.who?.ghost ? '#b4b4b4' : '#fff'; g.fillText(m.name, x, y); }
}
function sizeNether() {
  const box = N.canvas.getBoundingClientRect(), text = document.querySelector('.nether-text')?.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  NS = box.width < 640 ? 1 : 2;
  const w = Math.ceil(box.width / NS), h = Math.ceil(box.height / NS);
  if (!w || !h) return;
  N.canvas.width = Math.round(box.width * d); N.canvas.height = Math.round(box.height * d); N.d = d * NS; N.g.imageSmoothingEnabled = false;
  N.top = text ? Math.ceil((text.bottom - box.top) / NS) + 6 : 80;
  const key = `${w}x${h}:${N.top}`;
  if (key !== N.key) { N.key = key; N.w = w; N.h = h; layoutNether(); }
  netherFrame(0);
}
function bindNether() {
  const el = document.querySelector('#nether-stage');
  if (el !== N.canvas) { N.io?.disconnect(); N.canvas = el; N.visible = false; N.g = el?.getContext('2d') ?? null; if (el) { N.io = new IntersectionObserver(([e]) => { N.visible = e.isIntersecting; }); N.io.observe(el); } }
  if (N.canvas) sizeNether();
}

/* ---- Rendering ---- */
let stage, ctx, cw = 0, ch = 0, R = 1, dpr = 1, scaled = base, sg = bg, pan = 24 * BLOCK, panV = 18, flash = 0, still = false, last = 0, mouseX = 0, px = 0, layers = [], glowTex;
let portalGlow;
const PORTAL = ['#3b1670', '#5b2594', '#a24bdc', '#7c3aed'];
function makeTint(c0, c1) { const c = cv(96, 96), g = c.getContext('2d'), grad = g.createRadialGradient(48, 48, 2, 48, 48, 48); grad.addColorStop(0, c0); grad.addColorStop(1, c1); g.fillStyle = grad; g.fillRect(0, 0, 96, 96); return c; }
function makeGlow() { const c = cv(96, 96), g = c.getContext('2d'), grad = g.createRadialGradient(48, 48, 2, 48, 48, 48); grad.addColorStop(0, 'rgba(255,190,90,.9)'); grad.addColorStop(.35, 'rgba(255,160,60,.28)'); grad.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = grad; g.fillRect(0, 0, 96, 96); return c; }
function rescale() {
  const next = document.documentElement.dataset.page === 'server' && document.documentElement.dataset.section !== 'overview' ? 1 : 2;
  if (next === R && (R === 1 || scaled !== base)) return;
  R = next;
  if (R === 1) { scaled = base; sg = bg; return; }
  scaled = cv(WORLD * R, ROWS * BLOCK * R); sg = scaled.getContext('2d'); sg.imageSmoothingEnabled = false; sg.drawImage(base, 0, 0, WORLD * R, ROWS * BLOCK * R);
}
function resize() {
  const box = stage.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2);
  cw = box.width; ch = box.height; stage.width = Math.round(cw * dpr); stage.height = Math.round(ch * dpr);
  if (still) draw();
}
const worldToScreenX = x => { let s = mod((x - pan) * R, WORLD * R); if (s > cw + 80 * R) s -= WORLD * R; return s; };
const topY = () => ch - ROWS * BLOCK * R;
const onScreen = s => s > -60 * R && s < cw + 60 * R;
function drawActor(a) {
  const s = worldToScreenX(a.x); if (!onScreen(s) || a.hidden) return;
  ctx.save();
  if (a.swimming) { ctx.beginPath(); ctx.rect(s - 100 * R, 0, 200 * R, Math.max(0, topY() + a.waterY * R + R)); ctx.clip(); }
  ctx.translate(s, topY() + (a.y + a.yo) * R); ctx.scale(R * a.dir, R);
  if (a.ghost) ctx.globalAlpha = .72;
  a.kind.draw(ctx, a);
  ctx.restore();
  if (a.swimming) { const y = topY() + a.waterY * R, wave = (5 + Math.sin(NOW * 6 + a.x) * 2) * R; ctx.fillStyle = 'rgba(190,225,255,.8)'; ctx.fillRect(s - wave, y, 4 * R, R); ctx.fillRect(s + wave - 3 * R, y + 2 * R, 4 * R, R); }
  if (a.line && a.line.active) { ctx.strokeStyle = 'rgba(240,240,240,.8)'; ctx.lineWidth = .8 * R; const tip = heldItemTip(a), tx = worldToScreenX(tip.x), ty = topY() + tip.y * R, lx = worldToScreenX(a.line.x), ly = topY() + (a.line.y + Math.sin(NOW * 3) * 1.5 + a.line.bob * 4) * R; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo((tx + lx) / 2, ly - 8 * R, lx, ly); ctx.stroke(); ctx.fillStyle = '#e0392d'; ctx.fillRect(lx - 1.5 * R, ly - 2 * R, 3 * R, 3 * R); }
  const head = a.kind.height * (a.baby ? .62 : 1) - (a.pose === 'sleep' ? a.kind.lh || 0 : 0);
  if (a.emote) { const it = EMOTE[a.emote.name], k = clamp((a.emote.life - a.emote.t) / .2) * clamp(a.emote.t / .25), lift = (1 - k) * 8; ctx.save(); ctx.globalAlpha = k; ctx.translate(s, topY() + (a.y + a.yo - head - 12 + lift) * R); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(-8 * R, -7 * R, 16 * R, 15 * R); ctx.drawImage(it.c, -it.w / 2 * R, -it.h / 2 * R, it.w * R, it.h * R); ctx.restore(); }
  if (a.name) { const y = topY() + (a.y + a.yo - head - (a.emote ? 27 : 8)) * R; ctx.font = `${6 * R + 2}px Monocraft, monospace`; const w = ctx.measureText(a.name).width; ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(s - w / 2 - 3, y - 7 * R - 2, w + 6, 7 * R + 5); ctx.fillStyle = a.ghost ? '#b4b4b4' : '#fff'; ctx.textAlign = 'center'; ctx.fillText(a.name, s, y); ctx.textAlign = 'left'; }
}
// Pixel embers and reflected light use the cached torch halo, even at noon.
function caveLight(dy) {
  ctx.save();
  for (const c of caverns) {
    const x = Math.round(worldToScreenX(X(c + 4))), y = dy + yOf(2) * R;
    if (x < -90 * R || x > cw + 90 * R) continue;
    const heat = .55 + .08 * Math.sin(NOW * 4 + c) + .05 * Math.sin(NOW * 7 + c);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#b43813';
    ctx.fillRect(x - 24 * R, y + 11 * R, 64 * R, 5 * R);
    ctx.fillStyle = '#ff9526';
    ctx.fillRect(x - 21 * R, y + 10 * R, 56 * R, 3 * R);
    ctx.globalAlpha = heat;
    ctx.drawImage(glowTex, x - 48 * R, y - 40 * R, 96 * R, 96 * R);
    ctx.drawImage(glowTex, x - 60 * R, y - 38 * R, 56 * R, 56 * R);
    ctx.fillStyle = '#ffdf70';
    for (let i = 0; i < 3; i++) {
      const lift = Math.floor(mod(NOW * 6 + c + i * 9, 24));
      ctx.fillRect(x + (i * 16 - 12) * R, y + (10 - lift) * R, 2 * R, 2 * R);
    }
    ctx.globalAlpha = Math.max(0, Math.sin(NOW * 1.3 + c)) ** 12;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + 29 * R, y - 25 * R, 7 * R, R);
    ctx.fillRect(x + 32 * R, y - 28 * R, R, 7 * R);
  }
  ctx.restore();
}
function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
  const W = WORLD * R, H = ROWS * BLOCK * R, sx = mod(pan * R, W), dy = topY();
  ctx.imageSmoothingEnabled = true;
  const first = Math.min(cw, W - sx);
  ctx.drawImage(scaled, sx, 0, first, H, 0, dy, first, H);
  if (first < cw) ctx.drawImage(scaled, 0, 0, cw - first, H, first - .25, dy, cw - first + .25, H);
  // Sparse seasonal flecks on exposed grass, anchored to the terrain.
  ctx.fillStyle = sky.accent;
  for (let i = 0; i < cw / (R * BLOCK) + 1; i++) {
    const c = mod(Math.floor(pan / BLOCK) + i, COLS), r = heights[c];
    if (c % 3 || (solid[c][r] !== B.GRASS && solid[c][r] !== B.FGRASS) || solid[c][r + 1]) continue;
    const x = Math.round(worldToScreenX(X(c))), y = dy + yOf(r) * R;
    ctx.fillRect(x, y - 3 * R, 3 * R, 2 * R);
    ctx.fillRect(x - 5 * R, y, 2 * R, R);
  }
  for (const a of actors) drawActor(a);
  for (const m of actors) if (m.mining) { const x = worldToScreenX(m.mining.c * BLOCK), y = dy + yOf(m.mining.r) * R, p = Math.floor(m.mining.p * 6), size = BLOCK * R; ctx.fillStyle = 'rgba(0,0,0,.7)'; for (let i = 0; i < p; i++) { ctx.fillRect(x + (i * 5 + 2) % 14 * R, y + (i * 7 + 3) % 14 * R, 2 * R, 7 * R); ctx.fillRect(x + (i * 3 + 8) % 13 * R, y + (i * 5 + 7) % 13 * R, 6 * R, 2 * R); } if (m.mining.p > .02) { ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, size - 1, size - 1); } }
  for (const t of shots) { const s = worldToScreenX(t.x); ctx.save(); ctx.translate(s, dy + t.y * R); ctx.scale(R, R); if (t.kind === 'orb') { const g = 3 + Math.sin(NOW * 12); ctx.fillStyle = '#2f9e6a'; ctx.fillRect(-g, -g, g * 2, g * 2); ctx.fillStyle = '#0f2f2a'; ctx.fillRect(-1.5, -1.5, 3, 3); } else if (t.kind === 'fish') { ctx.fillStyle = '#7fb6f0'; ctx.fillRect(-5, -1.5, 10, 3); } else { ctx.rotate(Math.atan2(t.vy, t.vx)); ctx.fillStyle = '#6b4f2a'; ctx.fillRect(-7, -.6, 12, 1.2); ctx.fillStyle = '#d6dde2'; ctx.fillRect(5, -1.2, 3, 2.4); ctx.fillStyle = '#efefef'; ctx.fillRect(-8, -1.4, 2.5, 2.8); } ctx.restore(); }
  { const gx = worldToScreenX(X(411)) - 8 * R, gy = dy + yOf(12) * R, gw = 4 * BLOCK * R, gh = 6 * BLOCK * R; if (gx > -gw && gx < cw) for (let y = 0; y < gh; y += 4 * R) for (let x = 0; x < gw; x += 4 * R) { const v = Math.sin(x / (11 * R) + NOW * 2.1) + Math.cos(y / (9 * R) - NOW * 1.7) + Math.sin((x + y) / (16 * R) + NOW); ctx.fillStyle = v > .7 ? '#e9d5ff' : v > -.4 ? '#a24bdc' : '#5b2594'; ctx.fillRect(gx + x, gy + y, 4 * R, 4 * R); } }
  for (const p of parts) { const s = worldToScreenX(p.x); ctx.globalAlpha = clamp(p.life / (p.max * .6)); ctx.fillStyle = p.color; ctx.fillRect(s, dy + p.y * R, p.s * R, p.s * R); }
  ctx.globalAlpha = 1;
  const dark = .58 * sky.night;
  ctx.globalCompositeOperation = 'source-atop';
  if (dark > .01) { ctx.fillStyle = `rgba(10,14,46,${dark.toFixed(3)})`; ctx.fillRect(0, 0, cw, ch); }
  if (sky.warm > .01) { ctx.fillStyle = `rgba(255,140,60,${(.16 * sky.warm).toFixed(3)})`; ctx.fillRect(0, 0, cw, ch); }
  ctx.globalCompositeOperation = 'source-over';
  caveLight(dy);
  if (dark > .08) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(dark * 1.5);
    const size = 72 * R;
    for (const [c, r] of lights.values()) { const s = worldToScreenX((c + .5) * BLOCK); if (s > -size && s < cw + size) ctx.drawImage(glowTex, s - size / 2, dy + (yOf(r) + 8) * R - size / 2, size, size); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  { const gs = worldToScreenX(X(412.5)) ; if (gs > -120 * R && gs < cw + 120 * R) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .35 + .45 * sky.night; const size = 150 * R; ctx.drawImage(portalGlow, gs - size / 2, dy + yOf(9) * R - size / 2, size, size); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; } }
  if (stormActive() && bolts.length) {
    ctx.globalCompositeOperation = 'lighter';
    for (const b of bolts) for (const [n, line] of b.lines.entries()) {
      const sx = worldToScreenX(line[0].x), route = () => { ctx.beginPath(); line.forEach((p, i) => { const x = sx + (p.x - line[0].x) * R, y = dy + p.y * R; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); };
      ctx.lineJoin = 'miter'; route(); ctx.strokeStyle = 'rgba(167,139,250,.55)'; ctx.lineWidth = (n ? 3 : 7) * R; ctx.stroke(); route(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = (n ? 1 : 2.2) * R; ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  if (stormActive() && flash > .01) { ctx.fillStyle = `rgba(255,240,200,${(.42 * flash).toFixed(3)})`; ctx.fillRect(0, 0, cw, ch); }
}
function update(dt) {
  DT = dt; NOW += dt;
  if (!drag?.moving && performance.now() >= resumeAt) {
    panV += (18 - panV) * Math.min(1, dt * 4);
    pan = mod(pan + panV * dt, WORLD);
  }
  updateSky();
  for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { timers[i].fn(); timers.splice(i, 1); } }
  flash = Math.max(0, flash - dt * 2.4);
  if (stormActive() && (nextBolt -= dt) <= 0) { strike(); nextBolt = rand(3.5, 9); }
  for (let i = bolts.length - 1; i >= 0; i--) if ((bolts[i].life -= dt) <= 0) bolts.splice(i, 1);
  for (let i = fires.length - 1; i >= 0; i--) { const f = fires[i]; if ((f.t -= dt) <= 0) { fires.splice(i, 1); continue; } if (Math.random() < dt * 22) parts.push({ x: f.x + rand(-7, 7), y: f.y - rand(0, 4), vx: rand(-6, 6), vy: rand(-46, -20), life: rand(.3, .7), max: .7, color: pick(['#ffb02e', '#e0392d', '#fff3b0', '#6b6b6b']), s: rand(2, 4), g: -30 }); }
  for (const h of hostiles) if (h.strong && !h.hidden && Math.random() < dt * 7) parts.push({ x: h.x + rand(-9, 9), y: h.y - rand(4, h.kind.height), vx: rand(-5, 5), vy: rand(-22, -8), life: .7, max: .7, color: pick(['#c084fc', '#e9d5ff', '#a24bdc']), s: 2, g: -8 });
  for (const a of actors) a.moving = false;
  for (const d of directors) d.next();
  for (const a of actors) {
    if (a.brain && !a.held) a.brain.next();
    a.armShown += ((a.arm || 0) - a.armShown) * Math.min(1, dt * 20); a.armBShown += ((a.armB ?? a.arm ?? 0) - a.armBShown) * Math.min(1, dt * 20);
    a.mv += ((a.moving ? 1 : 0) - a.mv) * Math.min(1, dt * 9);
    if (a.grazing !== undefined) a.headA += ((a.grazing ? 1.05 : 0) - a.headA) * Math.min(1, dt * 5);
    followSurface(a, dt);
    if (a.emote && (a.emote.t -= dt) <= 0) a.emote = null;
  }
  for (let i = shots.length - 1; i >= 0; i--) { const t = shots[i]; t.x += t.vx * dt; t.y += t.vy * dt; t.vy += t.g * dt; if ((t.left -= dt) <= 0) { if (t.target) hurt(t.target, t.dmg ?? 1, Math.sign(t.vx) || 1); else if (t.kind === 'arrow') burst(t.x, t.y, ['#d9b945', '#a88b58'], 4, 30); shots.splice(i, 1); } }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; }
  if (Math.random() < dt * 2.2) for (const s of smokes) if (Math.random() < .6) parts.push({ x: s.x + rand(-3, 3), y: s.y, vx: rand(2, 10), vy: rand(-22, -12), life: rand(1.2, 2.4), max: 2.4, color: pick(['#d9d9d9', '#bdbdbd']), s: rand(3, 5), g: -4 });
  px += (mouseX - px) * Math.min(1, dt * 5);
  for (const [el, depth] of layers) el.style.translate = `${(-px * depth).toFixed(2)}px`;
}
let frameId, clockTimer;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
function loop(now) {
  if (document.hidden || still) return;
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  if (N.visible) netherFrame(dt);
  frameId = requestAnimationFrame(loop);
}
function resumeScene() {
  cancelAnimationFrame(frameId);
  clearInterval(clockTimer);
  still = motion.matches;
  if (document.hidden) return;
  last = performance.now();
  updateSky(true);
  if (still) {
    for (const [el] of layers) el.style.translate = '';
    px = mouseX = flash = 0;
    bolts.length = 0;
    draw();
    clockTimer = setInterval(() => { updateSky(); draw(); }, 15000);
  } else frameId = requestAnimationFrame(loop);
}

/* ---- Hands in the world ---- */
let drag = null, resumeAt = 0;
const boundHeroes = new WeakSet();
function moveCamera(delta) {
  pan = mod(pan + delta / R, WORLD);
  panV = 0;
  resumeAt = performance.now() + 1800;
  if (still) draw();
}
function bindPan() {
  const hero = document.querySelector('.overview-world-wrap');
  if (drag && drag.hero !== hero) drag = null;
  if (!hero || boundHeroes.has(hero)) return;
  boundHeroes.add(hero);
  const control = target => target.closest('a, button, input, .join-address');
  hero.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || control(e.target)) return;
    drag = { hero, id: e.pointerId, x: e.clientX, y: e.clientY, moving: false };
    hero.setPointerCapture(e.pointerId);
  });
  hero.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const dx = drag.x - e.clientX;
    if (!drag.moving) {
      if (Math.abs(dx) < 5) return;
      if (Math.abs(dx) < Math.abs(drag.y - e.clientY)) { drag = null; return; }
      drag.moving = true;
      hero.classList.add('panning');
    }
    moveCamera(dx);
    drag.x = e.clientX;
  });
  const release = e => {
    if (drag?.id !== e.pointerId) return;
    if (drag.moving) resumeAt = performance.now() + 1800;
    hero.classList.remove('panning');
    drag = null;
  };
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) hero.addEventListener(event, release);
  hero.addEventListener('wheel', e => {
    if (e.ctrlKey || control(e.target)) return;
    const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
    if (!dx || (!e.shiftKey && Math.abs(dx) <= Math.abs(e.deltaY))) return;
    e.preventDefault();
    moveCamera(dx * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? hero.clientWidth : 1));
  }, { passive: false });
}
function tilt(e) {
  const card = e.target.closest?.('.metric-card, .server-row.selected, .book, .sign-board, .world-panel');
  document.querySelectorAll('.tilting').forEach(el => { if (el !== card) { el.classList.remove('tilting'); el.style.transform = ''; } });
  if (!card || still) return;
  const box = card.getBoundingClientRect(), x = (e.clientX - box.left) / box.width - .5, y = (e.clientY - box.top) / box.height - .5, depth = card.matches('.world-panel, .book') ? 2.4 : 6;
  card.classList.add('tilting'); card.style.transform = `perspective(900px) rotateX(${(-y * depth).toFixed(2)}deg) rotateY(${(x * depth).toFixed(2)}deg) translateZ(6px)`;
}
function tools() {
  return `<div class="clock" id="world-clock"><i></i><span>--:--</span></div>`;
}
export function sync() {
  const box = document.querySelector('#world-tools'); if (box) box.innerHTML = tools();
  const wasR = R; rescale();
  if (wasR !== R || !cw) resize(); else resize();
  updateSky(true);
  bindNether();
  bindPan();
  if (still) draw();
}
export function start() {
  stage = document.querySelector('#stage'); skyEl = document.querySelector('#sky'); stars = document.querySelector('.stars'); sun = document.querySelector('.sun'); moon = document.querySelector('.moon');
  far = [...document.querySelectorAll('.layer, .clouds')];
  if (!stage || !skyEl) return false;
  ctx = stage.getContext('2d'); glowTex = makeGlow(); portalGlow = makeTint('rgba(162,75,220,.75)', 'rgba(91,37,148,0)');
  layers = [[document.querySelector('.layer.far'), 4], [document.querySelector('.clouds'), 7], [document.querySelector('.layer.mid'), 9], [stage, 16]];
  paint(0, COLS - 1, 0, ROWS - 1);
  buildCast();
  still = motion.matches;
  sync();
  document.addEventListener('pointermove', e => {
    tilt(e);
    if (!still) mouseX = e.clientX / innerWidth - .5;
  }, { passive: true });
  addEventListener('resize', sync);
  document.addEventListener('visibilitychange', resumeScene);
  motion.addEventListener('change', resumeScene);
  if (['127.0.0.1', 'localhost'].includes(location.hostname)) globalThis.panelWorld = {
    // Local acceptance fixtures use the real movement and rendering; no product controls.
    cameraX: () => pan * R,
    waterCheck: (kind, dir, narrow = false) => {
      const oldDT = DT, start = narrow ? dir > 0 ? 58 : 62 : dir > 0 ? 97 : 119;
      const end = narrow ? dir > 0 ? 62 : 58 : dir > 0 ? 119 : 97;
      const a = actor(kind, X(start), { held: true, dir, speed: 48 });
      const brain = walkTo(a, X(end)), result = { swam: false, hopped: false, submerged: false, arrived: false, dryAgain: false };
      try {
        DT = 1 / 60;
        for (let i = 0; i < 1800; i++) {
          a.moving = false; const done = brain.next().done; followSurface(a, DT);
          result.swam ||= a.swimming; result.hopped ||= a.yo < -6;
          result.submerged ||= a.swimming && a.y > a.waterY + 3;
          if (done) { result.arrived = Math.abs(a.x - X(end)) < 2; break; }
        }
        for (let i = 0; i < 120; i++) followSurface(a, DT);
        result.dryAgain = !a.swimming && !a.yo && Math.abs(a.y - surfaceAt(a.x).y) < .1;
        return result;
      } finally { DT = oldDT; actors.splice(actors.indexOf(a), 1); }
    },
    poses: () => ['hammer', 'pick', 'hoe', 'sword', 'rod', 'spear', 'bow'].flatMap((item, i) => [1, -1].map((dir, j) => {
      const a = actor(item === 'rod' ? 'fisherman' : 'builder', mod(pan + 180 + i * 65, WORLD), { held: true, dir, item, itemA: item === 'rod' ? 2.1 : item === 'bow' ? 1.5 : 1.1, arm: item === 'rod' ? -1.2 : item === 'bow' ? -1.55 : 0, floor: yOf(6) - j * 50 });
      a.armShown = a.arm; a.armBShown = a.arm; a.name = item;
      return { item, dir, forward: (heldItemTip(a).x - a.x) * dir };
    })),
    swimmers: () => ['builder', 'cow'].map((kind, i) => { const a = actor(kind, X(104 + i * 3), { held: true, dir: 1 }); for (let n = 0; n < 120; n++) followSurface(a, 1 / 60); return { kind, swimming: a.swimming }; }),
    fishing: () => { const a = actors.find(a => a.kind === KINDS.fisherman); return { dry: !surfaceAt(a.x).water, waterScreenY: stage.getBoundingClientRect().top + topY() + yOf(SEA) * R, tip: heldItemTip(a) }; },
    setPan: x => { pan = x * BLOCK; }, lineup: () => { ['keg', 'shade', 'tusker', 'guardian', 'bandit', 'smith', 'baker', 'weaver', 'farmer'].forEach((k, i) => { actor(k, mod(pan + 240 + i * 42, WORLD), { held: true }); }); }, skinned: () => actors.filter(a => a.player).map(a => ({ name: a.name, col: a.x / BLOCK, ghost: !!a.ghost, target: targets.includes(a) })), pets: () => petList.map(p => ({ type: p.type, pose: p.a.pose ?? null, ghost: !!p.a.ghost, owner: p.a.ownerActor?.name ?? null })), nether: () => N.mobs.filter(m => m.who || m.spr && !m.k).map(m => ({ name: m.name ?? null, ghost: !!m.who?.ghost })), setPose: pose => { for (const p of petList) { p.a.brain = null; p.a.pose = pose; p.a.x = mod(pan + 300 + petList.indexOf(p) * 40, WORLD); } }, hostiles: () => hostiles.filter(a => !a.hidden).length, strong: () => hostiles.filter(a => !a.hidden && a.strong).length, strike: () => { strike(); return bolts.length; }, folkOut: () => G.folk.filter(a => !a.hidden).length };
  resumeScene();
  return true;
}
