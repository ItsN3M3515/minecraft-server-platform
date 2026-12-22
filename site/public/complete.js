// Tab completion for the owner console. It only suggests
// text; the server still checks every command. P = a player name, R = a game rule.
const P = 'player', R = 'rule';
const GM = ['survival', 'creative', 'adventure', 'spectator'];
const ON_OFF = ['true', 'false'];
const byFirst = map => words => map[words[1]] || [];
// Common vanilla identifiers. Match individual words as well as full IDs.
const ITEMS = [
  ...['wooden','stone','copper','iron','golden','diamond','netherite'].flatMap(m =>
    ['sword','axe','pickaxe','hoe','shovel','spear'].map(t => m + '_' + t)),
  ...['leather','chainmail','copper','iron','golden','diamond','netherite'].flatMap(m =>
    ['helmet','chestplate','leggings','boots'].map(t => m + '_' + t)),
  ...'stone dirt grass_block oak_log oak_planks cobblestone torch chest crafting_table furnace obsidian tnt bedrock barrier command_block diamond emerald gold_ingot iron_ingot netherite_ingot copper_ingot redstone coal lapis_lazuli stick book enchanted_book apple golden_apple enchanted_golden_apple bread cooked_beef carrot golden_carrot potion splash_potion elytra firework_rocket ender_pearl ender_eye totem_of_undying shield bow crossbow arrow trident mace fishing_rod water_bucket bucket saddle name_tag shulker_box experience_bottle'.split(' ')
];
const EFFECTS = 'speed slowness haste mining_fatigue strength instant_health instant_damage jump_boost regeneration resistance fire_resistance water_breathing invisibility night_vision weakness poison slow_falling saturation luck'.split(' ');
export const COMMANDS = Object.freeze({
  advancement: [['grant', 'revoke'], P, ['everything', 'only', 'from', 'through', 'until']], attribute: [P], ban: [P], 'ban-ip': [P], banlist: [['players', 'ips']],
  bossbar: [['add', 'get', 'list', 'remove', 'set']], clear: [P, ITEMS], clone: [], damage: [P], data: [['get', 'merge', 'modify', 'remove']], datapack: [['enable', 'disable', 'list']],
  debug: [['start', 'stop', 'function']], defaultgamemode: [GM], deop: [P], difficulty: [['peaceful', 'easy', 'normal', 'hard']], effect: [['give', 'clear'], P, EFFECTS],
  enchant: [P, 'sharpness protection unbreaking fortune mending efficiency silk_touch feather_falling power infinity looting sweeping_edge'.split(' ')], execute: [['align', 'anchored', 'as', 'at', 'facing', 'if', 'in', 'on', 'positioned', 'rotated', 'run', 'store', 'summon', 'unless']],
  experience: [['add', 'set', 'query'], P, ['levels', 'points']], fill: [], fillbiome: [], forceload: [['add', 'remove', 'query']], function: [],
  gamemode: [GM, P], gamerule: [R, 'rule-value'], give: [P, ITEMS], help: [], item: [['modify', 'replace']], jfr: [['start', 'stop']], kick: [P], kill: [P],
  list: [['uuids']], locate: [['structure', 'biome', 'poi']], loot: [['give', 'insert', 'replace', 'spawn']], me: [], msg: [P], op: [P], pardon: [P], 'pardon-ip': [],
  particle: [], perf: [['start', 'stop']], place: [['feature', 'jigsaw', 'structure', 'template']], playsound: [], random: [['value', 'roll', 'reset']], recipe: [['give', 'take'], P, ['*']],
  reload: [], ride: [P, ['mount', 'dismount']], rotate: [P], 'save-all': [['flush']], 'save-off': [], 'save-on': [], say: [], schedule: [['function', 'clear']],
  scoreboard: [['objectives', 'players']], seed: [], setblock: [], setworldspawn: [], spawnpoint: [P], spectate: [], spreadplayers: [], stop: [], stopsound: [P], summon: [],
  tag: [P, ['add', 'list', 'remove']], team: [['add', 'empty', 'join', 'leave', 'list', 'modify', 'remove']], teammsg: [], teleport: [P, P], tell: [P], tellraw: [P],
  tick: [['query', 'rate', 'freeze', 'unfreeze', 'step', 'sprint']],
  time: [['set', 'add', 'query'], byFirst({ set: ['day', 'noon', 'night', 'midnight'], query: ['daytime', 'gametime', 'day'] })], title: [P, ['title', 'subtitle', 'actionbar', 'clear', 'reset', 'times']],
  tm: [], tp: [P, P], transfer: [], trigger: [], w: [P], weather: [['clear', 'rain', 'thunder']],
  whitelist: [['on', 'off', 'add', 'remove', 'list', 'reload'], byFirst({ add: P, remove: P })],
  worldborder: [['add', 'center', 'damage', 'get', 'set', 'warning']], xp: [['add', 'set', 'query'], P, ['levels', 'points']],
  // Mods on this server.
  spark: [['profiler', 'health', 'tps', 'ping', 'healthreport', 'heapsummary', 'heapdump', 'gc', 'gcmonitor', 'tickmonitor']],
  chunky: [['start', 'pause', 'continue', 'cancel', 'confirm', 'progress', 'radius', 'center', 'world', 'shape', 'spawn', 'worldborder', 'silent', 'quiet']],
  bluemap: [['reload', 'render', 'update', 'purge', 'freeze', 'unfreeze', 'maps', 'storages', 'status', 'help']],
});
const SELECTORS = ['@a', '@p', '@r', '@s'];

