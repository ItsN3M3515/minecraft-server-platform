// Discord as a way in: logging in, proving who you are, and connecting or disconnecting it.
import { seal, unseal, randomHex, isKey, newPassword } from './crypto.js';
import { claimOwner, discordId } from './permissions.js';
import { Refused, invalidRequest } from './refused.js';
import { audit } from './activity.js';
import { exactly, isUsername } from './input.js';
import { readCookie, setCookie } from './visitor.js';
import { whoIs, openSession, requireConfirmed, markConfirmed, signOutOthers } from './sessions.js';
import { waitingLogin, takeWaiting } from './checks.js';
import { displayName, API } from './discord.js';

const AUTHORIZE_ADDRESS = 'https://discord.com/oauth2/authorize';
const BACK_WITHIN = 10 * 60000;
const ANSWER_WITHIN_MS = 8000;
// confirm: "is it still you?". connect: add Discord to an account. verify: let a waiting login in.
const REASONS = ['confirm', 'connect', 'verify'];

/** Where to send the browser, and the sealed cookie that remembers why it went, and for which login. */
export async function discordLogin(visit) {
  const { env, url, now } = visit;
  const why = REASONS.find(reason => reason === url.searchParams.get('for')) ?? null;
  const user = why && why !== 'verify' ? await whoIs(visit) : null;
  const held = why === 'verify' ? await waitingLogin(visit) : null;
  if (why && !user && !held) throw new Refused('LOGIN_REQUIRED', 401);
  if (why === 'connect') requireConfirmed(user, now);

  const state = randomHex(16);
  const session = user?.session ?? held?.id ?? null;
  const note = await seal(env.PASSWORD_PEPPER, 'LOGIN', { state, why, session, until: now + BACK_WITHIN });
  return {
    to: authorizeAddress(visit, state, why),
    cookie: setCookie(visit, 'state', btoa(note), BACK_WITHIN / 1000),
  };
}

function authorizeAddress({ env, url }, state, why) {
  const address = new URL(env.DISCORD_AUTHORIZE || AUTHORIZE_ADDRESS);
  address.search = new URLSearchParams({
    response_type: 'code',
    client_id: env.DISCORD_CLIENT_ID,
    scope: 'identify',
    state,
    redirect_uri: callbackAddress(url),
    prompt: why ? 'consent' : 'none',
  });
  return address.href;
}

const callbackAddress = url => url.origin + '/auth/callback';
const backWith = word => ({ to: '/?login=' + word });

/** The browser comes back from Discord. Gives { to, cookies }. Every failure looks the same from outside. */
export async function discordCallback(visit) {
  const { url, now } = visit;
  const note = await readNote(visit);
  const isExpected = note && note.until >= now && url.searchParams.get('state') === note.state;
  const code = url.searchParams.get('code') || '';
  if (!isExpected || !/^[\w.-]{1,200}$/.test(code)) return backWith('failed');

  const profile = await askWhoItIs(visit, code);
  if (!discordId(String(profile?.id))) return backWith('failed');
  const discord = { subject: String(profile.id), name: displayName(profile) };

  if (note.why === 'verify') return verifyWaitingLogin(visit, note, discord);
  if (note.why) return answerOpenLogin(visit, note, discord);
  return logIn(visit, discord);
}

async function readNote(visit) {
  try {
    return await unseal(visit.env.PASSWORD_PEPPER, 'LOGIN', atob(readCookie(visit, 'state')));
  } catch {
    return null;
  }
}

/** The Discord profile behind this one-time code, or null. */
async function askWhoItIs({ env, url }, code) {
  const api = env.DISCORD_API || API;
  try {
    const grant = await fetch(`${api}/oauth2/token`, {
      method: 'POST',
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        authorization: 'Basic ' + btoa(`${env.DISCORD_CLIENT_ID}:${env.DISCORD_CLIENT_SECRET}`),
      },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: callbackAddress(url) }),
    });
    if (!grant.ok) return null;

    const { access_token: token } = await grant.json();
    const profile = await fetch(`${api}/users/@me`, {
      headers: { authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });
    return profile.ok ? await profile.json() : null;
  } catch {
    return null;
  }
}

async function personOf(env, discord) {
  const row = await env.DB.prepare("SELECT person FROM identities WHERE provider = 'discord' AND subject = ?").bind(discord.subject).first();
  return row?.person;
}

/** The right password came first, from this browser; this must be that same person's Discord. */
async function verifyWaitingLogin(visit, note, discord) {
  const { env, now } = visit;
  const held = await waitingLogin(visit);
  if (!held || held.id !== note.session) return backWith('expired');
  if (await personOf(env, discord) !== held.person) return backWith('other');
  const taken = await takeWaiting(visit, held.id);
  if (!taken) return backWith('expired');

  await audit(env, now, { id: held.person, name: discord.name }, 'web', 'login verified', 'with Discord');
  return { to: '/', cookies: await openSession(visit, taken.person, 'password') };
}

