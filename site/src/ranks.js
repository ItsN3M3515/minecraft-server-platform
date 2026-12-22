import { PERMISSIONS, RANKS, OWNS, grantable, ownerDiscord, permissionsOf, personId } from './permissions.js';
import { audit, limited, Refused } from './actions.js';
import { randomHex, isKey, newPassword } from './crypto.js';
import { listWaiting } from './checks.js';
import { knownPlayers, linkPlayer, unlinkPlayer } from './players.js';

export const cleanName = (v, max) => {
  const name = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '').trim() : '';
  if (!name || name.length > max) throw new Refused('INVALID_REQUEST', 400);
  return name;
};
export const isUsername = value => typeof value === 'string' && /^[A-Za-z0-9_]{3,20}$/.test(value);
// Co-owners have the same powers, but the owner stands above them.
// So only the owner may touch the co-owner rank, the ranks power itself, or anyone who has either.
const TOP = 'coowner';
const protectedRole = role => Boolean(role) && (role.id === TOP || role.permissions.includes(RANKS));
const protectedPerson = p => p.owner || p.role === TOP || p.held.has(RANKS);

// A face is no power: the owner's and a co-owner's own player can be picked here too, by themselves.
const mayPick = (viewer, p) => viewer.owner || viewer.id === p.id || !protectedPerson(p);

async function read(env) {
  ownerDiscord(env);
  const [roles, perms, people, overrides, waiting] = (await env.DB.batch([
    env.DB.prepare('SELECT id, name, builtin FROM roles ORDER BY position, name'),
    env.DB.prepare('SELECT role_id, permission FROM role_permissions'),
    // People with a rank by name, then the newest sign-ups.
    env.DB.prepare(`SELECT id, name, username, role_id, last_login, ${OWNS('people.id')} AS owner, (SELECT name FROM players WHERE person = people.id) AS player FROM people
      ORDER BY owner DESC, role_id IS NULL, CASE WHEN role_id IS NULL THEN -created END, name COLLATE NOCASE LIMIT 500`),
    env.DB.prepare('SELECT person, permission, effect FROM overrides'),
    listWaiting(env),
  ])).map(r => r.results);
  const list = roles.map(r => ({ id: r.id, name: r.name, builtin: !!r.builtin, permissions: perms.filter(p => p.role_id === r.id).map(p => p.permission) }));
  return { roles: list, waiting, people: people.map(p => {
    const mine = Object.fromEntries(overrides.filter(o => o.person === p.id).map(o => [o.permission, o.effect]));
    const held = new Set(list.find(r => r.id === p.role_id)?.permissions);
    for (const [permission, effect] of Object.entries(mine)) effect === 'allow' ? held.add(permission) : held.delete(permission);
    return { id: p.id, name: p.name, username: p.username, owner: !!p.owner, role: p.role_id, lastLogin: p.last_login, player: p.player, overrides: mine, held };
  }) };
}
export async function listRanks(env, viewer, now = env.NOW?.() ?? Date.now()) {
  const [all, players] = await Promise.all([read(env), knownPlayers(env, now)]), locked = p => !viewer.owner && protectedPerson(p);
  return {
    owner: viewer.owner, permissions: PERMISSIONS, players,
    roles: all.roles.map(r => ({ ...r, locked: !viewer.owner && protectedRole(r) })),
    // Suspicious logins waiting for a decision. The same people are out of a co-owner's reach as below.
    waiting: all.waiting.filter(c => c.expires > now).flatMap(c => { const p = all.people.find(x => x.id === c.person); return p ? [{ ...c, name: p.name, username: p.username, locked: locked(p) }] : []; }),
    people: all.people.map(({ held, ...p }) => ({ ...p, mayPick: mayPick(viewer, { ...p, held }), locked: p.owner || (!viewer.owner && protectedPerson({ ...p, held })) })),
  };
}

const FIELDS = { 'role-create': ['name'], 'role-rename': ['role', 'name'], 'role-delete': ['role'], 'role-permission': ['role', 'permission', 'on'],
  'person-role': ['person', 'role'], 'person-permission': ['person', 'permission', 'effect'],
  'person-delete': ['person'], 'person-password': ['person', 'key'], 'login-approve': ['login'], 'login-refuse': ['login'], 'person-player': ['person', 'player'],
  'person-create': ['username', 'name', 'key', 'role', 'overrides'] };

