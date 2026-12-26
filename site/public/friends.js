// Login says who someone is; their site rank says what they may do.
// Public pages read the Worker's last copy of the host's reports, so they also show (with
// their age) while the host sleeps. Everything else is asked live through the Worker, which
// checks the permission; the host checks it again. Hiding a page here is only good manners.
import { createAccount } from './account.js';
import { comeBackFromDiscord } from './friends/back-from-discord.js';
import { EXAMPLE_ADDRESS, EXAMPLE_RANKS } from './friends/example-data.js';
import { loadingView } from './friends/page-parts.js';
import { createPowerControls } from './friends/power-controls.js';
import { createPublishedCopies } from './friends/published-copies.js';
import { createRankPages } from './friends/rank-pages.js';
import { createRequests } from './friends/requests.js';
import { createServerStatus } from './friends/server-status.js';
import { createSession } from './friends/session.js';

export { EXAMPLE_RANKS };

const parameters = new URLSearchParams(location.search);
export const friendsSite = document.documentElement.dataset.site === 'friends' || parameters.get('site') === 'friends';

const PUBLIC_PAGES = ['overview', 'map', 'players', 'leaderboard', 'settings', 'mods'];
const PAGE_PERMISSIONS = {
  console: 'console.view',
  files: 'files.read',
  backups: 'backups.view',
  activity: 'activity.view',
  ranks: 'ranks.manage',
  accounts: 'ranks.manage',
};
// A proof must last this much longer before an upload or a trip to Discord starts.
const FRESH_MARGIN_MS = 120000;

export function createFriends({ example, onChange }) {
  comeBackFromDiscord(parameters);

  const session = createSession(example);
  // The page tells later how it reads the server's state; see setStateView.
  let readServerState = () => ({ id: 'unavailable', online: null });
  let scenario = 'running';

  const requests = createRequests({ csrf: session.csrf, confirmIdentity: () => account.confirmIdentity() });
  const status = createServerStatus({ session, get: requests.get });
  const power = createPowerControls({ session, post: requests.post, onChange });
  const copies = createPublishedCopies({
    session,
    get: requests.get,
    isRunning: () => readServerState().id === 'running',
  });
  const account = createAccount({
    example,
    me: session.me,
    ready: session.isReady,
    get: requests.get,
    post: requests.post,
    refresh: refreshPage,
    fresh,
    turnstile: () => session.state?.turnstile,
    simulation: () => Boolean(session.state?.simulation),
  });
  const pages = createRankPages({ session, requests, onPlayerChange: refreshPage });

  async function refreshPage() {
    await status.refresh();
    onChange();
  }

  // Before an upload, or leaving for Discord: a refusal halfway would waste all of it.
  async function fresh() {
    const provedUntil = session.me()?.confirmedUntil ?? 0;
    const siteTime = Date.now() + session.clockSkew;
    return provedUntil - siteTime > FRESH_MARGIN_MS || account.confirmIdentity();
  }

  function isVisible(page) {
    if (PUBLIC_PAGES.includes(page)) return true;
    return Object.hasOwn(PAGE_PERMISSIONS, page) && session.has(PAGE_PERMISSIONS[page]);
  }

  function address() {
    if (!session.has('address.view')) return null;
    return example ? EXAMPLE_ADDRESS : session.state?.address || null;
  }

  async function logout() {
    try { await requests.post('/auth/logout', {}); } catch { /* The page is loaded again and shows the truth. */ }
    location.href = '/';
  }

  // Changes when the person, their permissions or the host's state change: live pages then load again.
  function access() {
    const me = session.me();
    return `${me?.name ?? ''}|${me?.permissions.join() ?? ''}|${session.isAwake()}`;
  }

  return {
    example,
    account,
    controls: power.controls,

    ready: session.isReady,
    me: session.me,
    has: session.may,
    can: session.can,
    access,
    visible: isVisible,
    fresh,
    confirm: () => account.confirmIdentity(),
    logout,

    refresh: status.refresh,
    snapshot: status.snapshot,
    readPerformance: status.readPerformance,
    recentAction: power.finishedAction,
    setStateView(read) { readServerState = read; },

    copy: copies.copy,
    boards: copies.boards,
    tag: copies.tag,

    address,
    mapOrigin: () => session.state?.map || null,
    simulation: () => session.state?.simulation || null,
    heard: () => session.state?.server?.heard ?? null,
    asleep: () => session.state?.server?.state === 'asleep',

    // Example preview: pick a rank and a server state; nothing is sent anywhere.
    exampleRank: () => session.exampleRank,
    setExampleRank(rank) { if (Object.hasOwn(EXAMPLE_RANKS, rank)) session.exampleRank = rank; },
    exampleScenario: () => scenario,
    setExampleScenario(value) { scenario = value; },

    view: name => `<div id="friends-page" class="manage" data-section="${name}">${loadingView('Reading…')}</div>`,
    mount: pages.mount,
    leave: pages.leave,
  };
}
