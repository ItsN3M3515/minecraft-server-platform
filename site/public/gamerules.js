// Readable names for Minecraft 26.x game rules.
// Rules missing here still show, with a label made from their name.

export const RULE_GROUPS = [
  'Most used',
  'Players',
  'Mobs',
  'World',
  'Drops',
  'Chat and commands',
  'Limits',
  'Other',
];

// rule: [group, name, explanation, unit]
export const RULES = Object.freeze({
  keep_inventory: ['Most used', 'Keep inventory on death', 'Players keep their items and XP when they die.'],
  players_sleeping_percentage: [
    'Most used',
    'Players needed to skip the night',
    'Percent of online players who must sleep. 0 = one is enough.',
    '%',
  ],
  spawn_monsters: ['Most used', 'Monsters spawn', 'Zombies, creepers, skeletons and the rest appear in the dark.'],
  pvp: ['Most used', 'Player vs player', 'Players can hurt each other.'],
  mob_griefing: ['Most used', 'Mobs change blocks', 'Creepers break blocks, endermen pick them up, villagers farm.'],
  allow_entering_nether_using_portals: ['Most used', 'Nether portals work', 'Players can travel to the Nether.'],
  immediate_respawn: ['Most used', 'Skip the death screen', 'Players respawn straight away.'],
  advance_time: ['Most used', 'Day and night cycle', 'Off freezes the time of day.'],
  advance_weather: ['Most used', 'Weather changes', 'Off keeps the current weather.'],

  locator_bar: ['Players', 'Locator bar', 'Shows where other players are on the experience bar.'],
  natural_health_regeneration: ['Players', 'Health regenerates', 'Full hunger refills hearts.'],
  fall_damage: ['Players', 'Fall damage'],
  fire_damage: ['Players', 'Fire damage'],
  drowning_damage: ['Players', 'Drowning damage'],
  freeze_damage: ['Players', 'Freezing damage'],
  respawn_radius: ['Players', 'Respawn radius', 'How far from world spawn new players appear.', 'blocks'],
  spawn_phantoms: ['Players', 'Phantoms after no sleep', 'Phantoms attack players who skip sleeping for days.'],
  ender_pearls_vanish_on_death: ['Players', 'Thrown pearls vanish on death'],
  forgive_dead_players: [
    'Players',
    'Angry mobs forgive the dead',
    'Neutral mobs calm down when the player they chase dies.',
  ],
  universal_anger: ['Players', 'Angry mobs attack everyone', 'A provoked neutral mob attacks any nearby player.'],
  reduced_debug_info: ['Players', 'Hide coordinates in F3', 'The debug screen shows less, including coordinates.'],
  players_nether_portal_default_delay: [
    'Players',
    'Portal wait (survival)',
    'Time standing in a portal before travelling.',
    'ticks',
  ],
  players_nether_portal_creative_delay: ['Players', 'Portal wait (creative)', '', 'ticks'],
  limited_crafting: ['Players', 'Only unlocked recipes', 'Players can craft only recipes they have unlocked.'],

  spawn_mobs: ['Mobs', 'Mobs spawn', 'All natural spawning, animals included.'],
  spawn_patrols: ['Mobs', 'Pillager patrols'],
  spawn_wandering_traders: ['Mobs', 'Wandering traders'],
  spawn_wardens: ['Mobs', 'Wardens'],
  raids: ['Mobs', 'Raids'],
  spawner_blocks_work: ['Mobs', 'Monster spawners work'],
  max_entity_cramming: ['Mobs', 'Crowding limit', 'Mobs squeezed into one block beyond this take damage.', 'mobs'],

  tnt_explodes: ['World', 'TNT explodes'],
  projectiles_can_break_blocks: ['World', 'Projectiles break blocks', 'For example arrows breaking decorated pots.'],
  fire_spread_radius_around_player: [
    'World',
    'Fire spreads within',
    'Distance from a player where fire can spread. 0 = never.',
    'blocks',
  ],
  random_tick_speed: ['World', 'Growth speed', 'Random ticks per chunk section: crops, saplings, ice. Default 3.'],
  water_source_conversion: ['World', 'Infinite water sources'],
  lava_source_conversion: ['World', 'Infinite lava sources'],
  spread_vines: ['World', 'Vines grow'],
  max_snow_accumulation_height: ['World', 'Snow piles up to', '', 'layers'],
  spectators_generate_chunks: ['World', 'Spectators load new land'],
  global_sound_events: ['World', 'World-wide boss sounds', 'Everyone hears the dragon and wither.'],

  block_drops: ['Drops', 'Broken blocks drop items'],
  mob_drops: ['Drops', 'Mobs drop loot'],
  entity_drops: ['Drops', 'Minecarts and frames drop items'],
  block_explosion_drop_decay: ['Drops', 'Block explosions lose drops'],
  mob_explosion_drop_decay: ['Drops', 'Mob explosions lose drops'],
  tnt_explosion_drop_decay: ['Drops', 'TNT explosions lose drops'],

  show_death_messages: ['Chat and commands', 'Death messages in chat'],
  show_advancement_messages: ['Chat and commands', 'Advancements in chat'],
  send_command_feedback: ['Chat and commands', 'Command replies in chat'],
  log_admin_commands: ['Chat and commands', 'Tell operators about commands'],
  command_block_output: ['Chat and commands', 'Command blocks report in chat'],
  command_blocks_work: ['Chat and commands', 'Command blocks work'],

  max_command_sequence_length: ['Limits', 'Commands per function'],
  max_command_forks: ['Limits', 'Command forks'],
  max_block_modifications: ['Limits', 'Blocks one command may change'],
  player_movement_check: [
    'Limits',
    'Movement speed check',
    'Off lets players move faster than normal without being pulled back.',
  ],
  elytra_movement_check: ['Limits', 'Elytra speed check'],
});

export function ruleLabel(name) {
  return RULES[name]?.[1] || labelFromName(name);
}

// keep_inventory -> "Keep inventory"
function labelFromName(name) {
  return (name.charAt(0).toUpperCase() + name.slice(1)).replaceAll('_', ' ');
}

export function ruleGroup(name) {
  return RULES[name]?.[0] || 'Other';
}
