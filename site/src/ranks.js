// The Ranks page: who has which rank, and what each viewer may touch.
import { PERMISSIONS, RANKS, OWNS, ownerDiscord } from './permissions.js';
import { listWaiting } from './checks.js';
import { knownPlayers } from './players.js';

// Co-owners have the same powers, but the owner stands above them.
// So only the owner may touch the co-owner rank, the ranks power itself, or anyone who has either.
const CO_OWNER = 'coowner';
export const isProtectedRole = role => role.id === CO_OWNER || role.permissions.includes(RANKS);
export const isProtectedPerson = person => person.owner || person.role === CO_OWNER || person.held.has(RANKS);

// A face is no power: the owner's and a co-owner's own player can be picked here too, by themselves.
export const mayPickPlayer = (viewer, person) => viewer.owner || viewer.id === person.id || !isProtectedPerson(person);

export async function listRanks(env, now, viewer) {
  const [{ roles, people, waiting }, players] = await Promise.all([readRanks(env), knownPlayers(env, now)]);
  const isOutOfReach = person => !viewer.owner && isProtectedPerson(person);

  return {
    owner: viewer.owner,
    permissions: PERMISSIONS,
    players,
    roles: roles.map(role => ({ ...role, locked: !viewer.owner && isProtectedRole(role) })),
    waiting: waiting.filter(login => login.expires > now).flatMap(login => waitingEntry(login, people, isOutOfReach)),
    people: people.map(person => {
      const { held, ...shown } = person;
      return { ...shown, mayPick: mayPickPlayer(viewer, person), locked: person.owner || isOutOfReach(person) };
    }),
  };
}

/** A suspicious login waiting for a decision. Nothing when its person is not in the list. */
function waitingEntry(login, people, isOutOfReach) {
  const person = people.find(someone => someone.id === login.person);
  if (!person) return [];
  return [{ ...login, name: person.name, username: person.username, locked: isOutOfReach(person) }];
}

export async function readRanks(env) {
  ownerDiscord(env);
  const [roleRows, granted, peopleRows, overrides, waiting] = (await env.DB.batch([
    env.DB.prepare('SELECT id, name, builtin FROM roles ORDER BY position, name'),
    env.DB.prepare('SELECT role_id, permission FROM role_permissions'),
    // People with a rank by name, then the newest sign-ups.
    env.DB.prepare(`SELECT id, name, username, role_id, last_login, ${OWNS('people.id')} AS owner, (SELECT name FROM players WHERE person = people.id) AS player FROM people
      ORDER BY owner DESC, role_id IS NULL, CASE WHEN role_id IS NULL THEN -created END, name COLLATE NOCASE LIMIT 500`),
    env.DB.prepare('SELECT person, permission, effect FROM overrides'),
    listWaiting(env),
  ])).map(answer => answer.results);

  const roles = roleRows.map(row => ({
    id: row.id,
    name: row.name,
    builtin: !!row.builtin,
    permissions: granted.filter(grant => grant.role_id === row.id).map(grant => grant.permission),
  }));
  const people = peopleRows.map(row => personEntry(row, roles, overrides));
  return { roles, people, waiting };
}

function personEntry(row, roles, overrides) {
  const own = overrides.filter(override => override.person === row.id);
  const held = new Set(roles.find(role => role.id === row.role_id)?.permissions);
  for (const { permission, effect } of own) {
    if (effect === 'allow') held.add(permission);
    else held.delete(permission);
  }
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    owner: !!row.owner,
    role: row.role_id,
    lastLogin: row.last_login,
    player: row.player,
    overrides: Object.fromEntries(own.map(({ permission, effect }) => [permission, effect])),
    held,
  };
}
