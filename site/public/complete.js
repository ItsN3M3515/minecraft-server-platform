// Tab completion and inline suggestions for the owner console.
// It only suggests text; the server still checks every command.
import {
  COMMANDS, ITEMS, MOST_USED, ON_OFF, PLAYER, RULE, RULE_VALUE, SELECTORS, USAGE,
} from './complete/commands.js';

export { COMMANDS };

const MOD_COMMANDS = ['spark', 'chunky', 'bluemap'];
const LONGEST_COMMAND = 256;
const SHORTEST_HISTORY_MATCH = 2;
const CHOICES_SHOWN = 3;
const NOT_COMMON = 100;

// text: what is typed, without or with a leading "/". ctx.players: names; ctx.rules:
// [{name, type}]. Returns the part before the word being completed and the matches.
export function complete(text, ctx = {}) {
  const slash = text.startsWith('/') ? '/' : '';
  const words = text.slice(slash.length).split(/ +/);
  const position = words.length - 1;
  const current = words[position];

  const { options, matchesInside } = optionsFor(words, ctx);
  const typed = withoutNamespace(current.toLowerCase());
  const fits = option => option.toLowerCase().startsWith(typed)
    || (matchesInside && (option.includes(`_${typed}`) || option.includes(`:${typed}`)));

  return {
    before: slash + words.slice(0, position).map(word => `${word} `).join(''),
    current,
    matches: options.filter(fits).sort((a, b) => a.localeCompare(b)),
    needsRules: [RULE, RULE_VALUE].includes(argumentAt(words)),
  };
}

// The words that could go here. matchesInside: "sword" also finds "diamond_sword".
function optionsFor(words, ctx) {
  const isCommandName = words.length === 1;
  const known = isCommandName ? Object.keys(COMMANDS) : knownOptions(words, ctx);
  const reported = ctx.catalog ? reportedOptions(words, ctx) : [];
  if (!reported.length) return { options: known, matchesInside: known === ITEMS };

  // A saved list comes from plain Minecraft, so it lacks the commands of this server's mods.
  const lacksMods = isCommandName && !ctx.catalog.live;
  return {
    options: lacksMods ? unique([...reported, ...MOD_COMMANDS]) : reported,
    matchesInside: !isCommandName,
  };
}

function knownOptions(words, ctx) {
  let argument = argumentAt(words);
  if (typeof argument === 'function') argument = argument(words);

  if (argument === PLAYER) return unique([...playerNames(ctx), ...SELECTORS]);
  if (argument === RULE) return (ctx.rules || []).map(rule => rule.name);
  if (argument === RULE_VALUE) return valuesOfRule(words[1], ctx);
  return Array.isArray(argument) ? argument : [];
}

function argumentAt(words) {
  return argumentsOf(words[0].toLowerCase())[words.length - 2];
}

// Any word can be typed, also one that every object has, such as "constructor".
function argumentsOf(command) {
  return Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : [];
}

function playerNames(ctx) {
  return (ctx.players || []).filter(name => typeof name === 'string');
}

function valuesOfRule(typedName, ctx) {
  const name = withoutNamespace(typedName);
  const rule = (ctx.rules || []).find(candidate => candidate.name === name);
  return rule?.type === 'bool' ? ON_OFF : [];
}

// Walk literals and ordinary single-word arguments from the server data report.
// Coordinates, redirects and complex expressions still use the hand-written hints.
function reportedOptions(words, { catalog, players }) {
  let node = catalog.commands;
  for (const word of words.slice(0, -1)) {
    const literal = withoutNamespace(word.toLowerCase());
    const next = Object.hasOwn(node, literal) ? literal : Object.keys(node).find(isArgument);
    if (!next) return [];
    node = node[next];
  }

  const values = reportedValues(catalog, players);
  return unique(Object.keys(node).flatMap(key => isArgument(key) ? values[key] || [] : [key]));
}

function isArgument(key) {
  return key.startsWith(':');
}

