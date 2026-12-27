// How Minecraft's own files are read and written: statistics of old worlds and server.properties.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playerBoard } from '../server/data/boards.mjs';
import { readProperties, setProperties } from '../server/data/properties.mjs';

const hoursPlayed = custom => playerBoard({ 'minecraft:custom': custom }).board.playHours;

test('hours played are counted on worlds from before 1.17 too', () => {
  assert.equal(hoursPlayed({ 'minecraft:play_one_minute': 144000 }), 2);
  assert.equal(hoursPlayed({ 'minecraft:play_time': 72000, 'minecraft:play_one_minute': 144000 }), 1);
});

test('the description of the server does not collect backslashes', () => {
  // Minecraft writes the file again at every start, with a backslash before : = # ! and \.
  const stored = 'motd=Hi\\: friends\\! \\u00A7a1\\\\2\\nSecond line\nlevel-seed=a\\\\b\n';
  const shown = 'Hi: friends! \u00a7a1\\2\\nSecond line';
  assert.deepEqual({ ...readProperties(stored) }, { motd: shown, 'level-seed': 'a\\b' });

  const saved = setProperties(stored, { motd: `${shown}!`, 'level-seed': 'a\\b' });
  assert.match(saved, /^motd=Hi: friends! \u00a7a1\\\\2\\nSecond line!$/m);
  assert.deepEqual({ ...readProperties(saved) }, { motd: `${shown}!`, 'level-seed': 'a\\b' });
});