/** Confirms or connects. It has to be the login that asked. */
async function answerOpenLogin(visit, note, discord) {
  const { env, now } = visit;
  const user = await whoIs(visit);
  if (!user || user.session !== note.session) return backWith('other');
  if (note.why === 'connect') return backWith(await connectDiscord(env, now, user, discord));

  if (await personOf(env, discord) !== user.id) return backWith('other');
  await markConfirmed(env, now, user).run();
  return backWith('confirmed');
}

/** One Discord per account, and one account per Discord. Gives the word for the page's message. */
async function connectDiscord(env, now, user, { subject, name }) {
  const made = await env.DB.prepare(`INSERT INTO identities (provider, subject, person, name, created) SELECT 'discord', ?1, ?2, ?3, ?4
    WHERE NOT EXISTS (SELECT 1 FROM identities WHERE provider = 'discord' AND person = ?2) ON CONFLICT DO NOTHING RETURNING person`)
    .bind(subject, user.id, name, now).first();
  if (!made) return 'taken';
  await claimOwner(env);
  await audit(env, now, user, 'web', 'Discord connected', name);
  return 'connected';
}

async function logIn(visit, discord) {
  const { env } = visit;
  const known = await personOf(env, discord);
  if (known) await updateDiscordName(env, discord);
  const person = known || await signUp(visit, discord);
  await claimOwner(env);
  // Discord checks new places itself, so its login is the proof and is not held.
  return { to: '/', cookies: await openSession(visit, person, 'discord') };
}

async function updateDiscordName(env, { subject, name }) {
  await env.DB.prepare("UPDATE identities SET name = ? WHERE provider = 'discord' AND subject = ? AND name <> ?").bind(name, subject, name).run();
}

async function signUp({ env, now }, discord) {
  const { subject, name } = discord;
  const id = 'p-' + randomHex(8);
  // Two tabs at once: the identity goes to one of them, and the spare person is never made.
  await env.DB.batch([
    env.DB.prepare("INSERT INTO people (id, name, created) SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM identities WHERE provider = 'discord' AND subject = ?4)")
      .bind(id, name, now, subject),
    env.DB.prepare("INSERT INTO identities (provider, subject, person, name, created) SELECT 'discord', ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM people WHERE id = ?2) ON CONFLICT DO NOTHING")
      .bind(subject, id, name, now),
  ]);
  const person = await personOf(env, discord);
  if (person === id) await audit(env, now, { id, name }, 'web', 'sign up', 'with Discord');
  return person;
}

/** Without a password, the page sends one along: it is set and Discord removed in one step. */
export async function disconnectDiscord(env, now, user, value) {
  const addsPassword = 'key' in value;
  exactly(value, 'op', 'provider', ...(addsPassword ? ['username', 'key'] : []));
  if (value.provider !== 'discord') throw invalidRequest();
  if (addsPassword && !mayAddPassword(user, value)) throw invalidRequest();
  if (!user.password && !addsPassword) throw new Refused('LAST_LOGIN');
  requireConfirmed(user, now);

  const steps = [removeIdentity(env, user)];
  if (addsPassword) steps.unshift(await addPassword(env, now, user, value));
  const answers = (await env.DB.batch(steps)).map(answer => answer.results[0]);
  const removed = answers.at(-1);
  if (addsPassword && !answers[0]) throw new Refused('USERNAME_TAKEN');
  if (!removed) throw new Refused('NOT_FOUND', 404);

  await signOutOthers(env, user);
  await audit(env, now, user, 'web', 'Discord disconnected', `${removed.name}${addsPassword ? ', password added' : ''}, other devices signed out`);
}

function mayAddPassword(user, { username, key }) {
  const isReadable = isKey(key) && isUsername(username);
  const keepsUsername = !user.username || user.username === username;
  return !user.password && isReadable && keepsUsername;
}

async function addPassword(env, now, user, value) {
  const [salt, hash] = await newPassword(env, value.key);
  return env.DB.prepare('UPDATE OR IGNORE people SET username = ?2, password_salt = ?3, password_hash = ?4, password_at = ?5 WHERE id = ?1 AND password_hash IS NULL AND (username IS NULL OR username = ?2) RETURNING id')
    .bind(user.id, value.username, salt, hash, now);
}

// Checked again inside the delete: an account must always keep a way in. The owner stays the owner.
const removeIdentity = (env, user) => env.DB.prepare(`DELETE FROM identities WHERE person = ?1 AND provider = 'discord'
  AND EXISTS (SELECT 1 FROM people WHERE id = ?1 AND password_hash IS NOT NULL) RETURNING name`).bind(user.id);
