// The Game rules page. The rules are read from the world's file and changed with a command.
import { Refused } from '../hosts/errors.mjs';
import { Byte } from './nbt.mjs';

export function gameRulePages(server) {
  return {
    gamerules: () => rulesPage(server),
    gamerule: request => changeRule(server, request),
  };
}

async function rulesPage(server) {
  const level = await server.level();
  const file = await server.exists(rulesFile(level));
  return {
    rules: await rulesOf(server, level),
    saved: file?.modified ? Math.floor(file.modified / 1000) : null,
    running: await server.running(),
  };
}

const rulesFile = level => `${level}/data/minecraft/game_rules.dat`;

async function rulesOf(server, level) {
  const rules = await savedRules(server, level);
  if (!rules) throw new Refused('GAMERULES_UNAVAILABLE');
  return rules;
}

/** Null when the world has no readable rules. */
export async function savedRules(server, level) {
  const values = (await server.nbt(rulesFile(level)))?.data;
  if (!values || typeof values !== 'object') return null;

  const rules = Object.entries(values).map(([key, value]) => readRule(key, value)).filter(Boolean);
  return rules.sort((a, b) => a.name < b.name ? -1 : 1);
}

function readRule(key, value) {
  const name = /^minecraft:([a-z0-9_]{1,64})$/.exec(key)?.[1];
  if (!name) return null;

  const isYesOrNo = value instanceof Byte && [0, 1].includes(value.value);
  if (isYesOrNo) return { name, type: 'bool', value: value.value === 1 };
  const isNumber = Number.isInteger(value) && Math.abs(value) <= 2 ** 31;
  return isNumber ? { name, type: 'int', value } : null;
}

async function changeRule(server, { name, value }) {
  const rules = await rulesOf(server, await server.level());
  const rule = rules.find(each => each.name === name);
  const wantedType = rule?.type === 'bool' ? 'boolean' : 'number';
  if (!rule || typeof value !== wantedType) throw new Refused('INVALID_GAMERULE');
  if (await server.state() !== 'online') throw new Refused('SERVER_STOPPED');

  const answer = new RegExp(`^Game rule (?:minecraft:)?${name} is (?:now|already) set to:? ${value}$`);
  if (!await server.confirmed(`gamerule minecraft:${name} ${value}`, answer)) throw new Refused('NOT_CONFIRMED');
  return { name, value, confirmed: true };
}
