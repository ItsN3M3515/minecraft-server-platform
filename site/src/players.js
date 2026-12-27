// Which Minecraft player an account belongs to.
// Two ways: the owner or a co-owner picks the player on Ranks, or the person proves it with a code
// that the server whispers to that player in the game. It only decides the face shown, never a permission.
import { Refused, invalidRequest, tooMany } from './refused.js';
import { limited } from './limits.js';
import { audit } from './activity.js';
import { hmac, randomHex, same } from './crypto.js';
import { readFact, serverState } from './facts.js';
import { PLAYER } from './published.js';

const HOUR = 3600000;
export const CODE_LIFE = 10 * 60000;
const MAX_TRIES = 5;
const CODES_PER_HOUR = 5;

/** Everyone the host has reported, for the list on Ranks. */
export async function knownPlayers(env, now) {
  const [boards, skins, server] = await Promise.all([readFact(env, 'boards'), readFact(env, 'skins'), serverState(env, now)]);
  const reported = [...(boards?.value.players ?? []), ...(skins?.value.players ?? [])].map(player => player.name);
  // The host publishes "Unknown" for a player file without a name.
  const names = [...reported, ...server.names].filter(name => name !== 'Unknown');
  const once = new Map(names.map(name => [name.toLowerCase(), name]));
  return [...once.values()].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

/** For the account page: the linked player, a code on its way, and who could ask for one now. */
export async function playerPart(env, now, person) {
  const [link, code, server] = await Promise.all([
    env.DB.prepare('SELECT name, how FROM players WHERE person = ?').bind(person).first(),
    env.DB.prepare('SELECT name, state, expires FROM player_codes WHERE person = ? AND expires > ?').bind(person, now).first(),
    serverState(env, now),
  ]);
  return { player: link, playerCode: link ? null : code, online: link ? [] : server.names };
}

/** One player per account and one account per player; the database refuses the rest. Gives whether it was saved. */
export async function linkPlayer(env, now, person, name, how) {
  const [saved] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO players (person, name, how, at) SELECT ?1, ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM players WHERE name = ?2 AND person <> ?1)
      ON CONFLICT (person) DO UPDATE SET name = ?2, how = ?3, at = ?4 RETURNING name`).bind(person, name, how, now),
    env.DB.prepare('DELETE FROM player_codes WHERE person = ?').bind(person),
  ]);
  return saved.results.length > 0;
}

/** Gives the name of the player it was, or null. */
export async function unlinkPlayer(env, person) {
  const gone = await env.DB.prepare('DELETE FROM players WHERE person = ? RETURNING name').bind(person).first();
  return gone?.name ?? null;
}

export async function askCode(env, now, user, wanted) {
  if (typeof wanted !== 'string' || !PLAYER.test(wanted)) throw invalidRequest();
  const { names } = await serverState(env, now);
  const name = names.find(online => online.toLowerCase() === wanted.toLowerCase());
  if (!name) throw new Refused('PLAYER_OFFLINE');

  const { results: links } = await env.DB.prepare('SELECT person FROM players WHERE person = ? OR name = ?').bind(user.id, name).all();
  if (links.some(link => link.person === user.id)) throw new Refused('PLAYER_SET');
  if (links.length) throw new Refused('PLAYER_TAKEN');

  // Per person, and per player: nobody's game fills with whispers because strangers ask.
  const hasAskedTooOften = await limited(env, 'whisper:' + user.id, now, CODES_PER_HOUR, HOUR)
    || await limited(env, 'whisper-to:' + name.toLowerCase(), now, CODES_PER_HOUR, HOUR);
  if (hasAskedTooOften) throw tooMany();

  await env.DB.prepare(`INSERT INTO player_codes (person, id, name, created, expires) VALUES (?1, ?2, ?3, ?4, ?5)
    ON CONFLICT (person) DO UPDATE SET id = ?2, name = ?3, created = ?4, expires = ?5, tries = 0, state = 'waiting'`)
    .bind(user.id, randomHex(8), name, now, now + CODE_LIFE).run();
}

export async function checkCode(env, now, user, code) {
  if (typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) throw new Refused('CODE_WRONG', 403);
  // Counted before it is compared, so simultaneous guesses each cost a try.
  const row = await env.DB.prepare('UPDATE player_codes SET tries = tries + 1 WHERE person = ? AND expires > ? AND tries < ? RETURNING id, name, tries').bind(user.id, now, MAX_TRIES).first();
  if (!row) throw new Refused('CODE_GONE');

  const isRight = same(await codeOf(env, row.id), code);
  if (!isRight) {
    if (row.tries < MAX_TRIES) throw new Refused('CODE_WRONG', 403);
    await env.DB.prepare('DELETE FROM player_codes WHERE id = ?').bind(row.id).run();
    throw new Refused('CODE_GONE');
  }

  if (!await linkPlayer(env, now, user.id, row.name, 'proved')) throw new Refused('PLAYER_TAKEN');
  await audit(env, now, user, 'web', 'player linked', row.name);
}

/** The host reports on the whisper it had, then gets the next one. Offered until it reports; it never whispers the same id twice. */
export async function nextWhisper(env, now, report) {
  if (typeof report?.id === 'string') {
    await env.DB.prepare("UPDATE player_codes SET state = ? WHERE id = ? AND state = 'waiting'").bind(report.ok === true ? 'sent' : 'failed', report.id).run();
  }
  const row = await env.DB.prepare("SELECT id, name FROM player_codes WHERE state = 'waiting' AND expires > ? ORDER BY created LIMIT 1").bind(now).first();
  return row ? { id: row.id, player: row.name, code: await codeOf(env, row.id) } : null;
}

/** Six digits worked out from a random id, so the database never holds a code. */
export async function codeOf(env, id) {
  const hash = await hmac(env.PASSWORD_PEPPER, 'player-code:' + id);
  const number = parseInt(hash.slice(0, 12), 16) % 1000000;
  return String(number).padStart(6, '0');
}
