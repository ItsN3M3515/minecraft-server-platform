// The account page: what it shows, and every change a person can make to their own account.
import { invalidRequest, Refused } from './refused.js';
import { audit } from './activity.js';
import { exactly, cleanName } from './input.js';
import { signOutDevice, signOutOthers } from './sessions.js';
import { setPassword, LONGEST_NAME } from './passwords.js';
import { removePasskey } from './passkeys.js';
import { startAuthenticator, finishAuthenticator, removeAuthenticator } from './authenticator.js';
import { disconnectDiscord } from './discord-login.js';
import { playerPart, askCode, checkCode, unlinkPlayer } from './players.js';

const LOGINS_SHOWN = 90 * 86400000;

export async function account(env, now, user) {
  const [[person], connected, devices, logins, passkeys, authenticators] = (await env.DB.batch([
    env.DB.prepare('SELECT name, username, created, password_at FROM people WHERE id = ?').bind(user.id),
    env.DB.prepare('SELECT provider, name, created FROM identities WHERE person = ? ORDER BY created').bind(user.id),
    env.DB.prepare('SELECT id, device, country, created, seen FROM sessions WHERE person = ? AND expires > ? ORDER BY seen DESC LIMIT 50').bind(user.id, now),
    // A login still signed in carries its device id, so the page can sign it out from the list.
    env.DB.prepare(`SELECT l.at, l.how, l.device, l.country, s.id AS session FROM logins l LEFT JOIN sessions s ON s.id = l.session AND s.person = l.person AND s.expires > ?3
      WHERE l.person = ?1 AND l.at > ?2 ORDER BY l.id DESC LIMIT 50`).bind(user.id, now - LOGINS_SHOWN, now),
    env.DB.prepare('SELECT id, name, created, used FROM passkeys WHERE person = ? ORDER BY created').bind(user.id),
    env.DB.prepare('SELECT created FROM authenticators WHERE person = ? AND ready = 1').bind(user.id),
  ])).map(answer => answer.results);

  return {
    name: person.name,
    username: person.username,
    rank: user.rank,
    created: person.created,
    passwordAt: person.password_at,
    ...await playerPart(env, now, user.id),
    connected,
    passkeys,
    authenticator: authenticators[0] ?? null,
    devices: devices.map(device => ({ ...device, here: device.id === user.session })),
    logins: logins.map(login => loginEntry(login, user)),
  };
}

function loginEntry({ session, ...login }, user) {
  if (!session) return login;
  return { ...login, session, here: session === user.session };
}

const CHANGES = {
  'name': changeName,
  'password': setPassword,
  'disconnect': disconnectDiscord,

  'sign-out': signOutDevice,
  'sign-out-others': signOutEverywhereElse,

  'passkey-remove': removePasskey,
  'authenticator-start': startAuthenticator,
  'authenticator-finish': finishAuthenticator,
  'authenticator-remove': removeAuthenticator,

  'player-ask': askForPlayer,
  'player-code': provePlayer,
  'player-unlink': forgetPlayer,
};

/** Gives what the page may see only once, such as a new authenticator secret, or nothing. */
export async function changeAccount(env, now, user, value) {
  const isKnown = typeof value.op === 'string' && Object.hasOwn(CHANGES, value.op);
  if (!isKnown) throw invalidRequest();
  return CHANGES[value.op](env, now, user, value);
}

async function changeName(env, now, user, value) {
  exactly(value, 'op', 'name');
  const name = cleanName(value.name, LONGEST_NAME);
  await env.DB.prepare('UPDATE people SET name = ? WHERE id = ?').bind(name, user.id).run();
  if (name !== user.name) await audit(env, now, user, 'web', 'name change', `${user.name} is now ${name}`);
}

async function signOutEverywhereElse(env, now, user, value) {
  exactly(value, 'op');
  await signOutOthers(env, user);
}

async function askForPlayer(env, now, user, value) {
  exactly(value, 'op', 'player');
  await askCode(env, now, user, value.player);
}

async function provePlayer(env, now, user, value) {
  exactly(value, 'op', 'code');
  await checkCode(env, now, user, value.code);
}

async function forgetPlayer(env, now, user, value) {
  exactly(value, 'op');
  const player = await unlinkPlayer(env, user.id);
  if (!player) throw new Refused('NOT_FOUND', 404);
  await audit(env, now, user, 'web', 'player unlinked', player);
}
