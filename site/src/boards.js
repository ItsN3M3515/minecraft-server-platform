// The leaderboards. Keys match player_board() in server/data/boards.mjs.

/** [group, key, title, unit] */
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
  ['Odd ones', 'bellsRung', 'Most bells rung', 'rings'],
  ['Odd ones', 'gamesLeft', 'Most times logged off', 'times'],
  ['Odd ones', 'hoursAwake', 'Longest without sleeping', 'h'],
  ['Odd ones', 'hoursAlive', 'Longest alive right now', 'h'],

  ['Mining and building', 'diamonds', 'Most diamonds mined', 'diamonds'],
  ['Mining and building', 'blocksPlaced', 'Most blocks placed', 'blocks'],
  ['Mining and building', 'stoneDug', 'Most stone dug', 'blocks'],
  ['Mining and building', 'toolsBroken', 'Most tools broken', 'tools'],
  ['Mining and building', 'oresMined', 'Most ores mined', 'ores'],
  ['Mining and building', 'ironMined', 'Most iron ore mined', 'ores'],
  ['Mining and building', 'netherrackDug', 'Most netherrack dug', 'blocks'],
  ['Mining and building', 'blockKinds', 'Most kinds of block mined', 'kinds'],
  ['Mining and building', 'debris', 'Most ancient debris found', 'debris'],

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
  ['Fighting', 'heartsLost', 'Most hearts lost', 'hearts'],
  ['Fighting', 'raidsWon', 'Most raids won', 'raids'],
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
  ['Crafting and farming', 'fishCaught', 'Most fish caught', 'fish'],
  ['Crafting and farming', 'animalsBred', 'Most animals bred', 'animals'],
];

/** Best three above zero; equal scores share a place. */
export function podium(players, key) {
  const scored = players.filter(player => player[key] > 0);
  const sorted = scored.sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name));
  return sorted.slice(0, 3).map(player => {
    const better = sorted.filter(other => other[key] > player[key]).length;
    return { place: 1 + better, name: player.name, value: player[key] };
  });
}
