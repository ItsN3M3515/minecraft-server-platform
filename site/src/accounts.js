// Who someone is: sign-up, log-in, Discord, devices and the account page.
import { OWNS, ownerDiscord, claimOwner } from './permissions.js';
import { seal, unseal, sha256, randomHex, hmac, same, isKey, storedKey, newPassword } from './crypto.js';
import { audit, limited, Refused } from './actions.js';
import { cleanName, isUsername } from './ranks.js';
import { displayName, API } from './discord.js';
import { playerPart, askCode, checkCode, unlinkPlayer } from './players.js';
import { newPasskey, passkeyFits, newSecret, useCode, b64url, ALGORITHMS } from './proofs.js';
import { suspicions, rememberDevice, deviceCookie, hold, waiting, take, wrongKey, WRONG_WINDOW } from './checks.js';

export const WEEK = 7 * 86400000;
/** Dangerous actions need proof of identity at most this old. */
export const CONFIRMED = 15 * 60000;
const QUARTER = 15 * 60000, HOUR = 3600000;
const loopback = url => ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);

export function cookies(url) {
  // Plain HTTP is only ever the local preview; anywhere else a login cookie must be Secure.
  if (url.protocol === 'https:') return { session: '__Host-session', state: '__Host-login', device: '__Host-device', check: '__Host-check', passkey: '__Host-passkey', flags: 'Path=/; HttpOnly; SameSite=Lax; Secure' };
  if (loopback(url)) return { session: 'session', state: 'login', device: 'device', check: 'check', passkey: 'passkey', flags: 'Path=/; HttpOnly; SameSite=Lax' };
  throw new Refused('INVALID_REQUEST', 400);
}
const cookie = (request, name) => (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1) || '';

