// Every change the Ranks page can make. Each is one small statement, so two open tabs cannot undo each other.
import { PERMISSIONS, RANKS, OWNS, grantable, permissionsOf, personId } from './permissions.js';
import { Refused, invalidRequest, tooMany } from './refused.js';
import { limited } from './limits.js';
import { audit } from './activity.js';
import { exactly, cleanName, isObject, isUsername } from './input.js';
import { randomHex, isKey, newPassword } from './crypto.js';
import { LONGEST_NAME } from './passwords.js';
import { knownPlayers, linkPlayer, unlinkPlayer } from './players.js';
import { listRanks, readRanks, isProtectedRole, isProtectedPerson, mayPickPlayer } from './ranks.js';

const LONGEST_RANK_NAME = 30;
const HOUR = 3600000;
const NEW_PASSWORDS_PER_HOUR = 30;
const NEW_PEOPLE_PER_HOUR = 30;

// The fields each change must have, no more and no fewer.
const CHANGES = {
  'role-create': { fields: ['name'], make: createRole },
  'role-rename': { fields: ['role', 'name'], make: renameRole },
  'role-delete': { fields: ['role'], make: deleteRole },
  'role-permission': { fields: ['role', 'permission', 'on'], make: changeRolePermission },

  'person-create': { fields: ['username', 'name', 'key', 'role', 'overrides'], make: createPerson },
  'person-role': { fields: ['person', 'role'], make: changePersonRole },
  'person-permission': { fields: ['person', 'permission', 'effect'], make: changePersonPermission },
  'person-player': { fields: ['person', 'player'], make: pickPlayer },
  'person-password': { fields: ['person', 'key'], make: resetPassword },
  'person-delete': { fields: ['person'], make: deletePerson },

  'login-approve': { fields: ['login'], make: approveLogin },
  'login-refuse': { fields: ['login'], make: refuseLogin },
};

/** The caller has already proved this person may manage ranks. */
export async function changeRanks(env, now, actor, body) {
  const isKnown = typeof body.op === 'string' && Object.hasOwn(CHANGES, body.op);
  if (!isKnown) throw invalidRequest();
  const { fields, make } = CHANGES[body.op];
  exactly(body, 'op', ...fields);

  const ranks = await readRanks(env);
  const actorHolds = await permissionsOf(env, actor.id);
  const detail = await make({ env, now, actor, actorHolds, body, ranks });
  // Deleting a person writes its own line, in the same transaction.
  if (detail !== undefined) await audit(env, now, actor, 'web', body.op.replace('-', ' '), detail);
  return listRanks(env, now, actor);
}

// --- Ranks ---

async function createRole({ env, body }) {
  const name = cleanName(body.name, LONGEST_RANK_NAME);
  requireFreeName(name);
  const made = await env.DB.prepare('INSERT OR IGNORE INTO roles (id, name, builtin, position) SELECT ?, ?, 0, MAX(position) + 1 FROM roles RETURNING id')
    .bind('r-' + randomHex(6), name).first();
  if (!made) throw new Refused('ROLE_NAME_TAKEN');
  return name;
}

async function renameRole(change) {
  const { env, body } = change;
  const name = cleanName(body.name, LONGEST_RANK_NAME);
  const role = findOwnRole(change);
  requireFreeName(name);
  const renamed = await env.DB.prepare('UPDATE OR IGNORE roles SET name = ? WHERE id = ? RETURNING id').bind(name, role.id).first();
  if (!renamed) throw new Refused('ROLE_NAME_TAKEN');
  return `${role.name} is now ${name}`;
}

// The site shows these two words itself, for people without a rank in the table.
function requireFreeName(name) {
  if (['owner', 'visitor'].includes(name.toLowerCase())) throw new Refused('ROLE_NAME_TAKEN');
}

async function deleteRole(change) {
  const role = findOwnRole(change);
  const gone = await change.env.DB.prepare('DELETE FROM roles WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM people WHERE role_id = ?1) RETURNING id').bind(role.id).first();
  if (!gone) throw new Refused('ROLE_IN_USE');
  return role.name;
}

async function changeRolePermission(change) {
  const { env, body } = change;
  const role = findRole(change);
  const label = permissionLabel(change);
  if (typeof body.on !== 'boolean') throw invalidRequest();

  const statement = body.on
    ? 'INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)'
    : 'DELETE FROM role_permissions WHERE role_id = ? AND permission = ?';
  await env.DB.prepare(statement).bind(role.id, body.permission).run();
  return `${role.name}: ${label} ${body.on ? 'on' : 'off'}`;
}

