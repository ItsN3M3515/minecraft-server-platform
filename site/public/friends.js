// Login says who someone is; their site rank says what they may do.
// Public pages read the Worker's last copy of the host's reports, so they also show (with
// their age) while the host sleeps. Everything else is asked live through the Worker, which
// checks the permission; the host checks it again. Hiding a page here is only good manners.
import { sprite } from './pixel.js';
import { site } from './identity.js';
import { createAccount, passwordKey, passwordProblem, safePassword, USERNAME } from './account.js';
import { SAMPLE } from './manage.js';
import { head } from './skins.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = (name, cls = '') => sprite(name, cls);
const params = new URLSearchParams(location.search);
export const friendsSite = document.documentElement.dataset.site === 'friends' || params.get('site') === 'friends';

const ALWAYS = ['overview', 'map', 'players', 'leaderboard', 'settings', 'mods'];
const GATED = { console: 'console.view', files: 'files.read', backups: 'backups.view', activity: 'activity.view', ranks: 'ranks.manage', accounts: 'ranks.manage' };
// Pages with a public copy, and the permission that shows the full live version instead.
const FULL = { players: 'players.manage', mods: 'mods.edit', settings: 'settings.edit', gamerules: 'settings.edit', worlds: 'worlds.manage' };
// Pages only ever read from the published copy, for everyone: skins too.
const COPIES = ['leaderboard', 'skins'];
const JOBS = ['mods.edit', 'backups.view', 'backups.create', 'backups.restore'];

// Example ranks mirror schema.sql's defaults, so the preview shows what each rank gets.
const PERMS = [['address.view', 'See the join address'], ['server.start', 'Start the server'],
  ['server.stop.empty', 'Stop it when nobody is online'], ['server.stop.players', 'Stop it while people play (with a countdown)'],
  ['server.restart', 'Restart the server'],
  ['players.manage', 'Allowlist, operators, kicks and bans'], ['console.view', 'Read the Minecraft console'], ['console.use', 'Type Minecraft commands'],
  ['files.read', 'Open and download server files'], ['files.write', 'Change, upload and delete server files'], ['settings.edit', 'Change server settings and game rules'],
  ['mods.edit', 'Install mods and turn them on or off'], ['backups.view', 'See backups'], ['backups.create', 'Make a backup'], ['backups.restore', 'Restore a backup'],
  ['worlds.manage', 'Add, switch, replace and download worlds'], ['activity.view', 'See the activity list'], ['ranks.manage', 'Manage ranks and people']].map(([id, label]) => ({ id, label }));
const PLAYER = ['address.view', 'server.start', 'server.stop.empty'];
const ADMIN = [...PLAYER, 'server.stop.players', 'server.restart'];
// Co-owners have the owner's powers; only the owner can change a co-owner.
const ALL = PERMS.map(p => p.id);
export const EXAMPLE_RANKS = Object.freeze({
  visitor: { label: 'Visitor (logged out)', me: null },
  norank: { label: 'Logged in, no rank', me: { name: 'SampleFriend', rank: 'Visitor', permissions: [] } },
  player: { label: 'Player', me: { name: 'SampleFriend', rank: 'Player', permissions: PLAYER } },
  admin: { label: 'Admin', me: { name: 'SampleFriend', rank: 'Admin', permissions: ADMIN } },
  coowner: { label: 'Co-owner', me: { name: 'SampleFriend', rank: 'Co-owner', permissions: ALL } },
  owner: { label: 'Owner', me: { name: 'SampleOwner', rank: 'Owner', permissions: ALL } },
});
const EXAMPLE = {
  address: 'play.example.net',
  activity: { entries: [
    { at: Date.now() - 1800000, who: 'Updater', via: 'host', event: 'update installed', detail: 'Sample mod 0.9 → 1.0' },
    { at: Date.now() - 3600000, who: 'SampleFriend', via: 'web', event: 'start', detail: 'done' },
    { at: Date.now() - 7200000, who: 'SampleOwner', via: 'web', event: 'person role', detail: 'SampleFriend: Player' },
    { at: Date.now() - 86400000, who: 'SampleAdmin', via: 'discord', event: 'stop', detail: 'done' }] },
  ranks: {
    waiting: [{ id: 'w-sample', person: 'p-0000000000000002', name: 'SampleFriend', username: 'sample_friend', created: Date.now() - 300000, device: 'Chrome on Windows', country: 'CO', why: 'new device', locked: false }],
    permissions: PERMS, players: ['SampleAdmin', 'SampleFriend', 'SampleOwner'],
    roles: [{ id: 'player', name: 'Player', builtin: true, permissions: PLAYER }, { id: 'admin', name: 'Admin', builtin: true, permissions: ADMIN },
      { id: 'coowner', name: 'Co-owner', builtin: true, permissions: ALL }, { id: 'r-sample', name: 'Builders', builtin: false, permissions: ['address.view', 'server.start'] }],
    people: [{ id: 'p-0000000000000001', name: 'SampleOwner', username: 'sample_owner', owner: true, role: null, lastLogin: Date.now() - 600000, player: 'SampleOwner', overrides: {} },
      { id: 'p-0000000000000002', name: 'SampleFriend', username: 'sample_friend', owner: false, role: 'player', lastLogin: Date.now() - 3600000, overrides: { 'server.restart': 'allow' } },
      { id: 'p-0000000000000003', name: 'SampleAdmin', username: 'sample_admin', owner: false, role: 'admin', lastLogin: Date.now() - 86400000, overrides: {} },
      { id: 'p-0000000000000005', name: 'SampleCoowner', username: 'sample_coowner', owner: false, role: 'coowner', lastLogin: Date.now() - 7200000, overrides: {} },
      { id: 'p-0000000000000004', name: 'SampleNewcomer', username: 'newcomer', owner: false, role: null, lastLogin: null, overrides: {} }] },
};