function reportedValues(catalog, players) {
  return {
    ':entity': [...(players || []), ...SELECTORS],
    ':item_stack': catalog.items,
    ':item_predicate': catalog.items,
    ':item': catalog.items,
    ':enchantment': catalog.enchantments,
    ':entity_type': catalog.entities,
    ':mob_effect': catalog.effects,
    ':block_state': catalog.blocks,
    ':block_predicate': catalog.blocks,
    ':bool': ON_OFF,
  };
}

function withoutNamespace(word) {
  return word.replace(/^minecraft:/, '');
}

function unique(list) {
  return [...new Set(list)];
}

// Longest start shared by every match, ignoring case.
export function commonStart(list) {
  if (!list.length) return '';
  let shared = list[0];
  for (const item of list) {
    while (!item.toLowerCase().startsWith(shared.toLowerCase())) shared = shared.slice(0, -1);
  }
  return shared;
}

// Inline suggestion, Copilot style: while typing, guess the
// rest. A command sent before wins; otherwise the most likely word, ranked by how often
// owners use it, online players first.
//
// ctx: { players, online, rules, history (newest last) }. Returns null or { fill, hint, accept }:
// fill is real text drawn after the cursor, accept is the whole box after Tab (the word's real
// case). hint only shows what comes next (<mode> [player]) and is never inserted.
export function suggest(text, ctx = {}) {
  if (typeof text !== 'string' || !text.trim() || text.length > LONGEST_COMMAND) return null;

  const sentBefore = lastSentLike(text, ctx.history);
  if (sentBefore) return { fill: sentBefore.slice(text.length), hint: '', accept: sentBefore };

  const found = complete(text, ctx);
  const words = withoutSlash(text).split(' ');
  const command = words[0].toLowerCase();
  const position = words.length - 1;
  const isCommandName = position === 0;
  if (!found.current) return isCommandName ? null : onlyHint(usageFrom(command, position - 1));

  const best = isCommandName ? mostUsed(found.matches) : likeliest(found.matches, ctx.online);
  if (!best) return null;

  const next = isCommandName ? usageFrom(best, 0) : usageFrom(command, position);
  const typed = found.current.replace(/^minecraft:/i, '');
  if (!best.toLowerCase().startsWith(typed.toLowerCase())) return onlyHint(' [Tab]');
  return {
    fill: best.slice(typed.length),
    hint: next ? ` ${next}` : '',
    accept: `${found.before}${best} `,
  };
}

function lastSentLike(text, history) {
  if (withoutSlash(text).length < SHORTEST_HISTORY_MATCH) return undefined;
  const typed = text.toLowerCase();
  return [...(history || [])].reverse().find(sent => {
    return typeof sent === 'string' && sent.length > text.length && sent.toLowerCase().startsWith(typed);
  });
}

function withoutSlash(text) {
  return text.replace(/^\//, '');
}

function onlyHint(hint) {
  return { fill: '', hint, accept: null };
}

function mostUsed(commands) {
  return firstByRank(commands, name => MOST_USED.includes(name) ? MOST_USED.indexOf(name) : NOT_COMMON);
}

function likeliest(matches, onlinePlayers) {
  const online = new Set((onlinePlayers || []).map(name => String(name).toLowerCase()));
  return firstByRank(matches, match => {
    if (online.has(match.toLowerCase())) return 0;
    return match.startsWith('@') ? 2 : 1;
  });
}

function firstByRank(list, rank) {
  return [...list].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))[0];
}

function usageFrom(command, position) {
  return usage(command).slice(position).join(' ');
}

function usage(command) {
  if (Object.hasOwn(USAGE, command)) return USAGE[command].split(' ');
  return argumentsOf(command).map(usageOf);
}

function usageOf(argument) {
  if (argument === PLAYER) return '<player>';
  if (argument === RULE) return '<rule>';
  if (!Array.isArray(argument)) return '<…>';
  const more = argument.length > CHOICES_SHOWN ? '|…' : '';
  return `<${argument.slice(0, CHOICES_SHOWN).join('|')}${more}>`;
}
