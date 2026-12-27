// The Leaderboard page, from Minecraft's own statistics files.
import { countOf, known, travel } from './player-records.mjs';

const TICKS_PER_HOUR = 72000;
const TICKS_PER_DAY = 24000;
const CM_PER_KM = 100000;
const CM_PER_METER = 100;
/** Damage is counted in tenths of half a heart. */
const DAMAGE_PER_HEART = 20;

const TOOLS = /(_sword|_pickaxe|_axe|_shovel|_hoe|bow|trident|shield|flint_and_steel|bucket|potion|fishing_rod|shears|ender_pearl|snowball|egg|firework|spyglass|elytra|totem|carrot_on_a_stick|brush|mace|_spawn_egg|bottle|book|map|compass|clock|lead|name_tag|saddle|bone_meal|wind_charge)$/;
const FOOD = /(apple|bread|beef|porkchop|chicken|mutton|rabbit|cod|salmon|potato|carrot|beetroot|melon_slice|cookie|pie|stew|soup|berries|kelp|honey_bottle|chorus_fruit|rotten_flesh|spider_eye|tropical_fish|pufferfish)$/;
const LOGS = /(_log|_stem|_wood|_hyphae)$/;
const ORES = /(_ore|ancient_debris)$/;

const DIAMONDS = ['diamond_ore', 'deepslate_diamond_ore'];
const IRON = ['iron_ore', 'deepslate_iron_ore'];
const STONE = ['stone', 'deepslate', 'cobblestone', 'netherrack', 'andesite', 'diorite', 'granite', 'tuff'];
const CROPS = [
  'wheat', 'carrots', 'potatoes', 'beetroots', 'nether_wart', 'melon', 'pumpkin',
  'sweet_berry_bush', 'cocoa', 'sugar_cane', 'cactus',
];
const UNDEAD = [
  'zombie', 'husk', 'drowned', 'zombie_villager', 'skeleton', 'stray', 'bogged',
  'wither_skeleton', 'phantom', 'zombified_piglin', 'zoglin',
];

export function boardPage(server, statistics) {
  return async () => {
    const level = await server.level();
    const names = new Map((await known(server)).map(player => [player.uuid, player.name]));
    const read = [...await statistics(level)]
      .filter(([, stats]) => stats)
      .map(([uuid, stats]) => ({ name: names.get(uuid) ?? uuid.slice(0, 8), ...playerBoard(stats) }));

    const players = read.map(({ name, board }) => ({ name, ...board }));
    const time = (await server.nbt(`${level}/level.dat`))?.Data?.Time;
    return { world: level, players, facts: worldFacts(read, players, time) };
  };
}

function worldFacts(read, players, time) {
  const all = key => tenth(players.reduce((total, player) => total + player[key], 0));
  return {
    worldDays: Number.isSafeInteger(time) ? Math.floor(time / TICKS_PER_DAY) : null,
    players: players.length,
    deaths: all('deaths'),
    blocksMined: read.reduce((total, one) => total + one.mined, 0),
    playHours: all('playHours'),
    travelKm: all('travelKm'),
    topKiller: topMob(read.map(one => one.killedBy)),
    mobKills: all('mobKills'),
    diamonds: all('diamonds'),
    itemsCrafted: all('itemsCrafted'),
    heartsLost: all('heartsLost'),
    mostHunted: topMob(read.map(one => one.killed)),
  };
}

function topMob(groups) {
  const totals = {};
  for (const [key, value] of groups.flatMap(Object.entries)) {
    const mob = key.split(':').at(-1);
    totals[mob] = (totals[mob] ?? 0) + countOf(value);
  }
  const [mob, count] = Object.entries(totals).sort((a, b) => b[1] - a[1])[0] ?? [];
  return count ? { mob: mob.replaceAll('_', ' '), count } : null;
}

/** One player's numbers, and the groups the world's facts are made from. */
export function playerBoard(stats) {
  const [mined, killedBy, killed] = ['mined', 'killed_by', 'killed'].map(name => groupOf(stats, name));
  const board = {
    ...timesAndTravel(groupOf(stats, 'custom')),
    ...fights(groupOf(stats, 'custom'), killedBy, killed),
    ...blocksAndItems(stats, mined),
  };
  return { mined: total(mined), killedBy, killed, board };
}

