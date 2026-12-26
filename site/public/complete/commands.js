// What the owner's console can complete without asking the server: every command, its arguments and its usage line.
// It only suggests text; the server still checks every command.

// Arguments whose words come from the page: a player name, a game rule, the value of that rule.
export const PLAYER = 'player';
export const RULE = 'rule';
export const RULE_VALUE = 'rule-value';

export const ON_OFF = ['true', 'false'];
export const SELECTORS = ['@a', '@p', '@r', '@s'];

const GAME_MODES = ['survival', 'creative', 'adventure', 'spectator'];

const TOOL_MATERIALS = ['wooden', 'stone', 'copper', 'iron', 'golden', 'diamond', 'netherite'];
const TOOLS = ['sword', 'axe', 'pickaxe', 'hoe', 'shovel', 'spear'];
const ARMOR_MATERIALS = ['leather', 'chainmail', 'copper', 'iron', 'golden', 'diamond', 'netherite'];
const ARMOR = ['helmet', 'chestplate', 'leggings', 'boots'];

// Common vanilla identifiers. Match individual words as well as full IDs.
export const ITEMS = [
  ...everyPair(TOOL_MATERIALS, TOOLS),
  ...everyPair(ARMOR_MATERIALS, ARMOR),
  'stone', 'dirt', 'grass_block', 'oak_log', 'oak_planks', 'cobblestone', 'torch', 'chest', 'crafting_table',
  'furnace', 'obsidian', 'tnt', 'bedrock', 'barrier', 'command_block', 'diamond', 'emerald', 'gold_ingot',
  'iron_ingot', 'netherite_ingot', 'copper_ingot', 'redstone', 'coal', 'lapis_lazuli', 'stick', 'book',
  'enchanted_book', 'apple', 'golden_apple', 'enchanted_golden_apple', 'bread', 'cooked_beef', 'carrot',
  'golden_carrot', 'potion', 'splash_potion', 'elytra', 'firework_rocket', 'ender_pearl', 'ender_eye',
  'totem_of_undying', 'shield', 'bow', 'crossbow', 'arrow', 'trident', 'mace', 'fishing_rod', 'water_bucket',
  'bucket', 'saddle', 'name_tag', 'shulker_box', 'experience_bottle',
];

const EFFECTS = [
  'speed', 'slowness', 'haste', 'mining_fatigue', 'strength', 'instant_health', 'instant_damage', 'jump_boost',
  'regeneration', 'resistance', 'fire_resistance', 'water_breathing', 'invisibility', 'night_vision', 'weakness',
  'poison', 'slow_falling', 'saturation', 'luck',
];

function everyPair(materials, things) {
  return materials.flatMap(material => things.map(thing => `${material}_${thing}`));
}

// An argument that depends on the word before it.
function byFirstWord(choices) {
  return words => choices[words[1]] || [];
}