// text: what is typed, without or with a leading "/". ctx.players: names; ctx.rules:
// [{name, type}]. Returns the part before the word being completed and the matches.
// Walk literals and ordinary single-word arguments from the server data report.
// Coordinates, redirects and complex expressions still use the hand-written hints.
function reported(words, catalog, ctx) {
  let node = catalog.commands;
  for (const word of words.slice(0,-1)) {
    const key = word.toLowerCase().replace(/^minecraft:/, '');
    const next = Object.hasOwn(node,key) ? key : Object.keys(node).find(k => k.startsWith(':'));
    if (!next) return [];
    node = node[next];
  }
  const keys = Object.keys(node);
  const values = { ':entity': [...(ctx.players || []), ...SELECTORS], ':item_stack': catalog.items,
    ':item_predicate': catalog.items, ':item': catalog.items, ':enchantment': catalog.enchantments,
    ':entity_type': catalog.entities, ':mob_effect': catalog.effects, ':block_state': catalog.blocks,
    ':block_predicate': catalog.blocks, ':bool': ON_OFF };
  return [...new Set(keys.flatMap(k => k.startsWith(':') ? values[k] || [] : [k]))];
}
export function complete(text, ctx = {}) {
  const slash = text.startsWith('/') ? '/' : '';
  const words = text.slice(slash.length).split(/ +/);
  const at = words.length - 1, current = words[at];
  let options;
  if (at === 0) options = Object.keys(COMMANDS);
  else {
    let arg = COMMANDS[words[0].toLowerCase()]?.[at - 1];
    if (typeof arg === 'function') arg = arg(words);
    if (arg === P) options = [...new Set([...(ctx.players || []).filter(n => typeof n === 'string'), ...SELECTORS])];
    else if (arg === R) options = (ctx.rules || []).map(r => r.name);
    else if (arg === 'rule-value') { const rule = (ctx.rules || []).find(r => r.name === words[1].replace(/^minecraft:/, '')); options = rule?.type === 'bool' ? ON_OFF : []; }
    else options = Array.isArray(arg) ? arg : [];
  }
  const fromServer = ctx.catalog && reported(words, ctx.catalog, ctx);
  if (fromServer?.length) options = at === 0 && !ctx.catalog.live ? [...new Set([...fromServer, 'spark', 'chunky', 'bluemap'])] : fromServer;
  const low = current.toLowerCase().replace(/^minecraft:/, '');
  const matches = options.filter(o => o.toLowerCase().startsWith(low) || ((options === ITEMS || (at > 0 && fromServer?.length)) && (o.includes('_' + low) || o.includes(':' + low)))).sort((a, b) => a.localeCompare(b));
  return { before: slash + words.slice(0, at).map(w => w + ' ').join(''), current, matches, needsRules: [R, 'rule-value'].includes(COMMANDS[words[0].toLowerCase()]?.[at - 1]) };
}
// Longest start shared by every match, ignoring case.
export function commonStart(list) {
  if (!list.length) return '';
  let out = list[0];
  for (const item of list) while (!item.toLowerCase().startsWith(out.toLowerCase())) out = out.slice(0, -1);
  return out;
}

