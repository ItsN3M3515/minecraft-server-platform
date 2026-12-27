// A pretend server folder with a small world, for the tests.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

export const ANNA = '11111111-2222-3333-4444-555555555555';

const TICKS_PER_DAY = 24000;
const REGION_SIZE = 1_500_000;
// Too long for the usual place in an archive, so it is written down the longer way.
const LONG_FILE_NAME = 'a file with quite a long name so that the archive needs the longer way of writing names down.mca';

const PROPERTIES = [
  '#Minecraft server properties',
  'level-name=world',
  'motd=Hello',
  'max-players=20',
  'white-list=false',
  'rcon.password=very-secret',
  'difficulty=easy',
  'gamemode=survival',
  'hardcore=false',
  'level-seed=',
  '',
].join('\n');

const ANNAS_STATISTICS = {
  'minecraft:custom': { 'minecraft:deaths': 4, 'minecraft:play_time': 144000, 'minecraft:jump': 9 },
  'minecraft:mined': { 'minecraft:diamond_ore': 5 },
  'minecraft:killed_by': { 'minecraft:creeper': 3 },
};

export function makeServer(folder) {
  for (const name of ['logs', 'mods', '.fabric', 'config']) mkdirSync(path.join(folder, name), { recursive: true });
  makeWorld(folder, 'world');

  const files = {
    'server.properties': PROPERTIES,
    'usercache.json': JSON.stringify([{ name: 'Anna', uuid: ANNA, expiresOn: '2026-12-31 10:00:00 +0000' }]),
    'whitelist.json': '[]',
    'ops.json': '[]',
    'banned-players.json': '[]',
    'banned-ips.json': '[]',
    'mods/example-1.0.jar': 'not a real jar',
    'config/example.json': '{"a":1}',
    'logs/latest.log': '',
  };
  for (const [name, content] of Object.entries(files)) writeFileSync(path.join(folder, name), content);
}

export function makeWorld(folder, level, days = 3) {
  const inWorld = (...names) => path.join(folder, level, ...names);
  for (const name of ['data/minecraft', 'stats', 'region']) mkdirSync(inWorld(name), { recursive: true });

  const levelData = { Data: { Time: days * TICKS_PER_DAY, Version: { Name: '1.21.4' } } };
  const rules = { data: { 'minecraft:keep_inventory': false, 'minecraft:random_tick_speed': 3 } };
  writeFileSync(inWorld('level.dat'), nbtFile(levelData));
  writeFileSync(inWorld('data/minecraft/game_rules.dat'), nbtFile(rules));
  writeFileSync(inWorld('stats', `${ANNA}.json`), JSON.stringify({ stats: ANNAS_STATISTICS }));
  writeFileSync(inWorld('region', 'r.0.0.mca'), Buffer.alloc(REGION_SIZE, 7));
  writeFileSync(inWorld('region', LONG_FILE_NAME), 'long');
  writeFileSync(inWorld('session.lock'), 'x');
}

// ---- Minecraft's data format, written

const TAG = { end: 0, byte: 1, int: 3, string: 8, compound: 10 };

function nbtFile(values) {
  return gzipSync(Buffer.concat([Buffer.from([TAG.compound]), nbtText(''), nbtCompound(values)]));
}

function nbtCompound(values) {
  const entries = Object.entries(values).map(([name, value]) => nbtEntry(name, value));
  return Buffer.concat([...entries, Buffer.from([TAG.end])]);
}

function nbtEntry(name, value) {
  const [tag, content] = nbtValue(value);
  return Buffer.concat([Buffer.from([tag]), nbtText(name), content]);
}

function nbtValue(value) {
  if (typeof value === 'boolean') return [TAG.byte, Buffer.from([Number(value)])];
  if (typeof value === 'string') return [TAG.string, nbtText(value)];
  if (typeof value === 'object') return [TAG.compound, nbtCompound(value)];

  const number = Buffer.alloc(4);
  number.writeInt32BE(value);
  return [TAG.int, number];
}

function nbtText(text) {
  const content = Buffer.from(text);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(content.length);
  return Buffer.concat([length, content]);
}
