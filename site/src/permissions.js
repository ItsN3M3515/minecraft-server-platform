// The only place that decides who may do what. Everything else asks here.
// Public pages need no permission, so nothing about them can be taken away.
export const RANKS = 'ranks.manage';
export const PERMISSIONS = Object.freeze([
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
  [RANKS, 'Manage ranks and people'],
].map(([id, label]) => Object.freeze({ id, label })));

const GRANTABLE = new Set(PERMISSIONS.map(permission => permission.id));
export const grantable = id => typeof id === 'string' && GRANTABLE.has(id);
export const discordId = value => typeof value === 'string' && /^\d{17,20}$/.test(value);
export const personId = value => typeof value === 'string' && /^p-[0-9a-f]{16}$/.test(value);

/** The owner is the account that first logged in with the configured Discord account:
 *  it stays the owner after disconnecting that Discord, so losing Discord does not lose the server. */
export const OWNS = person => `EXISTS (SELECT 1 FROM owner WHERE person = ${person})`;

/** Run after a Discord login or connection. Only the first claim counts; later ones change nothing. */
export async function claimOwner(env) {
  await env.DB.prepare("INSERT OR IGNORE INTO owner (one, person) SELECT 1, person FROM identities WHERE provider = 'discord' AND subject = ?").bind(ownerDiscord(env)).run();
}

export function ownerDiscord(env) {
  if (!discordId(env.OWNER_DISCORD_ID)) throw new Error('OWNER_NOT_CONFIGURED');
  return env.OWNER_DISCORD_ID;
}

export async function permissionsOf(env, id) {
  ownerDiscord(env);   // a site without a configured owner refuses instead of guessing
  if (!personId(id)) return new Set();
  const { results } = await env.DB.prepare(
    `SELECT '' AS permission, 'owner' AS source WHERE ${OWNS('?1')}
     UNION ALL SELECT rp.permission, 'role' FROM people p JOIN role_permissions rp ON rp.role_id = p.role_id WHERE p.id = ?1
     UNION ALL SELECT permission, effect FROM overrides WHERE person = ?1`).bind(id).all();
  // What this kind of host can't do is nobody's permission, so its pages and buttons never appear.
  const held = resolve(results);
  for (const missing of env.HOST_CANNOT ?? []) held.delete(missing);
  return held;
}

/** rows: [{permission, source: 'owner'|'role'|'allow'|'deny'}]. A personal deny beats everything except being the owner. */
export function resolve(rows) {
  if (rows.some(row => row.source === 'owner')) return new Set(GRANTABLE);
  const given = rows.filter(row => ['role', 'allow'].includes(row.source) && grantable(row.permission));
  const denied = rows.filter(row => row.source === 'deny').map(row => row.permission);
  return new Set(given.map(row => row.permission).filter(permission => !denied.includes(permission)));
}