// The Worker's publish filter (src/facts.js) lists the settings friends may see.
const ago = ms => ms < 90000 ? `${Math.max(1, Math.round(ms / 1000))} S AGO` : ms < 5400000 ? `${Math.round(ms / 60000)} MIN AGO` : ms < 172800000 ? `${Math.round(ms / 3600000)} H AGO` : `${Math.round(ms / 86400000)} DAYS AGO`;
const when = value => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));

// Where Discord sent the visitor back with news. Said once, then cleaned from the address.
const NEWS = { failed: ['Discord login did not finish', 'Nothing was changed.'], other: ['That was a different account', 'Use the Discord account connected to this login.'], confirmed: ['Confirmed', 'Do the action again.'],
  connected: ['Discord connected', ''], expired: ['Login expired', 'Log in again.'], taken: ['Not connected', 'That Discord account belongs to another account.'] };
function news() {
  const told = params.get('login'); if (!Object.hasOwn(NEWS, told ?? '')) return;
  let channelName; try { channelName = sessionStorage.getItem('confirm-window'); } catch {}
  if (channelName && /^confirm-[a-f0-9-]{36}$/.test(channelName)) {
    sessionStorage.removeItem('confirm-window');
    const channel = new BroadcastChannel(channelName);
    channel.postMessage(told); channel.close(); window.close(); return;
  }
  let back = ''; try { back = sessionStorage.getItem('return-to') || ''; sessionStorage.removeItem('return-to'); } catch {}
  history.replaceState(null, '', location.pathname + (back.startsWith('#/') ? back : location.hash));
  const box = document.createElement('dialog'); box.innerHTML = `<h2>${NEWS[told][0]}</h2>${NEWS[told][1] ? `<p>${NEWS[told][1]}</p>` : ''}<form method="dialog"><button class="mc-button primary">Close</button></form>`;
  box.addEventListener('close', () => box.remove()); document.body.append(box); box.showModal();
}

// Back from Discord to the page that asked for the login.
function afterLogin() {
  let back = ''; try { back = sessionStorage.getItem('after-login') || ''; sessionStorage.removeItem('after-login'); } catch {}
  return back.startsWith('#/') ? back : '';
}

