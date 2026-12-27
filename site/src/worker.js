// The entry point: finds the page that was asked for and turns refusals into answers.
// Static files are served by server/app.mjs; only /api, /auth and /discord reach this code.
import { RANKS } from './permissions.js';
import { Refused, invalidRequest } from './refused.js';
import { json, done, refuse, redirect } from './responses.js';
import { readOwnForm, readChange, requireSender, requireLogin, requirePermission, SMALL_FORM, PASSKEY_FORM } from './requests.js';
import { forgetCookie } from './visitor.js';
import { requireConfirmed, signOut } from './sessions.js';
import { signup, passwordLogin, confirmPassword } from './passwords.js';
import { heldLogin, codeLogin } from './checks.js';
import { passkeyQuestion, passkeyLogin, passkeyConfirm, passkeyAdd } from './passkeys.js';
import { discordLogin, discordCallback } from './discord-login.js';
import { account, changeAccount } from './accounts.js';
import { state, gameVersion } from './state.js';
import { readFact } from './facts.js';
import { listActivity } from './activity.js';
import { requestAction } from './actions.js';
import { purge } from './purge.js';
import { listRanks } from './ranks.js';
import { changeRanks } from './rank-changes.js';
import { relay, relayRoute } from './relay.js';
import { hostReport } from './host-report.js';
import { interaction, notify } from './discord.js';

const CATALOG_FRESH = 75 * 60000;

const PAGES = {
  'GET /api/state': state,
  'GET /api/boards': async ({ env }) => json(await fact(env, 'boards')),
  'GET /api/skins': async ({ env }) => json(await fact(env, 'skins')),
  'GET /api/server': serverPage,
  'GET /api/console-catalog': consoleCatalog,
  'GET /api/activity': activityPage,
  'POST /api/action': startAction,

  'GET /api/ranks': ranksPage,
  'POST /api/ranks': changeRanksPage,

  'POST /api/signup': async visit => done(await signup(visit, await readOwnForm(visit))),
  'POST /api/login': logInWithPassword,
  // A POST: it can open a login, and another site must not be able to make a browser do that.
  'POST /api/login/held': checkHeldLogin,
  'POST /api/login/code': async visit => done(await codeLogin(visit, await readOwnForm(visit, SMALL_FORM))),
  'POST /api/confirm': confirmWithPassword,
  'POST /auth/logout': logOut,

  // Asking first: for a login nobody is known yet, the other two need the login that asks.
  'POST /api/passkey/login-question': askForLogin,
  'POST /api/passkey/question': askLoggedIn,
  'POST /api/passkey/login': async visit => done(await passkeyLogin(visit, await readOwnForm(visit, PASSKEY_FORM))),
  'POST /api/passkey/confirm': confirmWithPasskey,
  'POST /api/passkey/add': addPasskey,

  'GET /auth/login': goToDiscord,
  'GET /auth/callback': backFromDiscord,

  'GET /api/account': accountPage,
  'POST /api/account': changeAccountPage,

  'POST /discord': ({ request, env, now }) => interaction(request, env, now),
  'POST /api/host': thenTellDiscord(hostReport),
};

export default {
  async fetch(request, env, context) {
    try {
      return await answer(request, env, context);
    } catch (error) {
      if (error instanceof Refused) return refuse(error.code, error.status);
      console.error('request failed', error?.message);
      return refuse('INTERNAL', 500);
    }
  },

  async scheduled(event, env) {
    await purge(env, clock(env));
  },
};

// The tests bring their own clock.
const clock = env => env.NOW?.() ?? Date.now();

async function answer(request, env, context) {
  const url = new URL(request.url);
  const visit = { request, env, url, now: clock(env) };
  const panelRoute = relayRoute(request.method, url.pathname);
  if (panelRoute) return panelPage(visit, panelRoute);

  const page = `${request.method} ${url.pathname}`;
  if (!Object.hasOwn(PAGES, page)) return refuse('NOT_FOUND', 404);
  return PAGES[page](visit, context);
}

/** A page of the full panel, answered by the host. */
async function panelPage(visit, route) {
  const { request } = visit;
  // A download is a plain link, so the browser itself has to say it was followed from this site.
  if (route.isDownload && request.headers.get('sec-fetch-site') !== 'same-origin') throw new Refused('INVALID_REQUEST', 403);

  const type = route.isUpload ? 'application/octet-stream' : 'application/json';
  const user = route.isChange ? await requireSender(visit, type) : await requireLogin(visit);
  return relay(visit, route, user);
}

