// Labelled samples so the layout can be reviewed without a server. The friends site reads them too.

export const SAMPLE = {
  console: {
    ok: true, running: true, cursor: '1-1',
    lines: [
      '[12:00:01] [Server thread/INFO]: Done (6.2s)! For help, type "help"',
      '[12:03:44] [Server thread/INFO]: SampleExplorer joined the game',
      '[12:04:10] [Server thread/INFO]: <SampleExplorer> sample chat line',
      "[12:06:02] [Server thread/WARN]: Sample warning: can't keep up!",
    ],
  },

  players: {
    ok: true, running: true, allowlistOn: false, enforceAllowlist: true, bannedIps: 0,
    allowlist: [{ name: 'SampleExplorer' }],
    ops: [{ name: 'SampleExplorer', level: 4 }],
    banned: [],
    people: [
      {
        name: 'SampleExplorer', uuid: '00000000-0000-4000-8000-000000000000',
        lastSeen: '2026-12-11 01:20:00 -0500',
        stats: { playHours: 12.5, deaths: 3, mobKills: 140, playerKills: 0, distanceKm: 31.2, jumps: 2200 },
      },
      { name: 'SampleMiner', uuid: null, lastSeen: '2026-12-09 18:05:00 -0500', stats: null },
    ],
  },

  files: {
    ok: true, path: '', level: 'world',
    entries: [
      { name: 'config', folder: true, modified: '2026-12-01T12:00:00Z' },
      { name: 'world', folder: true, modified: '2026-12-01T12:00:00Z' },
      { name: 'server.properties', size: 1500, modified: '2026-12-01T12:00:00Z', viewable: true, editable: true },
    ],
  },

  read: {
    ok: true, path: 'server.properties', content: '# Sample file\nmotd=Survival\nmax-players=20\n',
    editable: false, mtime: '1',
  },

  mods: {
    ok: true, running: false, version: '26.3', loader: 'Fabric',
    mods: [
      {
        file: 'sample-mod-1.0.jar', name: 'Sample mod', version: '1.0',
        description: 'Example entry.', enabled: true, size: 120000,
      },
    ],
  },

  updates: {
    ok: true, auto: true, busy: false, untested: false,
    running: false, version: '26.3',
    state: { ok: true, waiting: [{ game: '26.4', reason: 'age', missing: [], released: 1796723740 }] },
    history: [
      {
        time: '2026-12-12T03:10:00Z', event: 'installed', by: 'auto',
        game: { from: '26.3', to: '26.3' },
        loader: { from: '0.20.1', to: '0.20.1' },
        mods: [{ name: 'Sample mod', from: '0.9', to: '1.0' }],
      },
    ],
  },

  plan: {
    ok: true, running: false, set: 'a'.repeat(64),
    game: { from: '26.3', to: '26.4' },
    loader: { from: '0.20.1', to: '0.20.1' },
    mods: [{ name: 'Sample mod', from: '1.0', to: '1.1' }],
    waiting: [],
    unknown: [],
  },

  backups: {
    ok: true, running: false, auto: true,
    damage: [],
    history: [],
    update: {
      ok: true, update: true, checked: '2026-12-11T15:00:00Z',
      game: { now: '26.3', latest: '26.4' },
      loader: { now: '0.20.1', latest: '0.20.1' },
      mods: [{ file: 'sample-mod-1.0.jar', latest: '1.1' }],
      backup: null,
    },
    snapshots: [
      {
        id: 'sample02', time: '2026-12-06T15:00:00Z', files: 1810, bytes: 951000000, added: 3000000,
        label: 'Before the dragon event', keep: true, kind: null,
      },
      {
        id: 'sample01', time: '2026-12-05T03:00:00Z', files: 1800, bytes: 950000000,
        added: 12000000, label: null, keep: false, kind: null,
      },
    ],
  },

  leaderboard: {
    ok: true, world: 'survival',
    facts: {
      worldDays: 42, players: 3, deaths: 19, blocksMined: 18450, playHours: 61.5, travelKm: 88.2,
      topKiller: { mob: 'creeper', count: 6 },
      mobKills: 305, diamonds: 49, itemsCrafted: 1240, heartsLost: 410,
      mostHunted: { mob: 'sheep', count: 40 },
    },
    players: [
      {
        name: 'SampleExplorer', deaths: 9, playHours: 30.5, mobKills: 210, travelKm: 51.2,
        jumps: 4100, fallMeters: 640, creeperDeaths: 4, cakeSlices: 7, trades: 33, sleeps: 21,
        itemsDropped: 950, diamonds: 18, blocksPlaced: 5200, stoneDug: 7400, toolsBroken: 6,
        fishCaught: 12, animalsBred: 40, heartsLost: 210, raidsWon: 1, debris: 4,
      },
      {
        name: 'SampleMiner', deaths: 6, playHours: 21, mobKills: 95, travelKm: 22.7, jumps: 2300,
        fallMeters: 300, creeperDeaths: 2, cakeSlices: 0, trades: 5, sleeps: 9, itemsDropped: 400,
        diamonds: 31, blocksPlaced: 1900, stoneDug: 9800, toolsBroken: 11, fishCaught: 0,
        animalsBred: 3, heartsLost: 150, raidsWon: 0, debris: 9,
      },
      {
        name: 'SampleBuilder', deaths: 4, playHours: 10, mobKills: 20, travelKm: 14.3, jumps: 800,
        fallMeters: 90, creeperDeaths: 0, cakeSlices: 12, trades: 60, sleeps: 15, itemsDropped: 120,
        diamonds: 2, blocksPlaced: 8800, stoneDug: 600, toolsBroken: 1, fishCaught: 25,
        animalsBred: 70, heartsLost: 30, raidsWon: 0, debris: 0,
      },
    ],
  },

  worlds: {
    ok: true, running: false,
    worlds: [
      {
        name: 'survival', title: 'Survival', active: true, generated: true, created: null,
        gamemode: 'survival', difficulty: 'hard', hardcore: 'false', 'level-seed': '',
      },
      {
        name: 'creative', title: 'Creative', active: false, generated: false,
        created: '2026-12-07T19:00:00Z', gamemode: 'creative', difficulty: 'peaceful',
        hardcore: 'false', 'level-seed': '',
      },
    ],
  },

  gamerules: {
    ok: true, running: true, saved: 1765450000,
    rules: [
      { name: 'keep_inventory', type: 'bool', value: true },
      { name: 'players_sleeping_percentage', type: 'int', value: 30 },
      { name: 'spawn_monsters', type: 'bool', value: true },
      { name: 'pvp', type: 'bool', value: true },
      { name: 'mob_griefing', type: 'bool', value: true },
      { name: 'advance_time', type: 'bool', value: true },
      { name: 'fall_damage', type: 'bool', value: true },
      { name: 'random_tick_speed', type: 'int', value: 3 },
      { name: 'show_death_messages', type: 'bool', value: true },
      { name: 'tnt_explodes', type: 'bool', value: true },
    ],
  },

  skins: {
    ok: true,
    players: [
      {
        name: 'SampleExplorer', uuid: '00000000-0000-4000-8000-000000000000',
        lastSeen: '2026-12-11 01:20:00 -0500', skin: null,
      },
      {
        name: 'SampleMiner', uuid: '00000000-0000-4000-8000-000000000001',
        lastSeen: '2026-12-09 18:05:00 -0500', skin: null,
      },
      { name: 'SampleBuilder', uuid: '00000000-0000-4000-8000-000000000002', lastSeen: null, skin: null },
    ],
  },

  pets: {
    ok: true, partial: false,
    pets: [
      {
        type: 'cat', place: 'overworld', ownerName: 'SampleMiner', variant: 'siamese', name: null,
        sitting: false, baby: false, collar: 14,
      },
      {
        type: 'wolf', place: 'overworld', ownerName: 'SampleExplorer', variant: 'pale',
        name: 'Sample dog', sitting: false, baby: false, collar: 11,
      },
    ],
  },

  diff: {
    ok: true, id: 'sample01',
    version: { then: '26.2', now: '26.3' },
    loader: { then: '0.20.0', now: '0.20.1' },
    world: { then: 'survival', now: 'survival' },
    days: { then: 30, now: 42 },
    modsAdded: ['sample-map-1.0.jar'],
    modsRemoved: [],
    modsDisabled: [],
    settings: [{ key: 'white-list', then: 'true', now: 'false' }],
    rules: [{ name: 'keep_inventory', then: false, now: true }],
    newPlayers: ['SampleBuilder'],
  },

  settings: {
    ok: true, running: false, mtime: '1',
    properties: {
      motd: 'Survival', difficulty: 'hard', gamemode: 'survival', 'max-players': '20',
      'view-distance': '16', 'simulation-distance': '10', 'spawn-protection': '16',
      'max-world-size': '29999984', 'white-list': 'false', pvp: 'true', 'level-name': 'world',
      'server-port': '25565',
    },
  },
};