export function createFriends({ example, onChange }) {
  if (!params.has('login') && !location.hash) { const back = afterLogin(); if (back) history.replaceState(null, '', location.pathname + back); }
  news();
  let state = null, skew = 0, sending = false, notice = null, rank = 'player', scenario = 'running';
  const cache = {};
  const me = () => example ? EXAMPLE_RANKS[rank].me : state?.me || null;
  const has = permission => Boolean(me()?.permissions.includes(permission));

  async function get(url) {
    const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(10000) });
    let body = null; try { body = await response.json(); } catch {}
    if (!response.ok) throw Object.assign(new Error(body?.error || 'SITE_NETWORK'), { code: body?.error || 'SITE_NETWORK', text: body?.message });
    return body;
  }
  async function post(url, value, again = false) {
    const response = await fetch(url, { method: 'POST', cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json', 'x-csrf': state?.me?.csrf || '' }, body: JSON.stringify(value) });
    let body = null; try { body = response.status === 204 ? {} : await response.json(); } catch {}
    // The site refused before doing anything, so asking again after "is it still you?" is safe.
    if (body?.error === 'CONFIRM_REQUIRED' && !again && await account.confirmIdentity()) return post(url, value, true);
    if (!response.ok) throw Object.assign(new Error(body?.error || 'SITE_NETWORK'), { code: body?.error || 'SITE_NETWORK', text: body?.message });
    return body;
  }
  // One read of each Worker address per minute at most; the pages share it.
  async function read(url, sample) {
    if (example) return sample();
    const hit = cache[url];
    if (hit && Date.now() - hit.at < 60000) return hit.promise;
    const entry = { at: Date.now(), promise: get(url) };
    cache[url] = entry;
    // Nothing reported yet is not kept either, so "Try again" really asks again.
    entry.promise.then(v => v, () => null).then(v => { if (v === null && cache[url] === entry) delete cache[url]; });
    return entry.promise;
  }
  // Before an upload, or leaving for Discord: a refusal halfway would waste all of it.
  const fresh = async () => (me()?.confirmedUntil ?? 0) - Date.now() - skew > 120000 || account.confirmIdentity();
  const account = createAccount({ example, me, fresh, ready: () => example || Boolean(state), get, post, refresh: async () => { await refresh(); onChange(); }, turnstile: () => state?.turnstile, simulation: () => Boolean(state?.simulation) });
  const sampleBoards = () => ({ players: SAMPLE.leaderboard.players, facts: SAMPLE.leaderboard.facts, observed: Date.now() - 240000 });
  const sampleServer = () => ({
    mods: { version: SAMPLE.mods.version, loader: SAMPLE.mods.loader, mods: SAMPLE.mods.mods.map(m => ({ name: m.name, version: m.version, description: m.description })), observed: Date.now() - 240000 },
    rules: { rules: SAMPLE.gamerules.rules.map(r => ({ name: r.name, value: r.value })), observed: Date.now() - 240000 },
    settings: { ...Object.fromEntries(Object.entries(SAMPLE.settings.properties).filter(([k]) => !['level-name', 'server-port'].includes(k))), observed: Date.now() - 240000 },
  });
  let observed = null;
  const running = () => serverState().id === 'running';
  const fail = error => ({ ok: false, error: error?.code === 'SITE_NETWORK' || error?.name === 'TimeoutError' || error instanceof TypeError ? 'SITE_NETWORK' : error?.code || 'SITE_NETWORK' });

  const awake = () => ['online', 'starting', 'stopped'].includes(state?.server?.state);
  const may = permission => permission === 'jobs.view' ? JOBS.some(has) : has(permission);
  const can = permission => !example && may(permission) && awake();
  // manage.js asks for the host's addresses. An answer here is the published copy in the same
  // shape, marked `copy`; null sends the request on to the host through the Worker.
  async function copy(path, body) {
    const name = path.split(/[/?]/)[1];
    if (example && (body || !Object.hasOwn(FULL, name) && !COPIES.includes(name))) return null;
    if (body || !Object.hasOwn(FULL, name) && !COPIES.includes(name)) return awake() ? null : { ok: false, error: state?.server?.state === 'asleep' ? 'HOST_ASLEEP' : 'HOST_SILENT' };
    if (Object.hasOwn(FULL, name) && has(FULL[name]) && (example || awake())) return null;
    const result = await published(name);
    return result.ok ? { ...result, copy: true } : result;
  }
  async function published(name) {
    try {
      if (name === 'worlds') return { ok: true, running: running(), worlds: [{ name: 'survival', title: site.world, active: true, generated: true }] };
      if (['leaderboard', 'players', 'skins'].includes(name)) {
        const boards = await read('/api/boards', sampleBoards);
        if (!boards) return { ok: false, error: 'NO_REPORT' };
        if (name !== 'skins') observed = boards.observed;
        if (name === 'leaderboard') return { ok: true, world: 'survival', facts: boards.facts, players: boards.players };
        // Skins the host published: everyone who has joined, their real head where they have one.
        if (name === 'skins') { const known = await read('/api/skins', () => ({ players: [] })); return { ok: true, players: [...new Map([...boards.players.map(p => [p.name, { name: p.name, skin: null }]), ...(known?.players || []).map(p => [p.name, p])]).values()] }; }
        const stat = (p, key) => typeof p[key] === 'number' ? p[key] : null;
        return { ok: true, running: running(), allowlist: [], ops: [], banned: [],
          people: boards.players.map(p => ({ name: p.name, stats: { playHours: stat(p, 'playHours'), deaths: stat(p, 'deaths') ?? 0, mobKills: stat(p, 'mobKills') ?? 0, playerKills: stat(p, 'playerKills') ?? 0, distanceKm: stat(p, 'travelKm'), jumps: stat(p, 'jumps') ?? 0 } })) };
      }
      if (['mods', 'settings', 'gamerules'].includes(name)) {
        const all = await read('/api/server', sampleServer);
        const part = all?.[{ mods: 'mods', settings: 'settings', gamerules: 'rules' }[name]];
        if (!part) return { ok: false, error: 'NO_REPORT' };
        observed = part.observed;
        if (name === 'mods') return { ok: true, running: running(), version: part.version || '?', loader: part.loader || '?', mods: part.mods.map(m => ({ ...m, file: '', enabled: true })) };
        if (name === 'settings') { const { observed: _, ...properties } = part; return { ok: true, running: running(), properties }; }
        return { ok: true, running: running(), rules: part.rules.map(r => ({ ...r, type: typeof r.value === 'boolean' ? 'bool' : 'int' })) };
      }
      return { ok: false, error: 'NOT_FOUND' };
    } catch (error) { return fail(error); }
  }

  // Performance: read from the host only while Overview is open. The host shares one reading between everybody.
  const NO_METRICS = { tps: null, tick: null, heap: null, heapMax: null };
  let reading = null, askedAt = 0;
  async function readPerformance() {
    if (example || !me() || state.server.state !== 'online' || Date.now() - askedAt < 25000) return;
    askedAt = Date.now();
    try {
      const r = await get('/api/servers/survival/performance');
      const metrics = Object.fromEntries(Object.keys(NO_METRICS).map(k => [k, Number.isFinite(r[k]) && r[k] >= 0 ? r[k] : null]));
      reading = { got: Date.now(), metrics }; return true;
    } catch { /* the last reading stays until it is 75 seconds old */ }
  }

  // Status: the Worker's words mapped onto the panel's. "Asleep" is the host's signed goodbye.
  function snapshot() {
    if (!state) return null;
    const s = state.server, status = { online: 'running', starting: 'starting', stopped: 'stopped', asleep: 'stopped' }[s.state] || 'unavailable';
    const live = status !== 'unavailable', heard = s.heard ? new Date(s.heard).toISOString() : null;
    const online = status === 'running' ? s.players?.online ?? null : null;
    const names = status === 'running' && Array.isArray(s.names) && s.names.length === online ? s.names : null;
    return { status, observedAt: live ? heard || new Date(state.now).toISOString() : null, expiresAt: live ? new Date(Date.now() + 45000).toISOString() : null,
      lastSuccessAt: heard, errors: [], metrics: { online, maxPlayers: status === 'running' ? s.players?.max ?? null : null, ...(status === 'running' && reading && Date.now() - reading.got < 75000 ? reading.metrics : NO_METRICS) },
      players: names, generation: null, version: s.version ?? null };
  }
  let serverState = () => ({ id: 'unavailable', online: null });
  async function refresh() {
    try { state = await get('/api/state'); skew = state.now - Date.now(); } catch { state = state && { ...state, server: { state: 'unknown', heard: state.server.heard } }; }
    return snapshot() || { status: 'unavailable', observedAt: null, expiresAt: null, lastSuccessAt: null, errors: ['NETWORK_FAILED'] };
  }

  // Power controls: same buttons, the Worker decides. A countdown warns players first.
  const action = () => example ? null : state?.action || null;
  const controls = {
    can(kind, view) {
      if (example || sending || action()?.active || !me()) return false;
      if (kind === 'start') return has('server.start') && !['running', 'starting', 'generating'].includes(view.id);
      if (view.id !== 'running') return false;
      if (kind === 'restart') return has('server.restart');
      return has('server.stop.players') || (has('server.stop.empty') && view.online === 0);
    },
    message: () => notice || action()?.text || '',
    // Why the last press did nothing, for 15 seconds.
    failure: () => sending ? null : notice,
    mode: () => sending || action()?.active ? 'busy' : me() ? 'ready' : 'readonly',
    connected: () => Boolean(me()),
    token: () => state?.me?.csrf || '',
    owner: () => has('ranks.manage'),
    showFeedback: () => true,
    async initialize() { onChange(); },
    async request(kind, view) {
      if (!controls.can(kind, view)) return;
      sending = true; notice = 'Sending…'; onChange();
      try { state = await post('/api/action', { id: crypto.randomUUID(), kind, countdown: kind !== 'start' && view.online !== 0 }); notice = null; }
      catch (error) { notice = error.text || 'The site did not answer. Result unknown.'; }
      finally { sending = false; onChange(); const said = notice; if (said) setTimeout(() => { if (notice === said && !sending) { notice = null; onChange(); } }, 15000); }
    },
  };

  // Pages only friends have: config files, the activity list, ranks and account creation.
  const blank = () => ({ username: '', name: '', password: '', role: '', overrides: {} });
  let section = null, el = null, mountId = 0;
  const S = { activity: { data: null, error: null }, ranks: { data: null, error: null, notice: null, busy: false, person: null, reset: null },
    // What is typed lives here, so a redraw never loses it. It is gone when you leave the page.
    accounts: { data: null, error: null, notice: null, busy: false, open: false, draft: blank(), made: null } };
  const heading = (title, tagText) => `<div class="panel-heading"><h2>${title}</h2><span class="text-muted">${tagText}</span></div>`;
  const tag = live => example ? 'EXAMPLE DATA' : live;
  const loading = text => `<section class="panel empty-state"><p class="eyebrow">HOST</p><h2>${text}</h2></section>`;
  const failure = code => `<section class="panel empty-state">${icon('info', 'big-px')}<h2>Could not read this page</h2><p>${esc({ NOT_ALLOWED: "Your rank can't see this page.", LOGIN_REQUIRED: 'Log in first.', NOT_FOUND: 'Not found.' }[code] || 'Could not reach the site.')}</p><button class="mc-button" data-do="retry">${icon('refresh')} Try again</button></section>`;
  const note = (text, tone = 'info') => text ? `<p class="manage-note note-${tone}" role="status">${icon(tone === 'warn' ? 'info' : 'check')}<span>${esc(text)}</span></p>` : '';

  function activityView() {
    const a = S.activity, d = a.data;
    if (a.error && !d) return failure(a.error);
    if (!d) return loading('Reading the activity list…');
    const via = v => ({ web: 'Website', discord: 'Discord', host: 'The host' })[v] || v;
    return `<section class="panel">${heading('Activity', tag('LAST 100'))}
      <div class="friends-table-wrap"><table class="friends-table"><thead><tr><th>When</th><th>Who</th><th>From</th><th>What</th></tr></thead><tbody>${d.entries.length ? d.entries.map(e => `<tr><td>${esc(when(e.at))}</td><td>${esc(e.who)}</td><td>${esc(via(e.via))}</td><td><strong>${esc(e.event)}</strong>${e.detail ? ` <span class="text-muted">${esc(e.detail)}</span>` : ''}</td></tr>`).join('') : '<tr><td colspan="4" class="text-muted">Nothing yet.</td></tr>'}</tbody></table></div></section>`;
  }
  // The password is made in this browser; the site only gets its key, like at sign-up.
  const resetBox = (p, r, off) => `<div class="rank-reset" role="group" aria-label="New password for ${esc(p.name)}">${r.password
    ? `<p>New password for <strong>${esc(p.username)}</strong>: <code>${esc(r.password)}</code></p><p>Shown only once.</p>${note(r.notice?.[1], r.notice?.[0])}
      <div class="confirm-buttons"><button class="mc-button primary" data-do="copy-reset">Copy username and password</button><button class="mc-button" data-do="reset-close">Done</button></div>`
    : `<p>Make a new password for <strong>${esc(p.name)}</strong>? The old one stops working.</p>
      <div class="confirm-buttons"><button class="mc-button" data-do="reset-close" ${off}>Cancel</button><button class="mc-button primary" data-do="reset-go" ${off}>Make new password</button></div>`}</div>`;
  async function resetPassword() {
    const r = S.ranks, p = r.data.people.find(x => x.id === r.reset?.id);
    if (!p || r.busy) return;
    if (example) { r.reset = null; r.notice = ['info', 'Example data: nothing is sent.']; return draw(); }
    const mine = r.reset, password = safePassword();
    r.busy = true; r.notice = ['info', 'Saving…']; draw();
    try {
      r.data = await post('/api/ranks', { op: 'person-password', person: p.id, key: await passwordKey(p.username, password) });
      r.notice = ['ok', `${p.name} has a new password.`];
      // Shown only if this box is still open; after leaving the page it is never put back.
      if (r.reset === mine) mine.password = password;
    } catch (error) { r.notice = ['warn', error.text || 'No answer. The old password may be off: reset again.']; }
    r.busy = false; draw();
  }
  function ranksView() {
    const r = S.ranks, d = r.data;
    if (r.error && !d) return failure(r.error);
    if (!d) return loading('Reading ranks…');
    const role = id => d.roles.find(x => x.id === id);
    const off = r.busy ? 'disabled' : '';
    // The Worker decides and refuses; this only greys out what it would refuse. Nobody hands out a power they lack.
    const mayGive = list => d.owner || list.every(id => id !== 'ranks.manage' && has(id));
    const heldBy = p => d.permissions.map(x => x.id).filter(id => p.overrides[id] ? p.overrides[id] === 'allow' : role(p.role)?.permissions.includes(id));
    // One account per player: someone else's is greyed, as the Worker would refuse it.
    const playerPick = p => p.mayPick ? `<label class="visually-hidden" for="player-${esc(p.id)}">Minecraft player of ${esc(p.name)}</label><select id="player-${esc(p.id)}" data-person-player="${esc(p.id)}" ${off}><option value="">No player</option>${[...new Set([...(p.player ? [p.player] : []), ...d.players])].map(n => `<option ${n === p.player ? 'selected' : ''} ${d.people.some(x => x.id !== p.id && x.player?.toLowerCase() === n.toLowerCase()) ? 'disabled' : ''}>${esc(n)}</option>`).join('')}</select>` : '';
    const person = p => {
      const open = r.person === p.id, rank = role(p.role);
      const exceptions = Object.keys(p.overrides).length;
      return `<div class="rank-person ${open ? 'open' : ''}"><div class="rank-person-row"><span class="slot">${head(p.player || '')}</span><span><strong>${esc(p.name)}</strong><small class="text-muted">${p.username ? `${esc(p.username)} · ` : ''}${p.lastLogin ? `Last login ${esc(when(p.lastLogin))}` : 'Never logged in'}${exceptions ? ` · ${exceptions} exception${exceptions > 1 ? 's' : ''}` : ''}</small></span>${playerPick(p)}
        ${p.owner || p.locked ? `<span class="badge ${p.owner ? 'green' : ''}"><span class="dot"></span>${esc(p.owner ? 'Owner' : rank?.name || 'Visitor')}</span>` : `<label class="visually-hidden" for="rank-${esc(p.id)}">Rank of ${esc(p.name)}</label><select id="rank-${esc(p.id)}" data-person-role="${esc(p.id)}" ${off}><option value="">Visitor</option>${d.roles.map(x => `<option value="${esc(x.id)}" ${x.id === p.role ? 'selected' : ''} ${mayGive(x.permissions) && !x.locked ? '' : 'disabled'}>${esc(x.name)}</option>`).join('')}</select>
        <button class="mc-button small" data-person="${esc(p.id)}" aria-expanded="${open}">${open ? 'Close' : 'Exceptions'}</button>
        ${p.username ? `<button class="mc-button small" data-reset="${esc(p.id)}" aria-expanded="${r.reset?.id === p.id}" aria-label="Reset the password of ${esc(p.name)}" ${off || (mayGive(heldBy(p)) ? '' : 'disabled title="Only the owner can reset this"')}>Reset password</button>` : ''}
        ${d.owner ? `<button class="mc-button small" data-delete-person="${esc(p.id)}" aria-label="Delete website account of ${esc(p.name)}" ${off}>Delete</button>` : ''}`}</div>
        ${r.reset?.id === p.id && !p.owner && !p.locked ? resetBox(p, r.reset, off) : ''}
        ${open && !p.owner && !p.locked ? `<div class="rank-exceptions">${d.permissions.map(x => `<div class="set-row"><label for="ov-${esc(p.id)}-${esc(x.id)}">${esc(x.label)}</label><select id="ov-${esc(p.id)}-${esc(x.id)}" data-override="${esc(x.id)}" data-who="${esc(p.id)}" ${off || (mayGive([x.id]) ? '' : 'disabled')}>${[['', `Rank says ${rank?.permissions.includes(x.id) ? 'yes' : 'no'}`], ['allow', 'Always'], ['deny', 'Never']].map(([v, t]) => `<option value="${v}" ${v === (p.overrides[x.id] ?? '') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('')}</div>` : ''}</div>`;
    };
    const toggle = (x, p) => { const on = x.permissions.includes(p.id); return `<button type="button" class="mc-button small toggle ${on ? 'on' : ''}" data-role="${esc(x.id)}" data-perm="${esc(p.id)}" aria-pressed="${on}" aria-label="${esc(x.name)}: ${esc(p.label)}" ${off || (x.locked || !mayGive([p.id]) ? 'disabled' : '')}>${on ? 'ON' : 'OFF'}</button>`; };
    const waiting = d.waiting?.length ? `<section class="panel">${heading('Logins on hold', tag(`${d.waiting.length} WAITING`))}
      <div class="rank-people">${d.waiting.map(w => `<div class="rank-person"><div class="rank-person-row"><span><strong>${esc(w.name)}</strong><small>${esc(w.why)} · ${esc(w.device)} · ${esc(w.country || 'Unknown country')} · ${esc(when(w.created))}</small></span>
        ${w.locked ? '<span class="badge">Owner decides</span>' : `<button class="mc-button small primary" data-login="approve" data-check="${esc(w.id)}" aria-label="Let ${esc(w.name)} in" ${off}>Let in</button><button class="mc-button small danger" data-login="refuse" data-check="${esc(w.id)}" aria-label="Refuse ${esc(w.name)}" ${off}>Refuse</button>`}</div></div>`).join('')}</div></section>` : '';
    return `${waiting}<section class="panel">${heading('People', tag(`${d.people.length} PEOPLE`))}
      ${note(r.notice?.[1], r.notice?.[0])}
      <div class="rank-people">${d.people.map(person).join('')}</div></section>
      <section class="panel">${heading('What each rank can do', tag(`${d.roles.length} RANKS`))}
      <div class="friends-table-wrap"><table class="friends-table rank-table"><thead><tr><th>Permission</th>${d.roles.map(x => `<th>${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${d.permissions.map(p => `<tr><td>${esc(p.label)}</td>${d.roles.map(x => `<td>${toggle(x, p)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <h3 class="sub-heading">Your own ranks</h3>
      <div class="rank-custom">${d.roles.filter(x => !x.builtin && !x.locked).map(x => `<form class="add-player" data-rename="${esc(x.id)}" autocomplete="off"><label for="rename-${esc(x.id)}">Rename ${esc(x.name)}</label><span><input id="rename-${esc(x.id)}" maxlength="30" value="${esc(x.name)}" required ${off}><button class="mc-button" ${off}>Rename</button><button type="button" class="mc-button danger" data-delete-role="${esc(x.id)}" ${off}>Delete</button></span></form>`).join('')}
      <form class="add-player" id="rank-create" autocomplete="off"><label for="rank-new">Create a rank</label><span><input id="rank-new" maxlength="30" placeholder="New rank" required ${off}><button class="mc-button" ${off}>Create</button></span></form></div></section>`;
  }
  // For a friend who should not have to sign up. The password is turned into its key here, like at sign-up.
  function accountsView() {
    const s = S.accounts, d = s.data, v = s.draft;
    if (s.error && !d) return failure(s.error);
    if (!d) return loading('Reading ranks…');
    if (s.made) return `<section class="panel">${heading('Account created', tag(esc(s.made.rank).toUpperCase()))}
      <dl class="account-facts new-account"><div><dt>Username</dt><dd>${esc(s.made.username)}</dd></div><div><dt>Password</dt><dd><code>${esc(s.made.password)}</code></dd></div></dl>
      <p class="text-muted friends-lead">Shown only once.</p>${note(s.notice?.[1], s.notice?.[0])}
      <div class="account-buttons"><button class="mc-button primary" data-do="copy-account">Copy username and password</button><button class="mc-button" data-do="another">Create another</button><a class="mc-button" href="#/servers/survival/ranks">See ranks</a></div></section>`;
    const off = s.busy ? 'disabled' : '', rank = d.roles.find(x => x.id === v.role), exceptions = Object.keys(v.overrides).length;
    const mayGive = list => d.owner || list.every(id => id !== 'ranks.manage' && has(id));
    const input = (id, label, attributes, hint, extra = '') => `<div class="account-field"><label for="new-${id}">${label}</label><span class="account-line"><input id="new-${id}" data-draft="${id}" value="${esc(v[id])}" spellcheck="false" autocapitalize="none" aria-describedby="new-${id}-hint" ${attributes} ${off}>${extra}</span><small id="new-${id}-hint">${hint}</small></div>`;
    return `<section class="panel">${heading('Create an account', tag('NO CONNECTIONS'))}
      <form class="account-form" id="create-account" autocomplete="off" novalidate>
        ${input('username', 'Username', 'maxlength="20" autocomplete="off" required', '3 to 20 letters, numbers or underscores. Permanent.')}
        ${input('name', 'Name others see', 'maxlength="40" autocomplete="off"', 'Optional')}
        ${input('password', 'Password', 'maxlength="200" autocomplete="off" required', 'At least 12 characters', `<button type="button" class="mc-button" data-do="generate" ${off}>Generate</button>`)}
        <div class="account-field"><label for="new-role">Rank</label><select id="new-role" data-draft="role" ${off}><option value="">Visitor</option>${d.roles.map(x => `<option value="${esc(x.id)}" ${x.id === v.role ? 'selected' : ''} ${mayGive(x.permissions) && !x.locked ? '' : 'disabled'}>${esc(x.name)}</option>`).join('')}</select></div>
        <button type="button" class="mc-button" data-do="exceptions" aria-expanded="${s.open}" aria-controls="new-exceptions">${s.open ? 'Hide permissions' : 'Choose single permissions'}${exceptions ? ` (${exceptions})` : ''}</button>
        ${s.open ? `<div class="rank-person" id="new-exceptions"><div class="rank-exceptions">${d.permissions.map(x => `<div class="set-row"><label for="new-ov-${esc(x.id)}">${esc(x.label)}</label><select id="new-ov-${esc(x.id)}" data-new-override="${esc(x.id)}" ${off || (mayGive([x.id]) ? '' : 'disabled')}>${[['', `Rank says ${rank?.permissions.includes(x.id) ? 'yes' : 'no'}`], ['allow', 'Always'], ['deny', 'Never']].map(([k, t]) => `<option value="${k}" ${k === (v.overrides[x.id] ?? '') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('')}</div></div>` : ''}
        ${note(s.notice?.[1], s.notice?.[0])}<button class="mc-button primary" ${off}>Create account</button></form></section>`;
  }
  async function createPerson() {
    const s = S.accounts, v = { ...s.draft, username: s.draft.username.trim(), overrides: { ...s.draft.overrides } };
    const say = (tone, text) => { s.notice = [tone, text]; draw(); };
    if (s.busy) return;
    const problem = USERNAME.test(v.username) ? passwordProblem(v.username, v.password) : 'Usernames have 3 to 20 letters, numbers or underscores.';
    if (problem) return say('warn', problem);
    if (example) return say('info', 'Example data: nothing is sent.');
    s.busy = true; say('info', 'Creating…');
    try {
      const d = await post('/api/ranks', { op: 'person-create', username: v.username, name: v.name.trim() || v.username, key: await passwordKey(v.username, v.password), role: v.role || null, overrides: v.overrides });
      S.ranks.data = s.data = d; s.notice = null; s.open = false; s.draft = blank();
      s.made = { username: v.username, password: v.password, rank: d.roles.find(x => x.id === v.role)?.name ?? 'Visitor' };
    } catch (error) { s.notice = ['warn', error.text || 'No answer. Check Ranks: the account may exist.']; }
    s.busy = false; draw();
  }
  const VIEWS = { activity: activityView, ranks: ranksView, accounts: accountsView };
  function draw() {
    if (!el?.isConnected) return;
    const id = document.activeElement?.id;
    el.innerHTML = VIEWS[section]();
    if (id) el.querySelector('#' + CSS.escape(id))?.focus({ preventScroll: true });
  }
  function sample(name) {
    const data = structuredClone(EXAMPLE[name === 'accounts' ? 'ranks' : name]);
    if (name === 'ranks' || name === 'accounts') {
      data.owner = rank === 'owner';
      for (const x of data.roles) x.locked = !data.owner && x.permissions.includes('ranks.manage');
      for (const p of data.people) { p.locked = !data.owner && (p.owner || Boolean(data.roles.find(x => x.id === p.role)?.locked)); p.mayPick = !p.locked; }
    }
    return data;
  }
  async function load(name) {
    const id = mountId, url = { activity: '/api/activity', ranks: '/api/ranks', accounts: '/api/ranks' }[name];
    try { S[name].data = example ? sample(name) : await get(url); S[name].error = null; }
    catch (error) { S[name].error = error.code || 'SITE_NETWORK'; }
    if (id === mountId) draw();
  }
  async function change(body, done) {
    const r = S.ranks;
    if (example) { r.notice = ['info', 'Example data: nothing is sent.']; return draw(); }
    r.busy = true; r.notice = ['info', 'Saving…']; draw();
    try { r.data = await post('/api/ranks', body); r.notice = ['ok', done]; if (body.op === 'person-player') void refresh().then(onChange); }
    catch (error) { r.notice = ['warn', error.text || 'Not saved: the site did not answer.']; }
    r.busy = false; draw();
  }
  function onClick(event) {
    const t = event.target.closest('button, summary'); if (!t || t.disabled) return;
    const d = t.dataset, data = S.ranks.data;
    if (d.do === 'retry') return load(section);
    const s = S.accounts;
    if (d.do === 'generate') { s.draft.password = safePassword(); s.notice = null; return draw(); }
    if (d.do === 'exceptions') { s.open = !s.open; return draw(); }
    if (d.do === 'another') { s.made = null; s.notice = null; return draw(); }
    if (d.do === 'copy-account') return void navigator.clipboard.writeText(`${location.origin}\nUsername: ${s.made.username}\nPassword: ${s.made.password}`)
      .then(() => { s.notice = ['ok', 'Copied.']; }, () => { s.notice = ['warn', 'This browser did not allow copying. Select the text instead.']; }).then(draw);
    if (d.deletePerson && data?.owner && !S.ranks.busy) {
      const p = data.people.find(x => x.id === d.deletePerson && !x.owner && !x.locked);
      if (!p) return;
      const box = document.createElement('dialog');
      box.className = 'confirm-identity';
      box.setAttribute('aria-labelledby', 'delete-title');
      box.innerHTML = `<form method="dialog" class="account-form">
        <h2 id="delete-title">Delete website account?</h2>
        <strong>${esc(p.name)}${p.username ? ' · @' + esc(p.username) : ''}</strong>
        <p>Sign out everywhere · Remove rank and player link</p>
        <p>Minecraft data unchanged · No undo</p>
        <div class="confirm-buttons"><button class="mc-button" value="cancel" autofocus>Cancel</button>
        <button class="mc-button danger" value="delete">Delete account</button></div></form>`;
      box.addEventListener('close', () => {
        box.remove();
        if (box.returnValue !== 'delete' || S.ranks.busy) return;
        S.ranks.reset = null;
        S.ranks.person = null;
        void change({ op: 'person-delete', person: p.id }, `Account deleted: ${p.name}`);
      }, { once: true });
      document.body.append(box);
      return box.showModal();
    }
    if (d.reset) { const r = S.ranks; r.reset = r.reset?.id === d.reset ? null : { id: d.reset, password: null, notice: null }; r.notice = null; return draw(); }
    if (d.do === 'reset-close') { S.ranks.reset = null; return draw(); }
    if (d.do === 'reset-go') return void resetPassword();
    if (d.do === 'copy-reset') {
      const r = S.ranks.reset, p = data.people.find(x => x.id === r.id);
      return void navigator.clipboard.writeText(`${location.origin}\nUsername: ${p.username}\nPassword: ${r.password}`)
        .then(() => { r.notice = ['ok', 'Copied.']; }, () => { r.notice = ['warn', 'This browser did not allow copying. Select the text instead.']; }).then(draw);
    }
    if (d.check) { const w = data.waiting.find(x => x.id === d.check); return change({ op: 'login-' + d.login, login: w.id }, `${w.name}: ${d.login === 'approve' ? 'let in' : 'refused'}.`); }
    if (d.person) { S.ranks.person = S.ranks.person === d.person ? null : d.person; return draw(); }
    if (d.role && d.perm) {
      const role = data.roles.find(x => x.id === d.role), on = !role.permissions.includes(d.perm);
      return change({ op: 'role-permission', role: d.role, permission: d.perm, on }, `${role.name}: ${data.permissions.find(p => p.id === d.perm).label} ${on ? 'on' : 'off'}.`);
    }
    if (d.deleteRole) return change({ op: 'role-delete', role: d.deleteRole }, `${data.roles.find(x => x.id === d.deleteRole)?.name} deleted.`);
  }
  function onChangeEvent(event) {
    const t = event.target, data = S.ranks.data, s = S.accounts;
    if (t.dataset.draft === 'role') { s.draft.role = t.value; return draw(); }
    if (t.dataset.newOverride) { if (t.value) s.draft.overrides[t.dataset.newOverride] = t.value; else delete s.draft.overrides[t.dataset.newOverride]; return draw(); }
    if (t.dataset.personRole) { const p = data.people.find(x => x.id === t.dataset.personRole); return change({ op: 'person-role', person: p.id, role: t.value || null }, `${p.name} is now ${data.roles.find(x => x.id === t.value)?.name ?? 'Visitor'}.`); }
    if (t.dataset.personPlayer) { const p = data.people.find(x => x.id === t.dataset.personPlayer); return change({ op: 'person-player', person: p.id, player: t.value || null }, t.value ? `${p.name} plays as ${t.value}.` : `${p.name} has no player.`); }
    if (t.dataset.override) { const p = data.people.find(x => x.id === t.dataset.who); return change({ op: 'person-permission', person: p.id, permission: t.dataset.override, effect: t.value || null }, `Saved for ${p.name}.`); }
  }
  const onInput = event => { const key = event.target.dataset.draft; if (key) S.accounts.draft[key] = event.target.value; };
  function onSubmit(event) {
    event.preventDefault();
    if (event.target.id === 'create-account') return void createPerson();
    const f = event.target, v = id => f.querySelector('#' + id)?.value.trim() || '';
    if (f.id === 'rank-create') return change({ op: 'role-create', name: v('rank-new') }, `${v('rank-new')} created.`);
    if (f.dataset.rename) return change({ op: 'role-rename', role: f.dataset.rename, name: v('rename-' + f.dataset.rename) }, 'Rank renamed.');
  }

  return {
    ready: () => example || Boolean(state),
    example, copy, can, refresh, snapshot, controls, me, has: may,
    // Changes when the person, their permissions or the host's state change: live pages then load again.
    access: () => `${me()?.name ?? ''}|${me()?.permissions.join() ?? ''}|${awake()}`,
    mapOrigin: () => state?.map || null,
    setStateView(fn) { serverState = fn; },
    // Example preview: pick a rank and a server state; nothing is sent anywhere.
    exampleRank: () => rank, setExampleRank(value) { if (Object.hasOwn(EXAMPLE_RANKS, value)) rank = value; },
    exampleScenario: () => scenario, setExampleScenario(value) { scenario = value; },
    account,
    confirm: () => account.confirmIdentity(),
    fresh,
    visible: id => ALWAYS.includes(id) || (Object.hasOwn(GATED, id) && has(GATED[id])),
    address: () => has('address.view') ? (example ? EXAMPLE.address : state?.address || null) : null,
    tag: () => example ? 'EXAMPLE DATA' : observed ? `HOST REPORT · ${ago(Date.now() - observed)}` : 'HOST REPORT',
    simulation: () => state?.simulation || null,
    heard: () => state?.server?.heard ?? null,
    asleep: () => state?.server?.state === 'asleep',
    recentAction: () => { const a = action(); return a && !a.active ? a : null; },
    readPerformance, snapshot,
    boards: () => read('/api/boards', sampleBoards).catch(() => null),
    async logout() { try { await post('/auth/logout', {}); } catch {} location.href = '/'; },
    view: name => `<div id="friends-page" class="manage" data-section="${name}">${loading('Reading…')}</div>`,
    mount(name, container) {
      this.leave(); section = name; el = container; mountId++;
      el.addEventListener('click', onClick); el.addEventListener('change', onChangeEvent); el.addEventListener('submit', onSubmit); el.addEventListener('input', onInput);
      draw(); load(name);
    },
    leave() {
      mountId++;
      if (el) { el.removeEventListener('click', onClick); el.removeEventListener('change', onChangeEvent); el.removeEventListener('submit', onSubmit); el.removeEventListener('input', onInput); }
      if (!location.hash.endsWith('/ranks')) S.ranks.reset = null;
      if (!location.hash.endsWith('/accounts')) Object.assign(S.accounts, { draft: blank(), made: null, notice: null, open: false });
      el = null; section = null;
    },
  };
}
