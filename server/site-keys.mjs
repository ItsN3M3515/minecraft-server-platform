// The website's own keys (keys.json in the private folder), made at the first start.
// Losing them logs everyone out and makes every password unusable, so a damaged file stops the start.
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { HOME } from './config.mjs';
import { readPrivate, save } from './private-files.mjs';

const NAMES = ['host', 'site', 'pepper'];

export async function siteKeys(home = HOME) {
  const file = path.join(home, 'keys.json');
  const saved = await readIfThere(file);
  if (saved && !areWhole(saved)) throw new Error(`${file} is damaged`);
  if (saved) return saved;

  const made = newKeys();
  await save(file, made);
  return made;
}

async function readIfThere(file) {
  try {
    return await readPrivate(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function areWhole(keys) {
  return NAMES.every(name => /^[0-9a-f]{64}$/.test(keys[name]));
}

export function newKeys() {
  return Object.fromEntries(NAMES.map(name => [name, randomBytes(32).toString('hex')]));
}