// --- People ---

async function createPerson(change) {
  const { env, now, actor, body } = change;
  const name = cleanName(body.name, LONGEST_NAME);
  const role = body.role === null ? null : findRole(change);
  const overrides = readOverrides(body.overrides);
  if (!isUsername(body.username) || !isKey(body.key)) throw invalidRequest();
  requireWithinReach(change, [...(role?.permissions ?? []), ...overrides.map(([permission]) => permission)]);
  if (await limited(env, 'create:' + actor.id, now, NEW_PEOPLE_PER_HOUR, HOUR)) throw tooMany();

  const id = 'p-' + randomHex(8);
  const [salt, hash] = await newPassword(env, body.key);
  // All or nothing: a taken username leaves no half-made person behind.
  const [made] = await env.DB.batch([
    env.DB.prepare('INSERT INTO people (id, name, role_id, created, username, password_salt, password_hash, password_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?4) ON CONFLICT DO NOTHING RETURNING id')
      .bind(id, name, role?.id ?? null, now, body.username, salt, hash),
    ...overrides.map(([permission, effect]) =>
      env.DB.prepare('INSERT INTO overrides (person, permission, effect) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM people WHERE id = ?1)').bind(id, permission, effect)),
  ]);
  if (!made.results.length) throw new Refused('USERNAME_TAKEN');

  const exceptions = overrides.map(([permission, effect]) => `, ${labelOf(permission)} ${EFFECT_WORDS[effect]}`).join('');
  return `${name} (${body.username}): ${role?.name ?? 'Visitor'}${exceptions}`;
}

function readOverrides(sent) {
  if (!isObject(sent)) throw invalidRequest();
  const overrides = Object.entries(sent);
  const areValid = overrides.every(([permission, effect]) => grantable(permission) && ['allow', 'deny'].includes(effect));
  if (!areValid) throw invalidRequest();
  return overrides;
}

async function changePersonRole(change) {
  const { env, body } = change;
  const person = findPerson(change);
  const role = body.role === null ? null : findRole(change);
  requireWithinReach(change, role?.permissions ?? []);
  await env.DB.prepare('UPDATE people SET role_id = ? WHERE id = ?').bind(role?.id ?? null, person.id).run();
  return `${person.name}: ${role?.name ?? 'Visitor'}`;
}

const EFFECT_WORDS = { allow: 'always', deny: 'never' };

async function changePersonPermission(change) {
  const { env, body } = change;
  const person = findPerson(change);
  const label = permissionLabel(change);
  if (![null, 'allow', 'deny'].includes(body.effect)) throw invalidRequest();

  if (body.effect === null) {
    await env.DB.prepare('DELETE FROM overrides WHERE person = ? AND permission = ?').bind(person.id, body.permission).run();
    return `${person.name}: ${label} follows the rank`;
  }
  await env.DB.prepare('INSERT INTO overrides (person, permission, effect) VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET effect = ?3').bind(person.id, body.permission, body.effect).run();
  return `${person.name}: ${label} ${EFFECT_WORDS[body.effect]}`;
}

async function pickPlayer({ env, now, actor, body, ranks }) {
  const person = ranks.people.find(someone => someone.id === body.person);
  if (!person) throw new Refused('NOT_FOUND', 404);
  if (!mayPickPlayer(actor, person)) throw new Refused('OWNER_DECIDES', 403);
  if (body.player === null) {
    await unlinkPlayer(env, person.id);
    return `${person.name}: no player`;
  }

  const players = await knownPlayers(env, now);
  if (!players.includes(body.player)) throw new Refused('NOT_FOUND', 404);
  if (!await linkPlayer(env, now, person.id, body.player, 'picked')) throw new Refused('PLAYER_TAKEN');
  return `${person.name}: ${body.player}`;
}