// Per command, the words each argument can take, in order.
export const COMMANDS = Object.freeze({
  advancement: [['grant', 'revoke'], PLAYER, ['everything', 'only', 'from', 'through', 'until']],
  attribute: [PLAYER],
  ban: [PLAYER],
  'ban-ip': [PLAYER],
  banlist: [['players', 'ips']],
  bossbar: [['add', 'get', 'list', 'remove', 'set']],
  clear: [PLAYER, ITEMS],
  clone: [],
  damage: [PLAYER],
  data: [['get', 'merge', 'modify', 'remove']],
  datapack: [['enable', 'disable', 'list']],
  debug: [['start', 'stop', 'function']],
  defaultgamemode: [GAME_MODES],
  deop: [PLAYER],
  difficulty: [['peaceful', 'easy', 'normal', 'hard']],
  effect: [['give', 'clear'], PLAYER, EFFECTS],
  enchant: [PLAYER, [
    'sharpness', 'protection', 'unbreaking', 'fortune', 'mending', 'efficiency', 'silk_touch',
    'feather_falling', 'power', 'infinity', 'looting', 'sweeping_edge',
  ]],
  execute: [[
    'align', 'anchored', 'as', 'at', 'facing', 'if', 'in', 'on', 'positioned', 'rotated', 'run', 'store',
    'summon', 'unless',
  ]],
  experience: [['add', 'set', 'query'], PLAYER, ['levels', 'points']],
  fill: [],
  fillbiome: [],
  forceload: [['add', 'remove', 'query']],
  function: [],
  gamemode: [GAME_MODES, PLAYER],
  gamerule: [RULE, RULE_VALUE],
  give: [PLAYER, ITEMS],
  help: [],
  item: [['modify', 'replace']],
  jfr: [['start', 'stop']],
  kick: [PLAYER],
  kill: [PLAYER],
  list: [['uuids']],
  locate: [['structure', 'biome', 'poi']],
  loot: [['give', 'insert', 'replace', 'spawn']],
  me: [],
  msg: [PLAYER],
  op: [PLAYER],
  pardon: [PLAYER],
  'pardon-ip': [],
  particle: [],
  perf: [['start', 'stop']],
  place: [['feature', 'jigsaw', 'structure', 'template']],
  playsound: [],
  random: [['value', 'roll', 'reset']],
  recipe: [['give', 'take'], PLAYER, ['*']],
  reload: [],
  ride: [PLAYER, ['mount', 'dismount']],
  rotate: [PLAYER],
  'save-all': [['flush']],
  'save-off': [],
  'save-on': [],
  say: [],
  schedule: [['function', 'clear']],
  scoreboard: [['objectives', 'players']],
  seed: [],
  setblock: [],
  setworldspawn: [],
  spawnpoint: [PLAYER],
  spectate: [],
  spreadplayers: [],
  stop: [],
  stopsound: [PLAYER],
  summon: [],
  tag: [PLAYER, ['add', 'list', 'remove']],
  team: [['add', 'empty', 'join', 'leave', 'list', 'modify', 'remove']],
  teammsg: [],
  teleport: [PLAYER, PLAYER],
  tell: [PLAYER],
  tellraw: [PLAYER],
  tick: [['query', 'rate', 'freeze', 'unfreeze', 'step', 'sprint']],
  time: [['set', 'add', 'query'], byFirstWord({
    set: ['day', 'noon', 'night', 'midnight'],
    query: ['daytime', 'gametime', 'day'],
  })],
  title: [PLAYER, ['title', 'subtitle', 'actionbar', 'clear', 'reset', 'times']],
  tm: [],
  tp: [PLAYER, PLAYER],
  transfer: [],
  trigger: [],
  w: [PLAYER],
  weather: [['clear', 'rain', 'thunder']],
  whitelist: [['on', 'off', 'add', 'remove', 'list', 'reload'], byFirstWord({ add: PLAYER, remove: PLAYER })],
  worldborder: [['add', 'center', 'damage', 'get', 'set', 'warning']],
  xp: [['add', 'set', 'query'], PLAYER, ['levels', 'points']],
  // Mods on this server.
  spark: [[
    'profiler', 'health', 'tps', 'ping', 'healthreport', 'heapsummary', 'heapdump', 'gc', 'gcmonitor',
    'tickmonitor',
  ]],
  chunky: [[
    'start', 'pause', 'continue', 'cancel', 'confirm', 'progress', 'radius', 'center', 'world', 'shape',
    'spawn', 'worldborder', 'silent', 'quiet',
  ]],
  bluemap: [['reload', 'render', 'update', 'purge', 'freeze', 'unfreeze', 'maps', 'storages', 'status', 'help']],
});

// The commands owners use most, first the most used.
export const MOST_USED = [
  'gamemode', 'tp', 'give', 'time', 'weather', 'gamerule', 'say', 'list', 'kick', 'whitelist', 'op', 'effect',
  'kill', 'difficulty', 'msg', 'spark', 'chunky', 'save-all', 'stop', 'ban', 'teleport', 'xp', 'summon', 'locate',
  'clear', 'enchant', 'spawnpoint', 'seed', 'help',
];

// What follows each command, as shown to a person.
export const USAGE = {
  gamemode: '<mode> [player]',
  gamerule: '<rule> [value]',
  tp: '<player> <target>',
  teleport: '<player> <target>',
  give: '<player> <item> [count]',
  time: '<set|add|query> <value>',
  weather: '<clear|rain|thunder> [duration]',
  say: '<message>',
  msg: '<player> <message>',
  tell: '<player> <message>',
  w: '<player> <message>',
  kick: '<player> [reason]',
  ban: '<player> [reason]',
  pardon: '<player>',
  op: '<player>',
  deop: '<player>',
  whitelist: '<on|off|add|remove|list|reload> [player]',
  effect: '<give|clear> <player> [effect]',
  kill: '[target]',
  clear: '[player] [item]',
  difficulty: '<peaceful|easy|normal|hard>',
  xp: '<add|set|query> <player> <amount>',
  experience: '<add|set|query> <player> <amount>',
  summon: '<entity> [x y z]',
  locate: '<structure|biome|poi> <name>',
  enchant: '<player> <enchantment> [level]',
  spawnpoint: '[player] [x y z]',
  'save-all': '[flush]',
  spark: '<profiler|health|tps|…>',
  chunky: '<start|pause|continue|…>',
};