async function fact(env, key) {
  const found = await readFact(env, key);
  return found && { ...found.value, observed: found.observed };
}

async function serverPage({ env }) {
  return json({
    mods: await fact(env, 'mods'),
    rules: await fact(env, 'rules'),
    settings: await fact(env, 'settings'),
  });
}

/** The commands the console can complete: the host's own list while it is fresh, else the one shipped with the site. */
async function consoleCatalog(visit) {
  const { env, now } = visit;
  await requirePermission(visit, 'console.use');
  const live = await readFact(env, 'catalog');
  const version = await gameVersion(env);
  const isLiveUsable = live && live.value.version === version && now - live.received < CATALOG_FRESH;
  if (isLiveUsable) return json(live.value);

  const shipped = env.CONSOLE_CATALOG;
  const isShippedUsable = shipped && version === shipped.version;
  return json(isShippedUsable ? shipped : null);
}

async function activityPage(visit) {
  await requirePermission(visit, 'activity.view');
  return json({ entries: await listActivity(visit.env) });
}

async function startAction(visit) {
  const { env, now } = visit;
  const { user, value } = await readChange(visit);
  const hasUnknownField = Object.keys(value).some(field => !['id', 'kind', 'countdown'].includes(field));
  if (hasUnknownField || typeof value.id !== 'string') throw invalidRequest();
  await requestAction(env, now, { id: 'web:' + value.id, kind: value.kind, actor: user, via: 'web', confirmed: value.countdown === true });
  return state(visit);
}

async function ranksPage(visit) {
  const user = await requirePermission(visit, RANKS);
  return json(await listRanks(visit.env, visit.now, user));
}

async function changeRanksPage(visit) {
  const { env, now } = visit;
  await requirePermission(visit, RANKS);
  const { user, value } = await readChange(visit);
  requireConfirmed(user, now);
  return json(await changeRanks(env, now, user, value));
}

async function logInWithPassword(visit) {
  const { held, cookies } = await passwordLogin(visit, await readOwnForm(visit));
  return held ? json({ held: true }, { status: 202, cookies }) : done(cookies);
}

async function checkHeldLogin(visit) {
  await readOwnForm(visit, SMALL_FORM);
  const { cookies, ...found } = await heldLogin(visit);
  return json(found, { cookies });
}

async function confirmWithPassword(visit) {
  const { user, value } = await readChange(visit);
  await confirmPassword(visit.env, visit.now, user, value);
  return done();
}

async function logOut(visit) {
  const { user } = await readChange(visit);
  await signOut(visit.env, user);
  return done([forgetCookie(visit, 'session')]);
}

async function askForLogin(visit) {
  const { question, cookies } = await passkeyQuestion(visit, null, await readOwnForm(visit, SMALL_FORM));
  return json(question, { cookies });
}

async function askLoggedIn(visit) {
  const { user, value } = await readChange(visit);
  const { question, cookies } = await passkeyQuestion(visit, user, value);
  return json(question, { cookies });
}

async function confirmWithPasskey(visit) {
  const { user, value } = await readChange(visit, PASSKEY_FORM);
  await passkeyConfirm(visit, user, value);
  return done();
}

async function addPasskey(visit) {
  const { user, value } = await readChange(visit, PASSKEY_FORM);
  await passkeyAdd(visit, user, value);
  return json(await account(visit.env, visit.now, user));
}

async function goToDiscord(visit) {
  const { to, cookie } = await discordLogin(visit);
  return redirect(to, [cookie]);
}

async function backFromDiscord(visit) {
  const { to, cookies = [] } = await discordCallback(visit);
  return redirect(to, [forgetCookie(visit, 'state'), ...cookies]);
}

async function accountPage(visit) {
  const user = await requireLogin(visit);
  return json(await account(visit.env, visit.now, user));
}

async function changeAccountPage(visit) {
  const { env, now } = visit;
  const { user, value } = await readChange(visit);
  const shownOnce = await changeAccount(env, now, user, value);
  return json({ ...await account(env, now, user), ...shownOnce });
}

/** The host's report may have finished an action, so the bot's message is brought up to date after the answer. */
function thenTellDiscord(report) {
  return async (visit, context) => {
    const response = await report(visit);
    context.waitUntil(notify(visit.env, visit.now));
    return response;
  };
}