async function resetPassword(change) {
  const { env, now, actor, body } = change;
  const person = findPerson(change);
  if (!isKey(body.key)) throw invalidRequest();
  if (!person.username) throw new Refused('NO_PASSWORD');
  // Whoever knows the new password can log in as them, so it counts as handing out everything they can do.
  requireWithinReach(change, [...person.held]);
  if (await limited(env, 'reset:' + actor.id, now, NEW_PASSWORDS_PER_HOUR, HOUR)) throw tooMany();

  const [salt, hash] = await newPassword(env, body.key);
  await env.DB.batch([
    env.DB.prepare('UPDATE people SET password_salt = ?2, password_hash = ?3, password_at = ?4 WHERE id = ?1').bind(person.id, salt, hash, now),
    env.DB.prepare('DELETE FROM sessions WHERE person = ?').bind(person.id),
    env.DB.prepare('DELETE FROM checks WHERE person = ?').bind(person.id),
    // Whoever had got in must not keep a way back.
    env.DB.prepare('DELETE FROM passkeys WHERE person = ?').bind(person.id),
    env.DB.prepare('DELETE FROM authenticators WHERE person = ?').bind(person.id),
  ]);
  return `${person.name}: new password, logged out everywhere`;
}

/** The same transaction records the action and cascades through website logins and links. */
async function deletePerson(change) {
  const { env, now, actor } = change;
  if (!actor.owner) throw new Refused('OWNER_DECIDES', 403);
  const person = findPerson(change);

  const target = `FROM people WHERE id = ?1 AND NOT ${OWNS('people.id')} AND ${OWNS('?2')}`;
  const [, removed] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO audit (at, actor_id, actor_name, via, event, detail)
      SELECT ?3, ?2, ?4, 'web', 'person delete', name ${target}`).bind(person.id, actor.id, now, actor.name),
    env.DB.prepare(`DELETE ${target} RETURNING id`).bind(person.id, actor.id),
  ]);
  if (!removed.results.length) throw new Refused('NOT_FOUND', 404);
}

// --- Suspicious logins that wait ---

async function approveLogin(change) {
  return decideLogin(change, 'UPDATE checks SET approved = 1 WHERE id = ? AND approved = 0 RETURNING id');
}

async function refuseLogin(change) {
  return decideLogin(change, 'DELETE FROM checks WHERE id = ? AND approved = 0 RETURNING id');
}

async function decideLogin({ env, now, actor, body, ranks }, statement) {
  const login = ranks.waiting.find(waiting => waiting.id === body.login && waiting.expires > now);
  const person = login && ranks.people.find(someone => someone.id === login.person);
  if (!person) throw new Refused('NOT_FOUND', 404);
  // The owner can let their own login in from another device; a co-owner can't let anyone above them in.
  if (!actor.owner && isProtectedPerson(person)) throw new Refused('OWNER_DECIDES', 403);

  const decided = await env.DB.prepare(statement).bind(login.id).first();
  if (!decided) throw new Refused('NOT_FOUND', 404);
  return `${person.name}: ${login.device}${login.country ? ', ' + login.country : ''}`;
}

// --- What a change is about, if this person may touch it ---

function findRole({ actor, body, ranks }) {
  const role = findAnyRole(ranks, body.role);
  if (!actor.owner && isProtectedRole(role)) throw new Refused('OWNER_DECIDES', 403);
  return role;
}

/** A rank made on the site. The ones it came with keep their names and stay. */
function findOwnRole(change) {
  if (findAnyRole(change.ranks, change.body.role).builtin) throw invalidRequest();
  return findRole(change);
}

function findAnyRole(ranks, id) {
  const role = ranks.roles.find(someRole => someRole.id === id);
  if (!role) throw new Refused('NOT_FOUND', 404);
  return role;
}

function findPerson({ actor, body, ranks }) {
  if (!personId(body.person)) throw invalidRequest();
  const person = ranks.people.find(someone => someone.id === body.person);
  if (!person) throw new Refused('NOT_FOUND', 404);
  if (person.owner) throw new Refused('OWNER_FIXED', 400);
  if (!actor.owner && isProtectedPerson(person)) throw new Refused('OWNER_DECIDES', 403);
  return person;
}

function permissionLabel(change) {
  const { permission } = change.body;
  if (!grantable(permission)) throw invalidRequest();
  requireWithinReach(change, [permission]);
  return labelOf(permission);
}

const labelOf = id => PERMISSIONS.find(permission => permission.id === id).label;

/** Nobody hands out, or takes away, a power they don't have themselves. */
function requireWithinReach({ actor, actorHolds }, permissions) {
  if (actor.owner) return;
  const isBeyond = permissions.some(id => id === RANKS || !actorHolds.has(id));
  if (isBeyond) throw new Refused('OWNER_DECIDES', 403);
}
