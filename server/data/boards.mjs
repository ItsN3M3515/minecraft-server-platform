// The leaderboard's numbers, from Minecraft's own statistics files.
import { known } from './players.mjs';

const TRAVEL = ['walk', 'sprint', 'swim', 'fly', 'boat', 'horse', 'aviate', 'minecart', 'walk_on_water', 'walk_under_water', 'crouch', 'climb'].map(k => k + '_one_cm');
export const travel = n => TRAVEL.reduce((sum, k) => sum + n(k), 0);
export const statsFolders = level => [`${level}/players/stats`, `${level}/stats`];
const TOOLS = /(_sword|_pickaxe|_axe|_shovel|_hoe|bow|trident|shield|flint_and_steel|bucket|potion|fishing_rod|shears|ender_pearl|snowball|egg|firework|spyglass|elytra|totem|carrot_on_a_stick|brush|mace|_spawn_egg|bottle|book|map|compass|clock|lead|name_tag|saddle|bone_meal|wind_charge)$/;
const LOGS = /(_log|_stem|_wood|_hyphae)$/, ORES = /(_ore|ancient_debris)$/;
const FOOD = /(apple|bread|beef|porkchop|chicken|mutton|rabbit|cod|salmon|potato|carrot|beetroot|melon_slice|cookie|pie|stew|soup|berries|kelp|honey_bottle|chorus_fruit|rotten_flesh|spider_eye|tropical_fish|pufferfish)$/;
const num = v => Number.isSafeInteger(v) && v > 0 ? v : 0;   // a damaged number counts as nothing
const tenth = v => Math.round(v * 10) / 10;

export function playerBoard(stats) {
  const group = k => { const g = stats['minecraft:' + k]; return g && typeof g === 'object' && !Array.isArray(g) ? g : {}; };
  const [custom, mined, used, killedBy, killed, crafted] = ['custom', 'mined', 'used', 'killed_by', 'killed', 'crafted'].map(group);
  const c = k => num(custom['minecraft:' + k]), km = k => tenth(c(k) / 100000);
  const total = (g, match = () => true) => Object.entries(g).reduce((n, [k, v]) => n + (match(k) ? num(v) : 0), 0);
  const some = (g, ...names) => names.reduce((n, k) => n + num(g['minecraft:' + k]), 0);
  return { mined: total(mined), killedBy, killed, board: {
    deaths: c('deaths'), playHours: tenth((c('play_time') || c('play_one_minute')) / 72000), mobKills: c('mob_kills'), travelKm: tenth(travel(c) / 100000), jumps: c('jump'),
    fallMeters: Math.round(c('fall_one_cm') / 100), creeperDeaths: some(killedBy, 'creeper'), cakeSlices: c('eat_cake_slice'),
    trades: c('traded_with_villager'), sleeps: c('sleep_in_bed'), itemsDropped: total(group('dropped')),
    diamonds: some(mined, 'diamond_ore', 'deepslate_diamond_ore'), blocksPlaced: total(used, k => !TOOLS.test(k) && !FOOD.test(k)),
    stoneDug: some(mined, 'stone', 'deepslate', 'cobblestone', 'netherrack', 'andesite', 'diorite', 'granite', 'tuff'), toolsBroken: total(group('broken')),
    fishCaught: c('fish_caught'), animalsBred: c('animals_bred'), heartsLost: Math.round(c('damage_taken') / 20), raidsWon: c('raid_win'), debris: some(mined, 'ancient_debris'),
    elytraKm: km('aviate_one_cm'), sprintKm: km('sprint_one_cm'), swimKm: km('swim_one_cm'), boatKm: km('boat_one_cm'), horseKm: km('horse_one_cm'), pigKm: km('pig_one_cm'),
    climbMeters: Math.round(c('climb_one_cm') / 100), sneakMeters: Math.round(c('crouch_one_cm') / 100),
    heartsDealt: Math.round(c('damage_dealt') / 20), heartsBlocked: Math.round(c('damage_blocked_by_shield') / 20), playerKills: c('player_kills'),
    undeadKills: some(killed, 'zombie', 'husk', 'drowned', 'zombie_villager', 'skeleton', 'stray', 'bogged', 'wither_skeleton', 'phantom', 'zombified_piglin', 'zoglin'),
    spiderKills: some(killed, 'spider', 'cave_spider'), blazeKills: some(killed, 'blaze'), endermanKills: some(killed, 'enderman'), dragonKills: some(killed, 'ender_dragon'),
    itemsCrafted: total(crafted), cropsHarvested: some(mined, 'wheat', 'carrots', 'potatoes', 'beetroots', 'nether_wart', 'melon', 'pumpkin', 'sweet_berry_bush', 'cocoa', 'sugar_cane', 'cactus'),
    logsChopped: total(mined, k => LOGS.test(k)), foodEaten: total(used, k => FOOD.test(k)) + c('eat_cake_slice'), enchants: c('enchant_item'),
    chestsOpened: c('open_chest') + c('open_barrel') + c('open_shulker_box'), oresMined: total(mined, k => ORES.test(k)),
    ironMined: some(mined, 'iron_ore', 'deepslate_iron_ore'), netherrackDug: some(mined, 'netherrack'), blockKinds: Object.values(mined).filter(num).length,
    bellsRung: c('bell_ring'), gamesLeft: c('leave_game'), hoursAwake: tenth(c('time_since_rest') / 72000), hoursAlive: tenth(c('time_since_death') / 72000),
  } };
}

export function boardPage(x, stats) {
  return async () => {
    const level = await x.level(), names = new Map((await known(x)).map(p => [p.uuid, p.name])), players = [], causes = {}, hunted = {};
    let blocksMined = 0;
    const add = (into, from) => { for (const [k, v] of Object.entries(from)) { const name = k.split(':').at(-1); into[name] = (into[name] ?? 0) + num(v); } };
    for (const [uuid, s] of await stats(level)) {
      if (!s) continue;
      const one = playerBoard(s);
      add(causes, one.killedBy); add(hunted, one.killed); blocksMined += one.mined;
      players.push({ name: names.get(uuid) ?? uuid.slice(0, 8), ...one.board });
    }
    const top = g => { const [mob, count] = Object.entries(g).sort((a, b) => b[1] - a[1])[0] ?? []; return count ? { mob: mob.replaceAll('_', ' '), count } : null; };
    const all = k => tenth(players.reduce((n, p) => n + p[k], 0)), time = (await x.nbt(`${level}/level.dat`))?.Data?.Time;
    return { world: level, players, facts: { worldDays: Number.isSafeInteger(time) ? Math.floor(time / 24000) : null, players: players.length, deaths: all('deaths'), blocksMined, playHours: all('playHours'), travelKm: all('travelKm'),
      topKiller: top(causes), mobKills: all('mobKills'), diamonds: all('diamonds'), itemsCrafted: all('itemsCrafted'), heartsLost: all('heartsLost'), mostHunted: top(hunted) } };
  };
}
