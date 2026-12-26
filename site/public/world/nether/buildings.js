// What was built in the Nether: two strongholds, the fortress with its bridge, and the portal back home.
import { groundAt, nether } from './stage.js';

export const PORTAL_PLACE = .92;

const BLACKSTONE = '#26222a';
const PALE_BLACKSTONE = '#332e38';
const GOLD = '#f2d44b';
const BRICK = '#3a1418';
const DARK_BRICK = '#2a0e12';
const OBSIDIAN = '#14101f';
const OBSIDIAN_SHINE = '#2a2145';
const TORCH_LIGHT = '#ffb02e';
const FIRE_LIGHT = '#ff8f1f';

export function buildStronghold({ paint, addLight }, { x, y }) {
  paint(x - 24, y - 14, 48, 14, BLACKSTONE);
  for (let i = 0; i < 8; i++) paint(x - 24 + i * 6, y - 17, 3, 3, BLACKSTONE);
  paint(x - 16, y - 26, 32, 12, PALE_BLACKSTONE);
  for (let i = 0; i < 5; i++) paint(x - 16 + i * 7, y - 29, 3, 3, PALE_BLACKSTONE);
  paint(x - 8, y - 36, 16, 10, BLACKSTONE);
  paint(x - 16, y - 16, 32, 2, GOLD);
  paint(x - 7, y - 37, 14, 1, GOLD);
  paint(x - 3, y - 8, 6, 8, '#0d0b0f');
  addLight(x - 12, y - 22, 3, 3, TORCH_LIGHT);
  addLight(x + 9, y - 22, 3, 3, TORCH_LIGHT);
  addLight(x - 1, y - 32, 2, 3, GOLD);
  paint(x + 12, y - 5, 8, 5, GOLD);
}

export function buildFortress(tools) {
  const left = Math.round(nether.width * .31);
  const right = Math.round(nether.width * .49);
  const y = Math.max(nether.top + 62, nether.seaTop - 112);
  const center = Math.round((left + right) / 2);
  buildBridge(tools.paint, left, right, y);
  for (const x of [left - 8, right - 10]) buildTower(tools, x, y);
  buildGatehouse(tools, center, y);
  nether.bridge = { y, left: left + 14, right: right - 14, center };
}

function buildBridge(paint, left, right, y) {
  for (let x = left; x < right; x += 22) {
    const bottom = Math.min(groundAt(x + 4), nether.seaTop + 8);
    paint(x, y, 8, Math.max(0, bottom - y), BRICK);
    paint(x + 2, y + 6, 1, Math.max(0, bottom - y - 8), DARK_BRICK);
    paint(x + 8, y + 6, 14, 3, DARK_BRICK);
  }
  paint(left, y, right - left, 6, BRICK);
  paint(left, y + 5, right - left, 2, DARK_BRICK);
  for (let x = left; x < right; x += 6) paint(x, y - 3, 3, 3, BRICK);
}

function buildTower({ paint, addLight }, x, y) {
  paint(x, y - 34, 18, 40, BRICK);
  for (let i = 0; i < 4; i++) paint(x + i * 5, y - 38, 3, 4, BRICK);
  addLight(x + 4, y - 26, 3, 4, TORCH_LIGHT);
  addLight(x + 11, y - 14, 3, 4, TORCH_LIGHT);
}

function buildGatehouse({ paint, addLight }, x, y) {
  paint(x - 14, y - 20, 28, 20, DARK_BRICK);
  paint(x - 16, y - 23, 32, 3, BRICK);
  paint(x - 3, y - 11, 6, 11, '#120609');
  addLight(x - 10, y - 15, 3, 3, FIRE_LIGHT);
  addLight(x + 7, y - 15, 3, 3, FIRE_LIGHT);
}

export function buildPortal(paint) {
  const x = Math.round(nether.width * PORTAL_PLACE);
  const y = groundAt(x);
  paint(x - 10, y - 28, 4, 28, OBSIDIAN);
  paint(x + 6, y - 28, 4, 28, OBSIDIAN);
  paint(x - 10, y - 32, 20, 4, OBSIDIAN);
  paint(x - 10, y - 4, 20, 4, OBSIDIAN);
  paint(x - 9, y - 22, 2, 2, OBSIDIAN_SHINE);
  paint(x + 7, y - 12, 2, 2, OBSIDIAN_SHINE);
  paint(x - 3, y - 31, 3, 1, OBSIDIAN_SHINE);
  nether.portal = { x: x - 6, y: y - 28, width: 12, height: 24 };
}