/** The caller has already proved this person may manage ranks. Each change is one small statement, so two open tabs cannot undo each other. */
export async function changeRanks(env, now, actor, body) {
  const fields = Object.hasOwn(FIELDS, String(body.op)) ? FIELDS[body.op] : null;
  if (!fields || Object.keys(body).sort().join() !== ['op', ...fields].sort().join()) throw new Refused('INVALID_REQUEST', 400);
  const db = env.DB, all = await read(env), mine = await permissionsOf(env, actor.id);
  const role = (id, custom) => {
    const row = typeof id === 'string' ? all.roles.find(r => r.id === id) : null;
    if (!row) throw new Refused('NOT_FOUND', 404);
    if (custom && row.builtin) throw new Refused('INVALID_REQUEST', 400);
    if (!actor.owner && protectedRole(row)) throw new Refused('OWNER_DECIDES', 403);
    return row;
  };
  const person = () => {
    if (!personId(body.person)) throw new Refused('INVALID_REQUEST', 400);
    const row = all.people.find(p => p.id === body.person);
    if (!row) throw new Refused('NOT_FOUND', 404);
    if (row.owner) throw new Refused('OWNER_FIXED', 400);
    if (!actor.owner && protectedPerson(row)) throw new Refused('OWNER_DECIDES', 403);
    return row;
  };
  // Nobody hands out, or takes away, a power they don't have themselves.
  const within = list => { if (!actor.owner && list.some(id => id === RANKS || !mine.has(id))) throw new Refused('OWNER_DECIDES', 403); };
  const permission = () => {
    if (!grantable(body.permission)) throw new Refused('INVALID_REQUEST', 400);
    within([body.permission]);
    return PERMISSIONS.find(p => p.id === body.permission).label;
  };
  let detail;
  switch (body.op) {
    case 'role-create': case 'role-rename': {
      const name = cleanName(body.name, 30);
      const old = body.op === 'role-rename' ? role(body.role, true) : null;
      if (['owner', 'visitor'].includes(name.toLowerCase())) throw new Refused('ROLE_NAME_TAKEN');
      const row = old
        ? await db.prepare('UPDATE OR IGNORE roles SET name = ? WHERE id = ? RETURNING id').bind(name, old.id).first()
        : await db.prepare('INSERT OR IGNORE INTO roles (id, name, builtin, position) SELECT ?, ?, 0, MAX(position) + 1 FROM roles RETURNING id').bind('r-' + randomHex(6), name).first();
      if (!row) throw new Refused('ROLE_NAME_TAKEN');
      detail = old ? `${old.name} is now ${name}` : name;
      break;
    }
    case 'role-delete': {
      const row = role(body.role, true);
      const gone = await db.prepare('DELETE FROM roles WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM people WHERE role_id = ?1) RETURNING id').bind(row.id).first();
      if (!gone) throw new Refused('ROLE_IN_USE');
      detail = row.name;
      break;
    }
    case 'role-permission': {
      const row = role(body.role), label = permission();
      if (typeof body.on !== 'boolean') throw new Refused('INVALID_REQUEST', 400);
      await db.prepare(body.on ? 'INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)' : 'DELETE FROM role_permissions WHERE role_id = ? AND permission = ?').bind(row.id, body.permission).run();
      detail = `${row.name}: ${label} ${body.on ? 'on' : 'off'}`;
      break;
    }
    case 'person-role': {
      const who = person(), row = body.role === null ? null : role(body.role);
      within(row?.permissions ?? []);
      await db.prepare('UPDATE people SET role_id = ? WHERE id = ?').bind(row?.id ?? null, who.id).run();
      detail = `${who.name}: ${row?.name ?? 'Visitor'}`;
      break;
    }
    case 'person-permission': {
      const who = person(), label = permission();
      if (![null, 'allow', 'deny'].includes(body.effect)) throw new Refused('INVALID_REQUEST', 400);
      if (body.effect) await db.prepare('INSERT INTO overrides (person, permission, effect) VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET effect = ?3').bind(who.id, body.permission, body.effect).run();
      else await db.prepare('DELETE FROM overrides WHERE person = ? AND permission = ?').bind(who.id, body.permission).run();
      detail = `${who.name}: ${label} ${{ allow: 'always', deny: 'never' }[body.effect] ?? 'follows the rank'}`;
      break;
    }
    case 'person-delete': {
      if (!actor.owner) throw new Refused('OWNER_DECIDES', 403);
      const who = person();
      // The same transaction records the action and cascades through website logins and links.
      const target = `FROM people WHERE id = ?1 AND NOT ${OWNS('people.id')} AND ${OWNS('?2')}`;
      const [, removed] = await db.batch([
        db.prepare(`INSERT INTO audit (at, actor_id, actor_name, via, event, detail)
          SELECT ?3, ?2, ?4, 'web', 'person delete', name ${target}`).bind(who.id, actor.id, now, actor.name),
        db.prepare(`DELETE ${target} RETURNING id`).bind(who.id, actor.id),
      ]);
      if (!removed.results.length) throw new Refused('NOT_FOUND', 404);
      return listRanks(env, actor);
    }
    case 'person-password': {
      // Whoever knows the new password can log in as them, so it counts as handing out everything they can do.
      const who = person();
      if (!isKey(body.key)) throw new Refused('INVALID_REQUEST', 400);
      if (!who.username) throw new Refused('NO_PASSWORD');
      within([...who.held]);
      if (await limited(env, 'reset:' + actor.id, now, 30, 3600000)) throw new Refused('TOO_MANY', 429);
      const [salt, hash] = await newPassword(env, body.key);
      await db.batch([
        db.prepare('UPDATE people SET password_salt = ?2, password_hash = ?3, password_at = ?4 WHERE id = ?1').bind(who.id, salt, hash, now),
        db.prepare('DELETE FROM sessions WHERE person = ?').bind(who.id),
        db.prepare('DELETE FROM checks WHERE person = ?').bind(who.id),
        // Whoever had got in must not keep a way back.
        db.prepare('DELETE FROM passkeys WHERE person = ?').bind(who.id),
        db.prepare('DELETE FROM authenticators WHERE person = ?').bind(who.id),
      ]);
      detail = `${who.name}: new password, logged out everywhere`;
      break;
    }
    case 'login-approve': case 'login-refuse': {
      const check = all.waiting.find(c => c.id === body.login && c.expires > now), who = check && all.people.find(p => p.id === check.person);
      if (!who) throw new Refused('NOT_FOUND', 404);
      // The owner can let their own login in from another device; a co-owner can't let anyone above them in.
      if (!actor.owner && protectedPerson(who)) throw new Refused('OWNER_DECIDES', 403);
      const decided = await db.prepare(body.op === 'login-approve' ? 'UPDATE checks SET approved = 1 WHERE id = ? AND approved = 0 RETURNING id' : 'DELETE FROM checks WHERE id = ? AND approved = 0 RETURNING id').bind(check.id).first();
      if (!decided) throw new Refused('NOT_FOUND', 404);
      detail = `${who.name}: ${check.device}${check.country ? ', ' + check.country : ''}`;
      break;
    }
    case 'person-player': {
      const who = all.people.find(p => p.id === body.person);
      if (!who) throw new Refused('NOT_FOUND', 404);
      if (!mayPick(actor, who)) throw new Refused('OWNER_DECIDES', 403);
      if (body.player === null) await unlinkPlayer(env, who.id);
      else {
        if (!(await knownPlayers(env, now)).includes(body.player)) throw new Refused('NOT_FOUND', 404);
        if (!await linkPlayer(env, now, who.id, body.player, 'picked')) throw new Refused('PLAYER_TAKEN');
      }
      detail = `${who.name}: ${body.player ?? 'no player'}`;
      break;
    }
    case 'person-create': {
      const name = cleanName(body.name, 40), row = body.role === null ? null : role(body.role);
      const single = body.overrides !== null && typeof body.overrides === 'object' && !Array.isArray(body.overrides) ? Object.entries(body.overrides) : null;
      if (!isUsername(body.username) || !isKey(body.key) || !single || single.some(([id, effect]) => !grantable(id) || !['allow', 'deny'].includes(effect))) throw new Refused('INVALID_REQUEST', 400);
      within([...(row?.permissions ?? []), ...single.map(([id]) => id)]);
      if (await limited(env, 'create:' + actor.id, now, 30, 3600000)) throw new Refused('TOO_MANY', 429);
      const id = 'p-' + randomHex(8), [salt, hash] = await newPassword(env, body.key);
      // All or nothing: a taken username leaves no half-made person behind.
      const [made] = await db.batch([
        db.prepare('INSERT INTO people (id, name, role_id, created, username, password_salt, password_hash, password_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?4) ON CONFLICT DO NOTHING RETURNING id')
          .bind(id, name, row?.id ?? null, now, body.username, salt, hash),
        ...single.map(([permission, effect]) => db.prepare('INSERT INTO overrides (person, permission, effect) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM people WHERE id = ?1)').bind(id, permission, effect)),
      ]);
      if (!made.results.length) throw new Refused('USERNAME_TAKEN');
      detail = `${name} (${body.username}): ${row?.name ?? 'Visitor'}${single.map(([p, effect]) => `, ${PERMISSIONS.find(x => x.id === p).label} ${effect === 'allow' ? 'always' : 'never'}`).join('')}`;
    }
  }
  await audit(env, now, actor, 'web', body.op.replace('-', ' '), detail);
  return listRanks(env, actor);
}