function groupOf(stats, name) {
  const group = stats['minecraft:' + name];
  const isGroup = group && typeof group === 'object' && !Array.isArray(group);
  return isGroup ? group : {};
}

function timesAndTravel(custom) {
  const count = key => countOf(custom['minecraft:' + key]);
  const hours = key => tenth(count(key) / TICKS_PER_HOUR);
  const km = way => tenth(count(`${way}_one_cm`) / CM_PER_KM);
  const meters = way => Math.round(count(`${way}_one_cm`) / CM_PER_METER);
  return {
    playHours: hours(count('play_time') ? 'play_time' : 'play_one_minute'),
    hoursAwake: hours('time_since_rest'),
    hoursAlive: hours('time_since_death'),
    gamesLeft: count('leave_game'),
    travelKm: tenth(travel(count) / CM_PER_KM),
    elytraKm: km('aviate'),
    sprintKm: km('sprint'),
    swimKm: km('swim'),
    boatKm: km('boat'),
    horseKm: km('horse'),
    pigKm: km('pig'),
    fallMeters: meters('fall'),
    climbMeters: meters('climb'),
    sneakMeters: meters('crouch'),
    jumps: count('jump'),
    sleeps: count('sleep_in_bed'),
    trades: count('traded_with_villager'),
    fishCaught: count('fish_caught'),
    animalsBred: count('animals_bred'),
    raidsWon: count('raid_win'),
    enchants: count('enchant_item'),
    bellsRung: count('bell_ring'),
    cakeSlices: count('eat_cake_slice'),
    chestsOpened: count('open_chest') + count('open_barrel') + count('open_shulker_box'),
  };
}

function fights(custom, killedBy, killed) {
  const count = key => countOf(custom['minecraft:' + key]);
  const hearts = key => Math.round(count(key) / DAMAGE_PER_HEART);
  return {
    deaths: count('deaths'),
    mobKills: count('mob_kills'),
    playerKills: count('player_kills'),
    heartsLost: hearts('damage_taken'),
    heartsDealt: hearts('damage_dealt'),
    heartsBlocked: hearts('damage_blocked_by_shield'),
    creeperDeaths: sumOf(killedBy, ['creeper']),
    undeadKills: sumOf(killed, UNDEAD),
    spiderKills: sumOf(killed, ['spider', 'cave_spider']),
    blazeKills: sumOf(killed, ['blaze']),
    endermanKills: sumOf(killed, ['enderman']),
    dragonKills: sumOf(killed, ['ender_dragon']),
  };
}

function blocksAndItems(stats, mined) {
  const used = groupOf(stats, 'used');
  const cakeSlices = countOf(groupOf(stats, 'custom')['minecraft:eat_cake_slice']);
  return {
    diamonds: sumOf(mined, DIAMONDS),
    ironMined: sumOf(mined, IRON),
    debris: sumOf(mined, ['ancient_debris']),
    netherrackDug: sumOf(mined, ['netherrack']),
    stoneDug: sumOf(mined, STONE),
    cropsHarvested: sumOf(mined, CROPS),
    logsChopped: total(mined, key => LOGS.test(key)),
    oresMined: total(mined, key => ORES.test(key)),
    blockKinds: Object.values(mined).filter(countOf).length,
    blocksPlaced: total(used, key => !TOOLS.test(key) && !FOOD.test(key)),
    foodEaten: total(used, key => FOOD.test(key)) + cakeSlices,
    itemsCrafted: total(groupOf(stats, 'crafted')),
    itemsDropped: total(groupOf(stats, 'dropped')),
    toolsBroken: total(groupOf(stats, 'broken')),
  };
}

function total(group, isWanted = () => true) {
  return Object.entries(group).reduce((sum, [key, value]) => sum + (isWanted(key) ? countOf(value) : 0), 0);
}

function sumOf(group, names) {
  return names.reduce((sum, name) => sum + countOf(group['minecraft:' + name]), 0);
}

function tenth(value) {
  return Math.round(value * 10) / 10;
}
