// Made-up ranks, people and reports for the example mode of the public site. Nothing here is a real person.
import { SAMPLE } from '../manage.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Example ranks mirror schema.sql's defaults, so the preview shows what each rank gets.
const PERMISSIONS = [
  ['address.view', 'See the join address'],
  ['server.start', 'Start the server'],
  ['server.stop.empty', 'Stop it when nobody is online'],
  ['server.stop.players', 'Stop it while people play (with a countdown)'],
  ['server.restart', 'Restart the server'],
  ['players.manage', 'Allowlist, operators, kicks and bans'],
  ['console.view', 'Read the Minecraft console'],
  ['console.use', 'Type Minecraft commands'],
  ['files.read', 'Open and download server files'],
  ['files.write', 'Change, upload and delete server files'],
  ['settings.edit', 'Change server settings and game rules'],
  ['mods.edit', 'Install mods and turn them on or off'],
  ['backups.view', 'See backups'],
  ['backups.create', 'Make a backup'],
  ['backups.restore', 'Restore a backup'],
  ['worlds.manage', 'Add, switch, replace and download worlds'],
  ['activity.view', 'See the activity list'],
  ['ranks.manage', 'Manage ranks and people'],
].map(([id, label]) => ({ id, label }));

const PLAYER = ['address.view', 'server.start', 'server.stop.empty'];
const ADMIN = [...PLAYER, 'server.stop.players', 'server.restart'];
// Co-owners have the owner's powers; only the owner can change a co-owner.
const EVERYTHING = PERMISSIONS.map(permission => permission.id);

function friendWith(rank, permissions) {
  return { name: 'SampleFriend', rank, permissions };
}

export const EXAMPLE_RANKS = Object.freeze({
  visitor: { label: 'Visitor (logged out)', me: null },
  norank: { label: 'Logged in, no rank', me: friendWith('Visitor', []) },
  player: { label: 'Player', me: friendWith('Player', PLAYER) },
  admin: { label: 'Admin', me: friendWith('Admin', ADMIN) },
  coowner: { label: 'Co-owner', me: friendWith('Co-owner', EVERYTHING) },
  owner: { label: 'Owner', me: { name: 'SampleOwner', rank: 'Owner', permissions: EVERYTHING } },
});

export const EXAMPLE_ADDRESS = 'play.example.net';

const LOADED_AT = Date.now();

const ACTIVITY = {
  entries: [
    event(30 * MINUTE, 'Updater', 'host', 'update installed', 'Sample mod 0.9 → 1.0'),
    event(HOUR, 'SampleFriend', 'web', 'start', 'done'),
    event(2 * HOUR, 'SampleOwner', 'web', 'person role', 'SampleFriend: Player'),
    event(DAY, 'SampleAdmin', 'discord', 'stop', 'done'),
  ],
};

function event(msAgo, who, via, what, detail) {
  return { at: LOADED_AT - msAgo, who, via, event: what, detail };
}

const RANKS = {
  waiting: [{
    id: 'w-sample',
    person: 'p-0000000000000002',
    name: 'SampleFriend',
    username: 'sample_friend',
    created: LOADED_AT - 5 * MINUTE,
    device: 'Chrome on Windows',
    country: 'CO',
    why: 'new device',
    locked: false,
  }],
  permissions: PERMISSIONS,
  players: ['SampleAdmin', 'SampleFriend', 'SampleOwner'],
  roles: [
    { id: 'player', name: 'Player', builtin: true, permissions: PLAYER },
    { id: 'admin', name: 'Admin', builtin: true, permissions: ADMIN },
    { id: 'coowner', name: 'Co-owner', builtin: true, permissions: EVERYTHING },
    { id: 'r-sample', name: 'Builders', builtin: false, permissions: ['address.view', 'server.start'] },
  ],
  people: [
    {
      ...person(1, 'SampleOwner', 'sample_owner', null, LOADED_AT - 10 * MINUTE),
      owner: true,
      player: 'SampleOwner',
    },
    {
      ...person(2, 'SampleFriend', 'sample_friend', 'player', LOADED_AT - HOUR),
      overrides: { 'server.restart': 'allow' },
    },
    person(3, 'SampleAdmin', 'sample_admin', 'admin', LOADED_AT - DAY),
    person(5, 'SampleCoowner', 'sample_coowner', 'coowner', LOADED_AT - 2 * HOUR),
    person(4, 'SampleNewcomer', 'newcomer', null, null),
  ],
};

function person(number, name, username, role, lastLogin) {
  const id = `p-${String(number).padStart(16, '0')}`;
  return { id, name, username, owner: false, role, lastLogin, overrides: {} };
}

export function exampleActivity() {
  return structuredClone(ACTIVITY);
}

/** `rank` is a key of EXAMPLE_RANKS: only the owner may change people who manage ranks. */
export function exampleRanks(rank) {
  const data = structuredClone(RANKS);
  data.owner = rank === 'owner';

  for (const role of data.roles) {
    role.locked = !data.owner && role.permissions.includes('ranks.manage');
  }
  for (const each of data.people) {
    const hasLockedRole = Boolean(data.roles.find(role => role.id === each.role)?.locked);
    each.locked = !data.owner && (each.owner || hasLockedRole);
    each.mayPick = !each.locked;
  }
  return data;
}

// ---- What the Worker would answer for the published copies

const REPORT_AGE = 4 * MINUTE;
const HIDDEN_SETTINGS = ['level-name', 'server-port'];

export function exampleBoards() {
  const { players, facts } = SAMPLE.leaderboard;
  return { players, facts, observed: Date.now() - REPORT_AGE };
}

/** The Worker's publish filter (src/facts.js) lists the settings friends may see. */
export function exampleServer() {
  const observed = Date.now() - REPORT_AGE;
  const { version, loader, mods } = SAMPLE.mods;
  const settings = Object.entries(SAMPLE.settings.properties).filter(([name]) => !HIDDEN_SETTINGS.includes(name));

  return {
    mods: {
      version,
      loader,
      mods: mods.map(mod => ({ name: mod.name, version: mod.version, description: mod.description })),
      observed,
    },
    rules: { rules: SAMPLE.gamerules.rules.map(rule => ({ name: rule.name, value: rule.value })), observed },
    settings: { ...Object.fromEntries(settings), observed },
  };
}
