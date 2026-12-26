// The leaderboards: what each one counts, which six show today, and who is ahead.

const BOARDS_A_DAY = 6;

// Classics, odd ones, mining and building, and extras.
// About 50 boards. Empty ones stay: being first is part of the fun.
// New boards go at the end: the daily shuffle follows this order.
export const BOARDS = [
  ['Classics', 'deaths', 'Most deaths', 'deaths'],
  ['Classics', 'playHours', 'Most time played', 'h'],
  ['Classics', 'mobKills', 'Most mobs killed', 'mobs'],
  ['Classics', 'travelKm', 'Farthest travelled', 'km'],
  ['Classics', 'jumps', 'Most jumps', 'jumps'],
  ['Odd ones', 'fallMeters', 'Fell the farthest', 'm'],
  ['Odd ones', 'creeperDeaths', 'Blown up by creepers', 'times'],
  ['Odd ones', 'cakeSlices', 'Most cake eaten', 'slices'],
  ['Odd ones', 'trades', 'Most villager trades', 'trades'],
  ['Odd ones', 'sleeps', 'Most nights slept', 'nights'],
  ['Odd ones', 'itemsDropped', 'Most items dropped', 'items'],
  ['Mining and building', 'diamonds', 'Most diamonds mined', 'diamonds'],
  ['Mining and building', 'blocksPlaced', 'Most blocks placed', 'blocks'],
  ['Mining and building', 'stoneDug', 'Most stone dug', 'blocks'],
  ['Mining and building', 'toolsBroken', 'Most tools broken', 'tools'],
  ['Extras', 'fishCaught', 'Most fish caught', 'fish'],
  ['Extras', 'animalsBred', 'Most animals bred', 'animals'],
  ['Extras', 'heartsLost', 'Most hearts lost', 'hearts'],
  ['Extras', 'raidsWon', 'Most raids won', 'raids'],
  ['Extras', 'debris', 'Most ancient debris found', 'debris'],
  ['Odd ones', 'bellsRung', 'Most bells rung', 'rings'],
  ['Odd ones', 'gamesLeft', 'Most times logged off', 'times'],
  ['Odd ones', 'hoursAwake', 'Longest without sleeping', 'h'],
  ['Odd ones', 'hoursAlive', 'Longest alive right now', 'h'],
  ['Mining and building', 'oresMined', 'Most ores mined', 'ores'],
  ['Mining and building', 'ironMined', 'Most iron ore mined', 'ores'],
  ['Mining and building', 'netherrackDug', 'Most netherrack dug', 'blocks'],
  ['Mining and building', 'blockKinds', 'Most kinds of block mined', 'kinds'],
  ['Getting around', 'elytraKm', 'Farthest glided', 'km'],
  ['Getting around', 'sprintKm', 'Farthest sprinted', 'km'],
  ['Getting around', 'swimKm', 'Farthest swum', 'km'],
  ['Getting around', 'boatKm', 'Farthest by boat', 'km'],
  ['Getting around', 'horseKm', 'Farthest on horseback', 'km'],
  ['Getting around', 'pigKm', 'Farthest riding a pig', 'km'],
  ['Getting around', 'climbMeters', 'Most ladders and vines climbed', 'm'],
  ['Getting around', 'sneakMeters', 'Farthest sneaked', 'm'],
  ['Fighting', 'heartsDealt', 'Most damage dealt', 'hearts'],
  ['Fighting', 'heartsBlocked', 'Most blocked with a shield', 'hearts'],
  ['Fighting', 'playerKills', 'Most players defeated', 'players'],
  ['Fighting', 'undeadKills', 'Most undead slain', 'undead'],
  ['Fighting', 'spiderKills', 'Most spiders squashed', 'spiders'],
  ['Fighting', 'blazeKills', 'Most blazes put out', 'blazes'],
  ['Fighting', 'endermanKills', 'Most endermen killed', 'endermen'],
  ['Fighting', 'dragonKills', 'Dragon slayer', 'dragons'],
  ['Crafting and farming', 'itemsCrafted', 'Most items crafted', 'items'],
  ['Crafting and farming', 'cropsHarvested', 'Most crops harvested', 'crops'],
  ['Crafting and farming', 'logsChopped', 'Most logs chopped', 'logs'],
  ['Crafting and farming', 'foodEaten', 'Most food eaten', 'bites'],
  ['Crafting and farming', 'enchants', 'Most items enchanted', 'items'],
  ['Crafting and farming', 'chestsOpened', 'Most chests opened', 'chests'],
].map(([group, key, title, unit]) => ({ group, key, title, unit }));

/** The names of the groups, in the order they first appear. */
export const BOARD_GROUPS = [...new Set(BOARDS.map(board => board.group))];

/** Same six for everyone all day: a shuffle seeded with the date, boards with a winner first. */
export function dailyBoards(players) {
  const random = randomNumbers(seedFrom(today()));
  const shuffled = BOARDS
    .map(board => ({ board, place: random() }))
    .sort((one, other) => one.place - other.place)
    .map(({ board }) => board);

  const hasWinner = ({ key }) => players.some(player => Number(player[key]) > 0);
  const won = shuffled.filter(hasWinner);
  const empty = shuffled.filter(board => !hasWinner(board));
  return [...won, ...empty].slice(0, BOARDS_A_DAY);
}

/** The first three. Zero has no place on the podium. */
export function topThree(key, players) {
  return players
    .filter(player => Number(player[key]) > 0)
    .sort((one, other) => other[key] - one[key] || one.name.localeCompare(other.name))
    .slice(0, 3);
}

/** Everyone in the podium's order, with the players whose value is unknown last. */
export function ranked(key, players) {
  const valueOf = player => (isKnown(player[key]) ? player[key] : -1);
  return [...players].sort((one, other) => valueOf(other) - valueOf(one) || one.name.localeCompare(other.name));
}

export function isKnown(value) {
  return typeof value === 'number';
}

function today() {
  return new Intl.DateTimeFormat('en-CA').format(new Date());
}

// The FNV-1a hash of the text.
function seedFrom(text) {
  return [...text].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0, 2166136261);
}

// The mulberry32 generator: the same seed always gives the same numbers, which Math.random cannot do.
function randomNumbers(start) {
  let seed = start;
  return () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let mixed = seed;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