// Inline suggestion, Copilot style: while typing, guess the
// rest. A command sent before wins; otherwise the most likely word, ranked by how often
// owners use it, online players first. `fill` is real text Tab accepts; `hint` only
// shows what comes next (<mode> [player]) and is never inserted.
const COMMON = ['gamemode', 'tp', 'give', 'time', 'weather', 'gamerule', 'say', 'list', 'kick', 'whitelist', 'op', 'effect', 'kill', 'difficulty', 'msg',
  'spark', 'chunky', 'save-all', 'stop', 'ban', 'teleport', 'xp', 'summon', 'locate', 'clear', 'enchant', 'spawnpoint', 'seed', 'help'];
const USAGE = {
  gamemode: '<mode> [player]', gamerule: '<rule> [value]', tp: '<player> <target>', teleport: '<player> <target>', give: '<player> <item> [count]',
  time: '<set|add|query> <value>', weather: '<clear|rain|thunder> [duration]', say: '<message>', msg: '<player> <message>', tell: '<player> <message>',
  w: '<player> <message>', kick: '<player> [reason]', ban: '<player> [reason]', pardon: '<player>', op: '<player>', deop: '<player>',
  whitelist: '<on|off|add|remove|list|reload> [player]', effect: '<give|clear> <player> [effect]', kill: '[target]', clear: '[player] [item]',
  difficulty: '<peaceful|easy|normal|hard>', xp: '<add|set|query> <player> <amount>', experience: '<add|set|query> <player> <amount>',
  summon: '<entity> [x y z]', locate: '<structure|biome|poi> <name>', enchant: '<player> <enchantment> [level]', spawnpoint: '[player] [x y z]',
  'save-all': '[flush]', spark: '<profiler|health|tps|…>', chunky: '<start|pause|continue|…>',
};
function usage(cmd) {
  if (USAGE[cmd]) return USAGE[cmd].split(' ');
  return (COMMANDS[cmd] || []).map(a => a === P ? '<player>' : a === R ? '<rule>' : Array.isArray(a) ? `<${a.slice(0, 3).join('|')}${a.length > 3 ? '|…' : ''}>` : '<…>');
}
// ctx: { players, online, rules, history (newest last) }. Returns null or { fill, hint, accept }:
// fill is drawn after the cursor, accept is the whole box after Tab (the word's real case).
export function suggest(text, ctx = {}) {
  if (typeof text !== 'string' || !text.trim() || text.length > 256) return null;
  const low = text.toLowerCase();
  if (text.replace(/^\//, '').length >= 2) {
    const past = [...(ctx.history || [])].reverse().find(h => typeof h === 'string' && h.length > text.length && h.toLowerCase().startsWith(low));
    if (past) return { fill: past.slice(text.length), hint: '', accept: past };
  }
  const found = complete(text, ctx), words = text.replace(/^\//, '').split(' '), at = words.length - 1, cmd = words[0].toLowerCase();
  const after = (n, name = cmd) => usage(name).slice(n).join(' ');
  if (!found.current) return at === 0 ? null : { fill: '', hint: after(at - 1), accept: null };
  const online = new Set((ctx.online || []).map(n => String(n).toLowerCase()));
  const rank = m => at === 0 ? (COMMON.includes(m) ? COMMON.indexOf(m) : 100) : online.has(m.toLowerCase()) ? 0 : m.startsWith('@') ? 2 : 1;
  const best = [...found.matches].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))[0];
  if (!best) return null;
  const next = at === 0 ? after(0, best) : after(at);
  if (!best.toLowerCase().startsWith(found.current.replace(/^minecraft:/i, '').toLowerCase()))
    return { fill: '', hint: ' [Tab]', accept: null };
  return { fill: best.slice(found.current.replace(/^minecraft:/i, '').length), hint: next ? ' ' + next : '', accept: found.before + best + ' ' };
}