/** "Firefox on Linux": enough to recognise your own device, useless for tracking anyone. */
export function deviceName(agent) {
  const a = String(agent || ''), pick = list => list.find(([pattern]) => pattern.test(a))?.[1];
  const browser = pick([[/Edg/, 'Edge'], [/OPR\//, 'Opera'], [/Firefox\/|FxiOS/, 'Firefox'], [/Chrom(e|ium)\/|CriOS/, 'Chrome'], [/Safari\//, 'Safari']]);
  const system = pick([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X|Macintosh/, 'Mac'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux']]);
  return browser && system ? `${browser} on ${system}` : browser || system || 'Unknown device';
}
const country = request => /^[A-Z]{2}$/.test(request.headers.get('cf-ipcountry') || '') && !['XX'].includes(request.headers.get('cf-ipcountry')) ? request.headers.get('cf-ipcountry') : null;
// Used only to count tries. Keyed, so the counter table does not reveal addresses.
const visitor = async (env, request) => (await hmac(env.PASSWORD_PEPPER, 'ip:' + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 32);

export async function whoIs(request, env, url, now) {
  ownerDiscord(env);
  const token = cookie(request, cookies(url).session);
  if (!isKey(token)) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare(`SELECT p.id, p.name, p.username, p.password_hash IS NOT NULL AS password, r.name AS role, s.id AS session, s.seen, s.verified, ${OWNS('p.id')} AS owner,
      (SELECT name FROM players WHERE person = p.id) AS player, EXISTS (SELECT 1 FROM passkeys WHERE person = p.id) AS passkey
    FROM sessions s JOIN people p ON p.id = s.person LEFT JOIN roles r ON r.id = p.role_id WHERE s.hash = ?1 AND s.expires > ?2`).bind(hash, now).first();
  if (!row) return null;
  if (now - row.seen > HOUR) await env.DB.prepare('UPDATE sessions SET seen = ? WHERE hash = ?').bind(now, hash).run();
  // The page gets the csrf value and must send it back; another site can't read it.
  return { id: row.id, name: row.name, username: row.username, password: !!row.password, passkey: !!row.passkey, owner: !!row.owner, player: row.player, hash, session: row.session, verified: row.verified,
    csrf: await sha256('csrf:' + token), rank: row.owner ? 'Owner' : row.role || 'Visitor' };
}
export function confirmed(user, now) {
  if (now - user.verified > CONFIRMED) throw new Refused('CONFIRM_REQUIRED', 403);
}

/** Gives the cookies to set. */
async function openSession(request, env, url, now, person, how) {
  const known = cookie(request, cookies(url).device), browser = isKey(known) ? known : randomHex(32);
  const c = cookies(url), token = randomHex(32), session = randomHex(8), device = deviceName(request.headers.get('user-agent')), from = country(request);
  await env.DB.batch([
    // This browser's earlier login ends here, whoever it belonged to.
    env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(await sha256(cookie(request, c.session))),
    env.DB.prepare('INSERT INTO sessions (hash, id, person, created, seen, verified, expires, device, country) VALUES (?1, ?2, ?3, ?4, ?4, ?4, ?5, ?6, ?7)')
      .bind(await sha256(token), session, person, now, now + WEEK, device, from),
    env.DB.prepare('INSERT INTO logins (person, at, how, device, country, session) VALUES (?, ?, ?, ?, ?, ?)').bind(person, now, how, device, from, session),
    env.DB.prepare('UPDATE people SET last_login = ? WHERE id = ?').bind(now, person),
    ...rememberDevice(env, now, person, await sha256(browser), session),
    // Let in, so earlier wrong passwords from this place no longer count.
    env.DB.prepare("DELETE FROM limits WHERE key = 'wrong:' || (SELECT lower(username) FROM people WHERE id = ?) || ':' || ?").bind(person, await visitor(env, request)),
  ]);
  return [`${c.session}=${token}; ${c.flags}; Max-Age=${WEEK / 1000}`, deviceCookie(c, browser), `${c.check}=; ${c.flags}; Max-Age=0`];
}
/** A browser that was already logged in before browsers were remembered. Gives its cookie, or nothing. */
export async function adoptDevice(request, env, url, now, user) {
  const c = cookies(url);
  if (cookie(request, c.device)) return [];
  const browser = randomHex(32);
  await env.DB.batch(rememberDevice(env, now, user.id, await sha256(browser), user.session));
  return [deviceCookie(c, browser)];
}

// The browser turns the password into `key` with a slow hash (PBKDF2, 600,000 rounds), so the password itself never travels.
async function passwordFits(env, row, key) {
  const real = row?.password_hash ? row : null;
  // An unknown name costs the same work as a wrong password.
  const right = same(await storedKey(env, real?.password_salt ?? '0'.repeat(32), key), real?.password_hash ?? '0'.repeat(64));
  return right && real !== null;
}

/** Turnstile, when both its keys are configured. Then no answer means no entry. */
async function human(env, request, url, token, action) {
  if (!env.TURNSTILE_SECRET && !env.TURNSTILE_SITE_KEY) return;
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) throw new Error('TURNSTILE_NOT_CONFIGURED');
  if (typeof token !== 'string' || !token || token.length > 2048) throw new Refused('CHECK_FAILED', 403);
  let result;
  try {
    const r = await fetch(env.TURNSTILE_VERIFY || 'https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, ...(request.headers.get('cf-connecting-ip') ? { remoteip: request.headers.get('cf-connecting-ip') } : {}) }) });
    result = await r.json();
  } catch { throw new Refused('CHECK_DOWN', 503); }
  if (result?.success !== true || result.hostname !== url.hostname || result.action !== action) throw new Refused('CHECK_FAILED', 403);
}

const exactly = (value, ...keys) => { if (Object.keys(value).sort().join() !== keys.sort().join()) throw new Refused('INVALID_REQUEST', 400); };

export async function signup(request, env, url, now, value) {
  exactly(value, 'username', 'name', 'key', 'check');
  const name = cleanName(value.name, 40);
  if (!isUsername(value.username) || !isKey(value.key)) throw new Refused('INVALID_REQUEST', 400);
  if (await limited(env, 'signup:' + await visitor(env, request), now, 10, HOUR)) throw new Refused('TOO_MANY', 429);
  await human(env, request, url, value.check, 'signup');
  const id = 'p-' + randomHex(8), [salt, hash] = await newPassword(env, value.key);
  const made = await env.DB.prepare('INSERT INTO people (id, name, created, username, password_salt, password_hash, password_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?3) ON CONFLICT DO NOTHING RETURNING id')
    .bind(id, name, now, value.username, salt, hash).first();
  if (!made) throw new Refused('USERNAME_TAKEN');
  await audit(env, now, { id, name }, 'web', 'sign up', `username ${value.username}`);
  return openSession(request, env, url, now, id, 'signup');
}

export async function passwordLogin(request, env, url, now, value) {
  exactly(value, 'username', 'key', 'check');
  if (!isUsername(value.username) || !isKey(value.key)) throw new Refused('WRONG_LOGIN', 403);
  // Per name and place, so a stranger's wrong guesses do not lock a friend out; then wider nets.
  const from = await visitor(env, request), name = value.username.toLowerCase(), mine = `login:${name}:${from}`;
  if (await limited(env, mine, now, 10, QUARTER) || await limited(env, 'login-from:' + from, now, 30, QUARTER) || await limited(env, 'login-to:' + name, now, 100, HOUR)) throw new Refused('TOO_MANY', 429);
  await human(env, request, url, value.check, 'login');
  const row = await env.DB.prepare('SELECT id, name, password_salt, password_hash FROM people WHERE username = ?').bind(value.username).first();
  const wrong = wrongKey(name, from), c = cookies(url);
  if (!await passwordFits(env, row, value.key)) { await limited(env, wrong, now, Infinity, WRONG_WINDOW); throw new Refused('WRONG_LOGIN', 403); }
  await env.DB.prepare('DELETE FROM limits WHERE key = ?').bind(mine).run();
  const at = country(request), device = deviceName(request.headers.get('user-agent'));
  const why = await suspicions(env, now, row.id, { token: cookie(request, c.device), country: at, wrong });
  if (why.length) {
    const held = await hold(env, now, c, cookie(request, c.check), { person: row.id, device, country: at, why });
    await audit(env, now, row, 'web', 'suspicious login', `${why.join(', ')}: ${device}${at ? ', ' + at : ''}`);
    return { held: true, cookies: [held] };
  }
  return { cookies: await openSession(request, env, url, now, row.id, 'password') };
}
/** The page of a waiting login asks this. Once approved, it opens the login. */
export async function heldLogin(request, env, url, now) {
  const found = await waiting(env, now, cookie(request, cookies(url).check));
  if (!found) return { state: 'gone' };
  if (!found.approved) return { state: 'waiting', discord: !!found.discord, passkey: !!found.passkey, authenticator: !!found.authenticator };
  const taken = await take(env, now, found.id, true);
  return taken ? { state: 'open', cookies: await openSession(request, env, url, now, taken.person, 'password') } : { state: 'gone' };
}

/** The code of an authenticator app lets this browser's waiting login in. */
export async function codeLogin(request, env, url, now, value) {
  exactly(value, 'code');
  const found = await waiting(env, now, cookie(request, cookies(url).check));
  if (!found) throw new Refused('LOGIN_GONE', 404);
  await useCode(env, now, found.person, value.code, 1);
  const taken = await take(env, now, found.id, false);
  if (!taken) throw new Refused('LOGIN_GONE', 404);
  const person = await env.DB.prepare('SELECT id, name FROM people WHERE id = ?').bind(taken.person).first();
  await audit(env, now, person, 'web', 'login verified', 'with an authenticator app');
  return openSession(request, env, url, now, taken.person, 'password');
}

// --- Passkeys ---
// The question travels in a sealed cookie, so asking costs no database write; answering uses it up.
const PASSKEYS = 10, ASKED = 5 * 60000;
/** `user` is null for a login: the device itself then offers the passkeys it has for this site. */
export async function passkeyQuestion(env, url, now, user, value) {
  exactly(value, 'for');
  if (!(user ? ['add', 'confirm'] : ['login']).includes(value.for)) throw new Refused('INVALID_REQUEST', 400);
  const mine = user ? (await env.DB.prepare('SELECT id FROM passkeys WHERE person = ?').bind(user.id).all()).results.map(r => r.id) : [];
  if (value.for === 'add') { confirmed(user, now); if (mine.length >= PASSKEYS) throw new Refused('PASSKEYS_FULL'); }
  if (value.for === 'confirm' && !mine.length) throw new Refused('NOT_FOUND', 404);
  const c = cookies(url), challenge = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const note = btoa(await seal(env.PASSWORD_PEPPER, 'PASSKEY', { challenge, why: value.for, session: user?.session ?? null, until: now + ASKED }));
  return { cookies: [`${c.passkey}=${note}; ${c.flags}; Max-Age=${ASKED / 1000}`],
    question: { challenge, site: url.hostname, passkeys: mine, ...(value.for === 'add' ? { algorithms: ALGORITHMS, person: { id: b64url(new TextEncoder().encode(user.id)), name: user.username || user.name, shown: user.name } } : {}) } };
}
async function questionOf(request, env, url, now, why, user) {
  let note = null; try { note = await unseal(env.PASSWORD_PEPPER, 'PASSKEY', atob(cookie(request, cookies(url).passkey))); } catch {}
  if (!note || note.why !== why || note.until < now || note.session !== (user?.session ?? null)) throw new Refused('PASSKEY_FAILED', 403);
  // Used up, right or wrong, so an answer seen once is worth nothing.
  if (await limited(env, 'asked:' + note.challenge, now, 1, ASKED)) throw new Refused('PASSKEY_FAILED', 403);
  return note.challenge;
}
/** Whose passkey answered. Every failure looks the same from outside. */
async function passkeyPerson(request, env, url, now, why, user, value) {
  exactly(value, 'id', 'client', 'auth', 'signature');
  const challenge = await questionOf(request, env, url, now, why, user);
  const row = typeof value.id === 'string' ? await env.DB.prepare('SELECT id, person, key, alg FROM passkeys WHERE id = ?').bind(value.id).first() : null;
  const fits = row && (!user || row.person === user.id) && await passkeyFits(url, challenge, value, row);
  // A counter that stands still or goes back means a copied security key. Phones always say 0.
  const used = fits && await env.DB.prepare('UPDATE passkeys SET count = ?2, used = ?3 WHERE id = ?1 AND (count < ?2 OR (count = 0 AND ?2 = 0)) RETURNING person').bind(row.id, fits.count, now).first();
  if (!used) throw new Refused('PASSKEY_FAILED', 403);
  return used.person;
}
/** A passkey is the device and its finger, face or PIN together, so this login is not held. */
export async function passkeyLogin(request, env, url, now, value) {
  if (await limited(env, 'passkey-from:' + await visitor(env, request), now, 30, QUARTER)) throw new Refused('TOO_MANY', 429);
  const person = await passkeyPerson(request, env, url, now, 'login', null, value);
  const held = await waiting(env, now, cookie(request, cookies(url).check));
  if (held && held.person === person) await take(env, now, held.id, false);
  return openSession(request, env, url, now, person, 'passkey');
}
export async function passkeyConfirm(request, env, url, now, user, value) {
  await passkeyPerson(request, env, url, now, 'confirm', user, value);
  await env.DB.prepare('UPDATE sessions SET verified = ? WHERE hash = ?').bind(now, user.hash).run();
}
export async function passkeyAdd(request, env, url, now, user, value) {
  exactly(value, 'id', 'client', 'auth', 'key', 'alg');
  confirmed(user, now);
  const made = await newPasskey(url, await questionOf(request, env, url, now, 'add', user), value), name = deviceName(request.headers.get('user-agent'));
  const done = await env.DB.prepare(`INSERT INTO passkeys (id, person, key, alg, count, name, created) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
    WHERE (SELECT COUNT(*) FROM passkeys WHERE person = ?2) < ${PASSKEYS} ON CONFLICT DO NOTHING RETURNING id`).bind(made.id, user.id, made.key, made.alg, made.count, name, now).first();
  if (!done) throw new Refused('PASSKEY_FAILED', 403);
  await audit(env, now, user, 'web', 'passkey added', name);
}

/** "Is it still you?" before a dangerous action. */
export async function confirmPassword(env, now, user, value) {
  exactly(value, 'key');
  if (!isKey(value.key)) throw new Refused('INVALID_REQUEST', 400);
  if (!user.password) throw new Refused('NO_PASSWORD');
  if (await limited(env, 'confirm:' + user.id, now, 10, QUARTER)) throw new Refused('TOO_MANY', 429);
  const row = await env.DB.prepare('SELECT password_salt, password_hash FROM people WHERE id = ?').bind(user.id).first();
  if (!await passwordFits(env, row, value.key)) throw new Refused('WRONG_PASSWORD', 403);
  await env.DB.batch([env.DB.prepare('UPDATE sessions SET verified = ? WHERE hash = ?').bind(now, user.hash), env.DB.prepare('DELETE FROM limits WHERE key = ?').bind('confirm:' + user.id)]);
}

// --- Discord ---
// The sealed cookie remembers why this browser went to Discord, and for which login.
export async function discordLogin(request, env, url, now) {
  const c = cookies(url), why = ['confirm', 'connect', 'verify'].find(x => x === url.searchParams.get('for')) ?? null, user = why && why !== 'verify' ? await whoIs(request, env, url, now) : null;
  const held = why === 'verify' ? await waiting(env, now, cookie(request, c.check)) : null;
  if (why && !user && !held) throw new Refused('LOGIN_REQUIRED', 401);
  if (why === 'connect') confirmed(user, now);
  const state = randomHex(16), to = new URL(env.DISCORD_AUTHORIZE || 'https://discord.com/oauth2/authorize');
  to.search = new URLSearchParams({ response_type: 'code', client_id: env.DISCORD_CLIENT_ID, scope: 'identify', state, redirect_uri: url.origin + '/auth/callback', prompt: why ? 'consent' : 'none' });
  const note = btoa(await seal(env.PASSWORD_PEPPER, 'LOGIN', { state, why, session: user?.session ?? held?.id ?? null, until: now + 600000 }));
  return { to: to.href, cookie: `${c.state}=${note}; ${c.flags}; Max-Age=600` };
}
/** Gives { to, cookies }. Every failure looks the same from outside. */
export async function discordCallback(request, env, url, now) {
  const failed = { to: '/?login=failed' }, code = url.searchParams.get('code') || '';
  let note = null; try { note = await unseal(env.PASSWORD_PEPPER, 'LOGIN', atob(cookie(request, cookies(url).state))); } catch {}
  if (!note || note.until < now || url.searchParams.get('state') !== note.state || !/^[\w.-]{1,200}$/.test(code)) return failed;
  let found;
  try {
    const grant = await fetch(`${env.DISCORD_API || API}/oauth2/token`, { method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + btoa(`${env.DISCORD_CLIENT_ID}:${env.DISCORD_CLIENT_SECRET}`) },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: url.origin + '/auth/callback' }) });
    if (!grant.ok) return failed;
    const { access_token: token } = await grant.json();
    const me = await fetch(`${env.DISCORD_API || API}/users/@me`, { headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) });
    found = me.ok ? await me.json() : null;
  } catch { return failed; }
  if (!/^\d{17,20}$/.test(String(found?.id))) return failed;
  const name = displayName(found), subject = String(found.id);
  const known = () => env.DB.prepare("SELECT person FROM identities WHERE provider = 'discord' AND subject = ?").bind(subject).first();
  if (note.why === 'verify') {
    // The right password came first, from this browser; this must be that same person's Discord.
    const held = await waiting(env, now, cookie(request, cookies(url).check));
    if (!held || held.id !== note.session) return { to: '/?login=expired' };
    if ((await known())?.person !== held.person) return { to: '/?login=other' };
    const taken = await take(env, now, held.id, false);
    if (!taken) return { to: '/?login=expired' };
    await audit(env, now, { id: held.person, name }, 'web', 'login verified', 'with Discord');
    return { to: '/', cookies: await openSession(request, env, url, now, taken.person, 'password') };
  }
  if (note.why) {
    // It has to be the login that asked.
    const user = await whoIs(request, env, url, now);
    if (!user || user.session !== note.session) return { to: '/?login=other' };
    if (note.why === 'connect') return { to: '/?login=' + await connectDiscord(env, now, user, subject, name) };
    if ( (await known())?.person !== user.id) return { to: '/?login=other' };
    await env.DB.prepare('UPDATE sessions SET verified = ? WHERE hash = ?').bind(now, user.hash).run();
    return { to: '/?login=confirmed' };
  }
  let person = (await known())?.person;
  if (!person) {
    const id = 'p-' + randomHex(8);
    // Two tabs at once: the identity goes to one of them, and the spare person is never made.
    await env.DB.batch([
      env.DB.prepare("INSERT INTO people (id, name, created) SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM identities WHERE provider = 'discord' AND subject = ?4)").bind(id, name, now, subject),
      env.DB.prepare("INSERT INTO identities (provider, subject, person, name, created) SELECT 'discord', ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM people WHERE id = ?2) ON CONFLICT DO NOTHING").bind(subject, id, name, now),
    ]);
    person = (await known()).person;
    if (person === id) await audit(env, now, { id, name }, 'web', 'sign up', 'with Discord');
  } else await env.DB.prepare("UPDATE identities SET name = ? WHERE provider = 'discord' AND subject = ? AND name <> ?").bind(name, subject, name).run();
  await claimOwner(env);
  // Discord checks new places itself, so its login is the proof and is not held.
  return { to: '/', cookies: await openSession(request, env, url, now, person, 'discord') };
}

/** One Discord per account, and one account per Discord. Gives the word for the page's message. */
async function connectDiscord(env, now, user, subject, name) {
  const made = await env.DB.prepare(`INSERT INTO identities (provider, subject, person, name, created) SELECT 'discord', ?1, ?2, ?3, ?4
    WHERE NOT EXISTS (SELECT 1 FROM identities WHERE provider = 'discord' AND person = ?2) ON CONFLICT DO NOTHING RETURNING person`).bind(subject, user.id, name, now).first();
  if (!made) return 'taken';
  await claimOwner(env);
  await audit(env, now, user, 'web', 'Discord connected', name);
  return 'connected';
}

// --- Account page ---
export async function account(env, now, user) {
  const [me, connected, devices, logins, passkeys, authenticator] = (await env.DB.batch([
    env.DB.prepare('SELECT name, username, created, password_at FROM people WHERE id = ?').bind(user.id),
    env.DB.prepare('SELECT provider, name, created FROM identities WHERE person = ? ORDER BY created').bind(user.id),
    env.DB.prepare('SELECT id, device, country, created, seen FROM sessions WHERE person = ? AND expires > ? ORDER BY seen DESC LIMIT 50').bind(user.id, now),
    // A login still signed in carries its device id, so the page can sign it out from the list.
    env.DB.prepare(`SELECT l.at, l.how, l.device, l.country, s.id AS session FROM logins l LEFT JOIN sessions s ON s.id = l.session AND s.person = l.person AND s.expires > ?3
      WHERE l.person = ?1 AND l.at > ?2 ORDER BY l.id DESC LIMIT 50`).bind(user.id, now - 90 * 86400000, now),
    env.DB.prepare('SELECT id, name, created, used FROM passkeys WHERE person = ? ORDER BY created').bind(user.id),
    env.DB.prepare('SELECT created FROM authenticators WHERE person = ? AND ready = 1').bind(user.id),
  ])).map(r => r.results);
  return { name: me[0].name, username: me[0].username, rank: user.rank, created: me[0].created, passwordAt: me[0].password_at, ...await playerPart(env, now, user.id),
    connected, passkeys, authenticator: authenticator[0] ?? null, devices: devices.map(d => ({ ...d, here: d.id === user.session })), logins: logins.map(({ session, ...l }) => ({ ...l, ...(session ? { session, here: session === user.session } : {}) })) };
}
// Signed out from elsewhere means not trusted any more: that browser is checked again next time.
const signOutOthers = (db, user) => db.batch([
  db.prepare('DELETE FROM sessions WHERE person = ? AND hash <> ?').bind(user.id, user.hash),
  db.prepare('DELETE FROM devices WHERE person = ? AND session IS NOT ?').bind(user.id, user.session),
  db.prepare('DELETE FROM checks WHERE person = ?').bind(user.id),
]);
export async function changeAccount(env, now, user, value) {
  const db = env.DB, note = (event, detail) => audit(env, now, user, 'web', event, detail);
  switch (value.op) {
    case 'name': {
      exactly(value, 'op', 'name');
      const name = cleanName(value.name, 40);
      await db.prepare('UPDATE people SET name = ? WHERE id = ?').bind(name, user.id).run();
      if (name !== user.name) await note('name change', `${user.name} is now ${name}`);
      break;
    }
    case 'password': {
      exactly(value, 'op', 'username', 'key');
      if (!isKey(value.key) || !isUsername(value.username)) throw new Refused('INVALID_REQUEST', 400);
      confirmed(user, now);
      // The browser mixes the username into the key, so the name is chosen once and then stays.
      if (user.username && value.username !== user.username) throw new Refused('INVALID_REQUEST', 400);
      const [salt, hash] = await newPassword(env, value.key);
      const done = await db.prepare('UPDATE OR IGNORE people SET username = ?2, password_salt = ?3, password_hash = ?4, password_at = ?5 WHERE id = ?1 AND (username IS NULL OR username = ?2) RETURNING id')
        .bind(user.id, value.username, salt, hash, now).first();
      if (!done) throw new Refused('USERNAME_TAKEN');
      await signOutOthers(db, user);
      await note(user.password ? 'password changed' : 'password added', 'other devices signed out');
      break;
    }
    case 'disconnect': {
      // Without a password, the page sends one along: it is set and Discord removed in one step.
      const adding = 'key' in value;
      exactly(value, 'op', 'provider', ...(adding ? ['username', 'key'] : []));
      if (value.provider !== 'discord' || (adding && (user.password || !isKey(value.key) || !isUsername(value.username) || (user.username && value.username !== user.username)))) throw new Refused('INVALID_REQUEST', 400);
      if (!user.password && !adding) throw new Refused('LAST_LOGIN', 409);
      confirmed(user, now);
      const steps = [];
      if (adding) {
        const [salt, hash] = await newPassword(env, value.key);
        steps.push(db.prepare('UPDATE OR IGNORE people SET username = ?2, password_salt = ?3, password_hash = ?4, password_at = ?5 WHERE id = ?1 AND password_hash IS NULL AND (username IS NULL OR username = ?2) RETURNING id')
          .bind(user.id, value.username, salt, hash, now));
      }
      // Checked again inside the delete: an account must always keep a way in. The owner stays the owner.
      steps.push(db.prepare(`DELETE FROM identities WHERE person = ?1 AND provider = 'discord'
        AND EXISTS (SELECT 1 FROM people WHERE id = ?1 AND password_hash IS NOT NULL) RETURNING name`).bind(user.id));
      const done = (await db.batch(steps)).map(r => r.results[0]), gone = done.at(-1);
      if (adding && !done[0]) throw new Refused('USERNAME_TAKEN');
      if (!gone) throw new Refused(user.password || adding ? 'NOT_FOUND' : 'LAST_LOGIN', user.password || adding ? 404 : 409);
      await signOutOthers(db, user);
      await note('Discord disconnected', `${gone.name}${adding ? ', password added' : ''}, other devices signed out`);
      break;
    }
    case 'sign-out': {
      exactly(value, 'op', 'device');
      if (typeof value.device !== 'string') throw new Refused('INVALID_REQUEST', 400);
      const gone = await db.prepare('DELETE FROM sessions WHERE person = ? AND id = ? AND hash <> ? RETURNING device').bind(user.id, value.device, user.hash).first();
      if (!gone) throw new Refused('NOT_FOUND', 404);
      await db.prepare('DELETE FROM devices WHERE person = ? AND session = ?').bind(user.id, value.device).run();
      break;
    }
    case 'passkey-remove': {
      exactly(value, 'op', 'passkey');
      if (typeof value.passkey !== 'string') throw new Refused('INVALID_REQUEST', 400);
      confirmed(user, now);
      const gone = await db.prepare('DELETE FROM passkeys WHERE person = ? AND id = ? RETURNING name').bind(user.id, value.passkey).first();
      if (!gone) throw new Refused('NOT_FOUND', 404);
      await signOutOthers(db, user);
      await note('passkey removed', `${gone.name}, other devices signed out`);
      break;
    }
    case 'authenticator-start': {
      exactly(value, 'op');
      confirmed(user, now);
      const { secret, stored } = await newSecret(env, user.id);
      // A connected app stays as it is until it is disconnected; an unfinished one starts again.
      const made = await db.prepare('INSERT INTO authenticators (person, secret, created) VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET secret = ?2, created = ?3 WHERE ready = 0 RETURNING person').bind(user.id, stored, now).first();
      if (!made) throw new Refused('INVALID_REQUEST', 400);
      return { secret };   // shown this once
    }
    case 'authenticator-finish': {
      exactly(value, 'op', 'code');
      confirmed(user, now);
      await useCode(env, now, user.id, value.code, 0);
      await note('authenticator app connected', '');
      break;
    }
    case 'authenticator-remove': {
      exactly(value, 'op');
      confirmed(user, now);
      if (!await db.prepare('DELETE FROM authenticators WHERE person = ? RETURNING person').bind(user.id).first()) throw new Refused('NOT_FOUND', 404);
      await note('authenticator app disconnected', '');
      break;
    }
    case 'player-ask': exactly(value, 'op', 'player'); await askCode(env, now, user, value.player); break;
    case 'player-code': exactly(value, 'op', 'code'); await checkCode(env, now, user, value.code); break;
    case 'player-unlink': {
      exactly(value, 'op');
      const gone = await unlinkPlayer(env, user.id);
      if (!gone) throw new Refused('NOT_FOUND', 404);
      await note('player unlinked', gone);
      break;
    }
    case 'sign-out-others': exactly(value, 'op'); await signOutOthers(db, user); break;
    default: throw new Refused('INVALID_REQUEST', 400);
  }
}
