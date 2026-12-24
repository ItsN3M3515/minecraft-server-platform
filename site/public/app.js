import { server, sections, scenarios, scenarioFor, parseRoute, metric, mockPlayers, owner } from './model.js';
import { sprite, gauge } from './pixel.js';
import { dimensions, mapViewerURL } from './map-config.js';
import { validateStatus, statusView, worldEvents } from './status.js';
import { createControls } from './controls.js';
import { createManage, MANAGED } from './manage.js';
import { seed, head as skinHead, featuredName, known, onChange as onPeople } from './skins.js';
import { ownerSkin, site } from './identity.js';
import { friendsSite, createFriends, EXAMPLE_RANKS } from './friends.js';

const icon = (name, cls = '') => sprite(name, cls);
const slot = (content, cls = '') => `<span class="slot ${cls}">${content}</span>`;
const cube = (cls = '') => `<span class="cube3d ${cls}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>`;
// Real skins by player name (skins.js). The owner's bundled skin shows at once; everyone else's arrives from the host.
// Anyone without a custom skin keeps a drawn sample face.
if (ownerSkin) seed(owner.name, ownerSkin);
const head = name => skinHead(name);
// The Players menu icon: one random player who has been on the server.
// The face is decoration: the link's name stays "Players", not the player's name.
const navIcon = item => item.id === 'players' ? `<span aria-hidden="true">${head(featuredName(owner.name))}</span>` : icon(item.icon);
// Keep non-affiliation visible; operator identity and contact belong on Legal.
const LEGAL = `NOT AN OFFICIAL MINECRAFT WEBSITE. <span>Independent fan project; not affiliated with or endorsed by Mojang or Microsoft.</span> · <a href="#/legal">Legal and contact</a>`;
let world = null;
const exampleMode = new URLSearchParams(location.search).get('mode') === 'example';
let scenario = exampleMode ? (friendsSite ? 'running' : 'generating') : 'unavailable';
// Friends' site: the same panel, fed by the friends' Worker, with site ranks.
const friends = friendsSite ? createFriends({ example: exampleMode, onChange: () => updateLiveUI() }) : null;
let facts = null;
// Pages only the public site has (config files, activity, ranks, account creation); the rest are the shared panel's.
// Public site only: these pages keep what you type, so a status reading never redraws them.
const ACCOUNT_PAGES = { login: 'Log in', signup: 'Create an account', account: 'Account' };
const siteOnly = route => Boolean(friends) && route.page === 'server' && sections.find(s => s.id === route.section)?.site === 'friends';
const devTag = '';
const visibleSection = id => friends ? friends.visible(id) : !sections.find(s => s.id === id)?.site;
// A page that exists but needs a login or a higher rank says so; it is not "not found".
const gateFor = route => !friends || route.page !== 'server' || visibleSection(route.section) ? '' : !friends.ready() ? 'wait' : friends.me() ? 'rank' : 'login';
const gatePage = route => {
  const name = sections.find(s => s.id === route.section).name, [title, text, button] = {
    wait: ['One moment…', '', ''],
    login: [`Log in to open ${name}`, '', '<a class="mc-button primary" id="gate-login" href="#/login">Log in</a>'],
    rank: [`${name} is not for your rank`, '', `<a class="mc-button primary" href="${routeLink('overview')}">Back to the server</a>`] }[route.gate];
  return `<section class="panel empty-state void-page gate-page"><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}${button}</section>`;
};
const navSections = () => sections.filter(s => visibleSection(s.id));
const address = () => friends ? friends.address() : server.address;
let snapshot = null, reading = false, expiryTimer;
// What the host reported, or "?". The version in model.js belongs to the example only.
const gameVersion = () => exampleMode ? server.version : esc(currentState().version ?? '?');
const currentState = () => exampleMode ? { ...scenarioFor(scenario), maxPlayers: 20, heapMax: '6' } : statusView(snapshot);
// Friends without the names permission never get names, even in the example (the Worker leaves them out too).
const currentNames = () => exampleMode ? mockPlayers(scenario) : currentState().players ?? [];
const onlineNow = () => {
  const state = currentState();
  if (state.online == null) return null;
  return exampleMode ? currentNames() : state.players;
};
let peopleAt = 0, peopleBusy = false, noPlayers = false, noPets = false;
const root = document.querySelector('#app');
const controls = friends ? friends.controls : createControls({ onChange: () => updateLiveUI(), onSettled: async () => { while (reading) await new Promise(resolve => setTimeout(resolve, 100)); await refreshStatus(); } });
// Owner data pages: console, players, files, mods, backups, settings.
friends?.setStateView(() => currentState());
const manage = createManage({ source: friends, token: () => controls.token(), example: exampleMode, online: () => exampleMode ? currentNames() : currentState().online == null ? null : currentNames(), link: section => routeLink(section), onWorlds: () => render(false), activeRow: () => activeRow(currentState()), openLink: () => routeLink('overview') });
const splashes = ['Now with 100% more chunks!', 'Backed up before you broke it!', '20 ticks, no excuses!', 'Elytra approved!', 'Friends welcome!', 'Generated, not rendered!'];
const splash = splashes[Math.floor(Math.random() * splashes.length)];
const badge = state => `<span class="badge ${state.tone}"><span class="dot"></span>${state.short}</span>`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const routeLink = section => `#/servers/survival/${section}`;
// The running world's name. The route id stays 'survival'.
const worldTitle = () => esc(manage.activeWorld()?.title || server.name);
function sidebar(route, entering = false) {
  if (route.page !== 'server') return '';
  return `<aside class="sidebar ${entering ? 'sidebar-enter' : ''}">
    <a class="brand" href="#/servers">${cube('brand-mark')}<span>${esc(site.name)}<small>MINECRAFT</small></span></a>
    <a class="nav-item all-servers" href="#/servers">${slot(icon('grass'))}<span>All servers</span></a>
    <div class="nav-label">${worldTitle().toUpperCase()}</div>
    <nav aria-label="Server navigation">${navSections().map(item => `<a href="${routeLink(item.id)}" class="nav-item ${route.section === item.id ? 'active' : ''}" ${route.section === item.id ? 'aria-current="page"' : ''}>${slot(navIcon(item), item.id === 'players' ? 'player-slot' : '')}<span>${item.name}</span>${item.later ? '<small>Later</small>' : item.id === 'ranks' && friends?.me()?.waiting ? `<span class="nav-count" aria-label="${friends.me().waiting} waiting">${friends.me().waiting}</span>` : ''}</a>`).join('')}</nav>
    ${friends ? friendsBottom() : `<div class="sidebar-bottom">${slot(head(owner.name))}<div>${owner.name}<small>Owner</small></div><button class="icon-button" id="about" aria-label="About">${icon('info')}</button></div>`}
  </aside>`;
}
// Who is looking, and their site rank. Discord only says who; the rank lives on the site.
function friendsBottom() {
  const me = friends.me();
  const who = me ? `${slot(head(me.player || ''))}<div>${esc(me.name)}<small>${esc(me.rank || 'No rank yet')}</small></div>` : `${slot('<b>?</b>')}<div>Visitor<small>Not logged in</small></div>`;
  const button = me ? `<a class="mc-button small" href="#/account">Account</a>${exampleMode ? '' : '<button class="mc-button small" id="logout">Log out</button>'}` : '<a class="mc-button small primary" href="#/login">Log in</a>';
  return `<div class="sidebar-bottom friends-bottom">${who}<button class="icon-button" id="about" aria-label="About">${icon('info')}</button>${button ? `<div class="friends-login">${button}</div>` : ''}</div>`;
}
function friendsBadge() { const me = friends.me(); return exampleMode ? 'Example data' : me ? esc(me.rank || 'No rank') : 'Visitor'; }
function exampleSelects() {
  if (!exampleMode) return '';
  const list = friends ? ['running', 'starting', 'stopped', 'unavailable'] : Object.keys(scenarios);
  const ranks = friends ? `<label class="visually-hidden" for="example-rank">Preview rank</label><select id="example-rank" aria-label="Preview rank">${Object.entries(EXAMPLE_RANKS).map(([id, r]) => `<option value="${id}" ${id === friends.exampleRank() ? 'selected' : ''}>${r.label}</option>`).join('')}</select>` : '';
  return `${ranks}<label class="visually-hidden" for="scenario">Preview state</label><select id="scenario" aria-label="Preview state">${list.map(id => `<option value="${id}" ${id === scenario ? 'selected' : ''}>${scenarioFor(id).label || 'Status unknown'}</option>`).join('')}</select>`;
}
function toolbar(route) {
  const selected = route.page === 'server';
  if (route.section === 'map') return `<header class="toolbar"><div class="breadcrumb"><a href="${routeLink('overview')}">${worldTitle()}</a>${icon('chevron')}<span>World map</span></div><div class="preview-controls">${devTag}<span class="preview-badge">${worldTitle()}</span></div></header>`;
  return `<header class="toolbar">${selected ? `<div class="breadcrumb"><a href="#/servers">Servers</a>${icon('chevron')}<span>${worldTitle()}</span></div>` : '<span></span>'}<div id="world-tools"></div><div class="preview-controls">${devTag}<span class="preview-badge">${friends ? friendsBadge() : exampleMode ? 'Example data' : controls.connected() ? 'Owner' : 'Status only'}</span>${exampleSelects()}${selected ? '' : `${friends ? `<a class="mc-button small" href="${friends.me() ? '#/account' : '#/login'}">${friends.me() ? 'Account' : 'Log in'}</a>` : ''}<button class="icon-button" id="about" aria-label="About">${icon('info')}</button>`}</div></header>`;
}
const localTime = (value, includeDate = false) => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: includeDate ? 'medium' : undefined, timeStyle: 'medium', hour12: false }).format(new Date(value)) : null;
function readingStatus() {
  if (exampleMode) return '';
  const state = currentState(), last = snapshot?.lastSuccessAt || snapshot?.observedAt;
  if (friends && snapshot && state.id !== 'unavailable') {
    const heard = friends.heard(), asleep = friends.asleep() && state.id === 'stopped';
    return `<div class="reading-status" role="status"><span><b>${asleep ? 'Asleep' : state.short}</b> · ${esc(site.host)}${heard ? ` · Last heard ${localTime(heard, true)}` : ''}${friends.simulation() ? ' · Simulation' : ''}</span><button class="mc-button" id="refresh-status" ${reading ? 'disabled' : ''}>${reading ? 'Reading…' : 'Refresh status'}</button></div>`;
  }
  const reason = friends ? `No recent report from ${esc(site.host)}.` : snapshot?.errors?.includes('SOURCE_NOT_ENABLED') ? 'Live source is not enabled on this preview.' : 'Could not read the host.';
  const text = !snapshot ? 'Reading server status…' : state.id === 'unavailable' ? `${state.stale ? 'Readings expired.' : reason}${last ? ` Last successful read ${localTime(last)}.` : ''}` : `The host · Updated ${localTime(snapshot.observedAt)}${snapshot.errors?.length ? ' · Some readings unavailable' : ''}`;
  return `<div class="reading-status" role="status"><span><b>${!snapshot ? 'Connecting' : state.short}</b> · ${text}</span><button class="mc-button" id="refresh-status" ${reading ? 'disabled' : ''}>${reading ? 'Reading…' : 'Refresh status'}</button></div>`;
}

function signal(state) {
  const level = state.tone === 'green' ? 5 : state.tone === 'amber' ? 3 : 0;
  return `<span class="signal ${state.progress === null ? 'unknown' : ''}" aria-hidden="true">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= level ? 'on' : ''}"></i>`).join('')}</span>`;
}
function joinAddress(cls = '') {
  if (friends && !address()) return `<div class="join-address ${cls}"><span class="join-label">Server address</span><span class="join-row"><span class="join-field muted-field">${friends.me()?.permissions?.includes('address.view') ? 'Not set' : friends.me() ? 'Hidden for your rank' : 'Log in to see it'}</span>${friends.me() || exampleMode ? '' : '<a class="mc-button join-copy" href="#/login">Log in</a>'}</span></div>`;
  return `<div class="join-address ${cls}"><span class="join-label">Server address</span><span class="join-row"><span class="join-field" id="join-field-${cls || 'main'}">${esc(address())}</span><button class="mc-button join-copy" type="button" data-copy-address aria-describedby="join-field-${cls || 'main'}">Copy</button></span></div>`;
}
function activeRow(state) {
  return `<a class="server-row selected" id="survival-card" href="${routeLink('overview')}" aria-label="Open ${worldTitle()} server"><span class="row-icon">${cube('row-cube')}</span><span class="row-main"><strong>${worldTitle()}</strong><span class="motd">${state.description}</span><span class="row-meta">${friends ? `${esc(site.host)} · ${esc(site.loader)} ${gameVersion()}` : `${gameVersion()} · Memory ${metric(state.heap)} / ${state.heapMax ?? '?'} GiB · ${metric(state.tps)} TPS`}</span></span><span class="row-right"><span class="row-count">${metric(state.online)}<small>/${state.maxPlayers ?? '?'}</small></span>${signal(state)}${badge(state)}</span></a>`;
}
// Worlds list, Add world form and buttons come from manage.js.
function picker() {
  return `<div class="logo"><h1 class="mc-title">${esc(site.name)}</h1><span class="splash" aria-hidden="true">${splash}</span></div>
    <div id="worlds-mount" class="picker-worlds">${manage.worldsHTML()}</div>
    ${joinAddress()}
    <p class="legal">${LEGAL}</p>`;
}
function hero(state, section) {
  const title = sections.find(s => s.id === section)?.name || 'Overview';
  const main = section === 'overview';
  return `<section class="hero ${main ? 'hero-overview' : 'hero-small'}"><div class="hero-text"><p class="eyebrow">${worldTitle().toUpperCase()} / ${title.toUpperCase()}</p><h1 class="mc-title">${main ? worldTitle() : title}</h1>${main ? `<span class="splash" aria-hidden="true">${splash}</span>` : ''}${main ? `<p class="hero-sub">${state.description}</p>${joinAddress('hero-join')}` : ''}</div><div class="sign"><div class="sign-board">${badge(state)}<strong>${esc(site.loader)} ${gameVersion()}</strong><span>${esc(site.host)}</span>${main && site.map ? `<a class="sign-map" href="${routeLink('map')}">World map ${icon('arrow')}</a>` : ''}</div></div></section>`;
}
function statCard(name, value, unit, subtitle, gaugeHtml, cls = '', href = '') {
  const content = `<div class="metric-label">${name}</div><div class="metric-value">${value}<small>${unit}</small></div><div class="gauge">${gaugeHtml}</div>${subtitle ? `<p>${subtitle}</p>` : ''}`;
  return href ? `<a class="metric-card metric-link ${cls}" href="${href}" aria-label="View players online">${content}</a>` : `<article class="metric-card ${cls}">${content}</article>`;
}
function performanceCards(state) {
  const tps = state.tps === null ? null : Math.round(Number(state.tps)) / 2;
  const heap = state.heap === null ? null : Math.round(Number(state.heap) * 2) / 2;
  const tick = state.tick === null ? '<div class="xp unknown"></div>' : `<progress class="xp" value="${state.tick}" max="50" aria-label="${exampleMode ? 'Example' : 'Reported median'} tick time out of 50 milliseconds">${state.tick} ms</progress>`;
  return `${statCard('Tick rate', metric(state.tps), 'TPS', state.tps === null ? 'No current reading' : (exampleMode ? 'Average over 5 seconds' : 'Reported by the server'), gauge('heart', 10, tps))}
    ${statCard('Memory', metric(state.heap), ` / ${state.heapMax ?? '?'} GiB`, state.heap === null ? 'No current reading' : (exampleMode ? 'One gem per GiB of Java heap' : 'Reported by the host'), gauge('gem', 6, heap))}
    ${statCard('Tick time', metric(state.tick), 'ms', state.tick === null ? 'No current reading' : (exampleMode ? 'Under 50 ms keeps up with play' : 'Median tick · last 10 seconds'), tick, state.tick === null ? '' : Number(state.tick) > 50 ? 'xp-card slow' : 'xp-card')}`;
}
function hud(state) {
  const faces = currentNames();
  if (friends) return friendsHud(state, faces);
  const heads = Array.from({ length: 5 }, (_, i) => slot(state.online === null ? '<b>?</b>' : faces[i] ? head(faces[i]) : '')).join('');
  return `<section class="hud" aria-label="Server vitals">
    ${statCard('Players online', metric(state.online), `/ ${state.maxPlayers ?? '?'}`, state.online === null ? 'No current player count' : state.online ? esc(faces.slice(0, 3).join(', ') + (faces.length > 3 ? ` +${faces.length - 3}` : '')) : 'Nobody online', heads, 'players', routeLink('players'))}
    ${performanceCards(state)}
  </section>`;
}
// Friends' vitals: players and world facts for everybody, performance for accounts.
const count = value => value == null ? '?' : Number(value).toLocaleString('en-US');
function friendsHud(state, faces) {
  // Who is online is public: a public server shows your name anyway.
  const f = facts;
  const heads = Array.from({ length: 5 }, (_, i) => slot(state.online === null ? '<b>?</b>' : faces[i] ? head(faces[i]) : i < (state.online || 0) ? '<b>?</b>' : '')).join('');
  const who = state.online === null ? 'No current player count' : !state.online ? 'Nobody online' : esc(faces.slice(0, 3).join(', ') + (faces.length > 3 ? ` +${faces.length - 3}` : ''));
  const days = f?.worldDays, hearts = f?.heartsLost;
  return `<section class="hud" aria-label="Server vitals">
    ${statCard('Players online', metric(state.online), `/ ${state.maxPlayers ?? '?'}`, who, heads, 'players', routeLink('players'))}
    ${statCard('World age', count(days), 'days', f ? '' : 'No reading', gauge('heart', 10, days == null ? null : Math.min(10, days / 10)))}
    ${statCard('Deaths', count(f?.deaths), '', f ? `${count(hearts)} hearts lost in total` : 'No reading', gauge('heart', 10, hearts == null ? null : Math.max(0, 10 - Math.min(10, (f.deaths || 0) / 5))))}
    ${statCard('Time played', count(f?.playHours), 'h', f ? `${count(f.players)} players · ${count(f.travelKm)} km travelled` : 'No reading', gauge('gem', 6, f?.playHours == null ? null : Math.min(6, f.playHours / 20)))}
  </section>${friends.me() ? `<section class="hud hud-performance" aria-label="Server performance">${performanceCards(state)}</section>` : ''}`;
}
async function loadPerformance() {
  if (!await friends.readPerformance() || !snapshot) return;
  snapshot = { ...snapshot, metrics: friends.snapshot().metrics };
  updateLiveUI();
}
async function loadFacts() {
  const boards = await friends.boards();
  if (boards?.facts) { facts = boards.facts; if (parseRoute(location.hash).section === 'overview') updateLiveUI(); }
}
function friendsOverview(state) {
  const f = facts, row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const done = friends.recentAction();
  return `${hud(state)}
    <div class="overview-grid">
      <section class="panel world-panel"><div class="panel-heading"><h2>This world</h2><span class="text-muted">${exampleMode ? 'EXAMPLE DATA' : 'HOST REPORT'}</span></div>
        <div class="world-body friends-world"><dl class="server-facts world-facts">${f ? [
          row('Blocks mined', count(f.blocksMined)), row('Mobs defeated', count(f.mobKills)), row('Diamonds found', count(f.diamonds)), row('Items crafted', count(f.itemsCrafted)),
          row('Most dangerous mob', f.topKiller ? `${esc(f.topKiller.mob)} · ${count(f.topKiller.count)} deaths` : '?'), row('Most hunted', f.mostHunted ? `${esc(f.mostHunted.mob)} · ${count(f.mostHunted.count)}` : '?')].join('') : row('Facts', 'Not reported yet')}</dl>
          <a class="mc-button" href="${routeLink('leaderboard')}">${icon('cup')} See the leaderboards ${icon('arrow')}</a>
          ${site.map ? `<a class="mc-button" href="${routeLink('map')}">${icon('grass')} Explore in 3D ${icon('arrow')}</a>` : ''}
          ${state.hint ? `<p class="world-hint">${icon('info')}<span>${state.hint}</span></p>` : ''}
        </div></section>
    </div>
    <section class="chat-log" aria-label="At a glance"><span><b>&lt;Server&gt;</b> ${state.label} · ${worldTitle()}${exampleMode ? ' · example' : ''}${done ? ` · ${esc(done.text)}` : ''}</span>${friends.visible('console') ? `<a href="${routeLink('console')}">View console ${icon('arrow')}</a>` : `<a href="${routeLink('leaderboard')}">Leaderboards ${icon('arrow')}</a>`}</section>`;
}
function portal(name, cls, state, value) {
  if (!exampleMode) { const item = state.generation?.[cls]; value = item?.state === 'complete' ? 'Complete' : item?.percent != null ? `${item.percent}%` : 'Unknown'; } 
  return `<div class="portal ${cls}"><span class="portal-tile"></span><span>${name}<small>${!exampleMode ? value : state.progress === null ? 'Unknown' : value}</small></span></div>`;
}
function overview(state) {
  if (friends) return friendsOverview(state);
  const generating = currentState().id === 'generating' || (exampleMode && scenario === 'generating');
  const known = state.progress !== null;
  return `${hud(state)}
    <div class="overview-grid">
      <section class="panel world-panel"><div class="panel-heading"><h2>${generating ? 'World generation' : 'World map'}</h2><span class="text-muted">${exampleMode ? 'EXAMPLE DATA' : 'PRE-GENERATION'}</span></div>
        <div class="world-body"><a class="map-stage" href="${routeLink('map')}" aria-label="Explore the server world in 3D"><div class="map-slab"><canvas id="chunk-map" width="246" height="246" role="img" aria-label="${known ? `Example map of generated chunks, ${state.progress}% complete` : 'Chunk map unavailable'}"></canvas><i class="slab a"></i><i class="slab b"></i></div><span class="map-open-label">Explore in 3D ${icon('arrow')}</span></a>
        <div class="world-content">${known ? '' : '<strong class="world-line">Status unknown</strong>'}
          <div class="progress-label"><span>${!known ? 'No generation reading' : generating ? 'Overworld generation' : exampleMode ? 'Example world preparation' : 'Overworld preparation'}</span><strong>${metric(state.progress, '%')}</strong></div>
          ${known ? `<progress class="xp" value="${state.progress}" max="100" aria-label="${exampleMode ? 'Example' : 'Reported'} overworld generation">${state.progress}%</progress>` : '<div class="xp unknown"></div>'}
          ${state.hint ? `<p class="world-hint">${icon('info')}<span>${state.hint}</span></p>` : ''}
          <div class="dimensions">${portal('Overworld', 'overworld', state, `${state.progress ?? 0}%`)}${portal('Nether', 'nether', state, 'Prepared')}${portal('The End', 'end', state, 'Prepared')}</div>
        </div></div></section>
    </div>
    <section class="chat-log" aria-label="At a glance"><span><b>&lt;Server&gt;</b> ${state.label} · ${worldTitle()}${exampleMode ? ' · example' : ''}</span><a href="${routeLink('console')}">View console ${icon('arrow')}</a></section>`;
}
// The map is served from the saved files on the host, so it also works while the
// server is off; say which one the owner is seeing.
function mapCaption(name) {
  const state = currentState();
  const note = exampleMode ? '' : state.id === 'running' || state.id === 'generating' ? ' · Live' : state.id === 'stopped' ? ' · Saved map, server off' : ' · Saved map';
  return `<p class="map-caption">Survival · ${name}${note}</p>`;
}
function mapPage(route) {
  const selected = dimensions.find(item => item.id === route.dimension);
  const viewer = mapViewerURL(route.dimension, friends && { origin: friends.mapOrigin() });
  return `<section class="world-explorer" aria-label="3D server world map">
    <div class="map-page-heading"><div><p class="eyebrow">SURVIVAL / EXPLORE</p><h1 class="mc-title">World map</h1></div><a class="mc-button" href="${routeLink('overview')}">Back to overview ${icon('arrow')}</a></div>
    <nav class="map-dimensions" aria-label="Map dimension">${dimensions.map(item => `<a class="portal ${item.id === 'end' ? 'end' : item.id} ${selected.id === item.id ? 'selected' : ''}" href="${routeLink('map')}/${item.id}" ${selected.id === item.id ? 'aria-current="page"' : ''}><span class="portal-tile" aria-hidden="true"></span>${item.name}</a>`).join('')}</nav>
    <div class="world-map-viewport" data-dimension="${selected.id}">${viewer ? `<iframe class="world-map-frame" src="${viewer}" title="${selected.name} - server world in 3D" sandbox="allow-scripts allow-same-origin" allow="fullscreen"></iframe>` : `<div class="map-unavailable" role="status">${icon('grass', 'map-empty-icon')}<h2>${friends && !friends.mapOrigin() ? (exampleMode ? 'Example: no map' : friends.ready() ? 'The map is not connected yet' : 'Loading map') : `No ${selected.name} map yet`}</h2></div>`}</div>
    ${mapCaption(selected.name)}<p class="legal map-legal">${LEGAL}</p>
  </section>`;
}
function legalPage() {
  return `<section class="panel legal-page"><h1>Legal and contact</h1>
    <p>${esc(site.name)} is an independent fan project for a private Minecraft server. This is not an official Minecraft website, and it is not affiliated with or endorsed by Mojang or Microsoft.</p>
    <h2>Fan content and fair use</h2><p>Minecraft is referenced to identify the game this project supports. Its name and related trademarks remain the property of Mojang and Microsoft.</p>
    <p>This project aims to follow the <a href="https://www.minecraft.net/en-us/usage-guidelines" target="_blank" rel="noopener noreferrer">Minecraft Usage Guidelines</a>. Any fair use or fair dealing exception depends on applicable law and the specific use; this notice does not grant permission to reuse Minecraft content.</p>
    <h2>Minecraft names and creatures</h2><p>Minecraft and its names, characters and worlds belong to Mojang and Microsoft. The creatures and scenery shown here are fan art drawn for this site and are not official art.</p>
    <h2>Player skins</h2><p>Player-created skins are displayed as profile artwork. Rights remain with their respective creators.</p>
    <h2>Lettering</h2><p>Text uses the Monocraft font, under the SIL Open Font License. It is not an official Mojang font.</p>
    <h2>Who runs this site</h2><p>This personal, unpaid project is run by ${owner.name}, who is responsible for this site and the server. Mojang and Microsoft do not operate it.</p>
    <a class="mc-button" href="#/servers">Back to servers ${icon('arrow')}</a>
    <section class="legal-contact" aria-labelledby="legal-contact-title"><h2 id="legal-contact-title">Contact</h2>${friends ? '<p>For questions or concerns about this site, message the person who runs this server.</p>' : `<p>For questions or concerns about this site:</p><details><summary>Show contact email</summary><p><a href="mailto:${owner.contact}">${owner.contact}</a></p></details>`}</section></section>`;
}
// Below bedrock. Decoration only: nothing here reports anything about the real server.
function nether() {
  return `<section class="nether-zone" aria-label="Below bedrock, a decorative view of the whole Nether"><canvas id="nether-stage" aria-hidden="true"></canvas><div class="nether-roof" aria-hidden="true"></div><div class="nether-text"><h2 class="mc-title nether-title">The Nether</h2><span class="splash" aria-hidden="true">Mind the lava!</span><button class="mc-button" id="climb">${icon('arrow', 'up')} Climb back up</button></div></section>`;
}
// Plain answer to "is it on, and what can I press?" from the measured state and the controls.
function controlGuide(state) {
  if (exampleMode) return ['muted', friends ? `Example data · ${EXAMPLE_RANKS[friends.exampleRank()].label}. Nothing is sent.` : 'Example data. Controls are not connected.'];
  const mode = controls.mode();
  if (friends && mode === 'readonly') return ['muted', 'Not logged in'];
  if (friends && !friendsButtons().length) return ['muted', 'No server controls for your rank'];
  if (mode === 'busy') return ['info', controls.message()];
  if (friends && controls.failure()) return ['warn', controls.failure()];
  const read = snapshot?.observedAt ? ` · checked ${localTime(snapshot.observedAt)}` : '';
  if (mode === 'locked') return ['warn', `Buttons locked: ${controls.message().replace(/\.$/, '')}. The server reads ${state.short.toLowerCase()}${read}.`];
  if (mode === 'readonly') return ['muted', controls.message()];
  if (!snapshot) return ['info', 'Checking the server…'];
  if (state.id === 'unavailable') {
    const last = snapshot.lastSuccessAt || snapshot.observedAt;
    return ['warn', `No current reading${last ? ` · last ${localTime(last)}` : ''}`];
  }
  const players = state.online == null ? '' : ` · ${state.online} ${state.online === 1 ? 'player' : 'players'}`;
  return {
    stopped: ['ok', `Off${read}`],
    running: ['ok', `On${players}${read}`],
    generating: ['ok', `Pre-generating the world${read}`],
    starting: ['info', `Starting${read}`],
  }[state.id] || ['muted', `The server reads ${state.short.toLowerCase()}${read}.`];
}
const lockedReason = (action, state) => {
  if (exampleMode) return 'Example data';
  const mode = controls.mode();
  if (friends && mode === 'ready' && !controls.can(action, state)) return action === 'start' ? (['running', 'starting'].includes(state.id) ? 'Already on' : 'Wait for the current action') : state.id !== 'running' ? 'The server is not on' : action === 'stop' && !friends.has('server.stop.players') ? 'Your rank can stop it only when nobody is online' : 'Not allowed';
  if (mode !== 'ready') return mode === 'busy' ? 'A command is running' : mode === 'locked' ? 'Locked until the last command is reviewed' : 'Controls not connected';
  return controls.can(action, state) ? '' : action === 'start' ? 'Start needs a fresh Stopped reading' : `${action[0].toUpperCase()}${action.slice(1)} needs a fresh Running reading`;
};
// Friends see only the buttons their rank could ever use (visitors see all three, locked, so they know what logging in gives).
function friendsButtons() {
  if (!friends.me()) return ['start', 'restart', 'stop'];
  return [['start', 'server.start'], ['restart', 'server.restart'], ['stop', 'server.stop.empty'], ['stop', 'server.stop.players']].filter(([, p]) => friends.has(p)).map(([a]) => a).filter((a, i, all) => all.indexOf(a) === i);
}
const BUTTONS = { start: ['play', 'Start', 'primary big'], restart: ['refresh', 'Restart', ''], stop: ['stop', 'Stop', 'danger'] };
function launchbar(state) {
  if (friends) return `<section class="launchbar" aria-label="Server controls"><div class="launch-world">${cube('launch-cube')}<span><strong>${worldTitle()}</strong><small>${esc(site.loader)} ${gameVersion()} · ${state.short}</small></span></div>${(([tone, text]) => `<p class="disconnected control-feedback guide-${tone}" role="status">${icon('info')}${esc(text)}</p>`)(controlGuide(state))}<div class="control-buttons">${friendsButtons().map(a => { const [i, label, cls] = BUTTONS[a], why = lockedReason(a, state); return `<button id="control-${a}" class="mc-button ${cls}" ${why ? `disabled title="${esc(why)}"` : ''}>${icon(i)} ${label}</button>`; }).join('')}</div></section>`;
  return `<section class="launchbar" aria-label="Server controls"><div class="launch-world">${cube('launch-cube')}<span><strong>${worldTitle()}</strong><small>${esc(site.loader)} ${gameVersion()} · ${state.short}</small></span></div>${(([tone, text]) => `<p class="disconnected control-feedback guide-${tone}" role="status">${icon('info')}${text}</p>`)(controlGuide(state))}<div class="control-buttons"><button id="control-start" class="mc-button primary big" ${lockedReason('start', state) ? `disabled title="${lockedReason('start', state)}"` : ''}>${icon('play')} Start</button><button id="control-restart" class="mc-button" ${lockedReason('restart', state) ? `disabled title="${lockedReason('restart', state)}"` : ''}>${icon('refresh')} Restart</button><button id="control-stop" class="mc-button danger" ${lockedReason('stop', state) ? `disabled title="${lockedReason('stop', state)}"` : ''}>${icon('stop')} Stop</button></div></section>`;
}
// The map is a square spiral, the order the pre-generator actually walks chunks.
const SIZE = 41, CELL = 6;
function spiral() {
  const cells = []; let x = 0, y = 0, dx = 1, dy = 0, run = 1, step = 0, turns = 0;
  const half = (SIZE - 1) / 2;
  for (let n = 0; n < SIZE * SIZE; n++) {
    cells.push([x + half, y + half]);
    x += dx; y += dy;
    if (++step === run) { step = 0; [dx, dy] = [-dy, dx]; if (++turns % 2 === 0) run++; }
  }
  return cells;
}
function biome(x, y) {
  const a = Math.sin(x * .52 + 1.7) + Math.cos(y * .44 - .6) + Math.sin((x - y) * .23);
  const b = Math.sin(x * 1.13 + y * .71) * .45;
  const v = a + b;
  return v < -1.45 ? '#3f76e4' : v < -1.2 ? '#dbcf8e' : v > 1.5 ? '#e6edf2' : v > .7 ? '#2f7a25' : (x * 7 + y * 13) % 5 === 0 ? '#5f9f35' : '#6fb03f';
}
const order = spiral();
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let mapRun = 0;
function syncMotion() {
  document.documentElement.classList.toggle('paused', document.hidden);
  if (document.hidden) {
    mapRun++;
    document.querySelector('#world-events').replaceChildren();
  } else drawChunks(false);
}
document.addEventListener('visibilitychange', syncMotion);
motion.addEventListener('change', syncMotion);
syncMotion();
function drawChunks(animate) {
  const canvas = document.querySelector('#chunk-map');
  if (!canvas || document.hidden) return;
  const context = canvas.getContext('2d');
  const state = currentState(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const target = state.progress === null ? 0 : Math.round(order.length * state.progress / 100);
  const run = ++mapRun, started = performance.now(), fillTime = animate && !still ? 2200 : 0;
  function frame(now) {
    if (document.hidden || run !== mapRun || !canvas.isConnected) return;
    const eased = fillTime ? Math.min(1, (now - started) / fillTime) : 1;
    const done = Math.round(target * eased);
    context.fillStyle = '#1b1b1f'; context.fillRect(0, 0, canvas.width, canvas.height);
    order.forEach(([x, y], index) => {
      context.fillStyle = index < done ? biome(x, y) : state.progress === null ? ((x + y) % 2 ? '#3a3a3a' : '#2b2b2b') : ((x + y) % 2 ? '#26262b' : '#2e2e34');
      context.fillRect(x * CELL, y * CELL, CELL, CELL);
    });
    if (scenario === 'generating' && done < order.length) {
      for (let i = 0; i < 12; i++) { const cell = order[done + i]; if (!cell) break; const glow = still ? 1 : .5 + .5 * Math.sin(now / 190 + i * .75); context.fillStyle = `rgb(255,${Math.round(190 + 65 * glow)},${Math.round(60 + 60 * glow)})`; context.fillRect(cell[0] * CELL, cell[1] * CELL, CELL, CELL); }
    }
    if (still || ((exampleMode ? scenario : currentState().id) !== 'generating' && eased >= 1)) return;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
function syncWorld(route) {
  const html = document.documentElement;
  html.dataset.sky = exampleMode ? scenario : snapshot ? currentState().id : 'pending'; html.dataset.page = route.page;
  html.dataset.section = route.section || '';
  const ground = document.querySelector('.ground');
  // Leave the overview's lower shoreline clear of the opaque content foreground.
  const inset = route.section === 'overview' ? 48 : 58;
  // Layout offsets exclude the temporary page-entrance translation.
  let groundTop = 0;
  for (let node = ground; node; node = node.offsetParent) groundTop += node.offsetTop;
  html.style.setProperty('--world-h', ground ? `${groundTop + inset}px` : '100vh');
  world?.setOnline(onlineNow());
  world?.sync();
}
function render(focusHeading = false, animation = 'none') {
  let route = parseRoute(location.hash);
  const gate = gateFor(route);
  if (gate) route = { page: 'gate', section: route.section, gate };
  else if (route.page === 'server' && !visibleSection(route.section) || !friends && ACCOUNT_PAGES[route.page]) route = { page: 'not-found' };
  root.dataset.gate = gate;
  const enteringServer = route.page === 'server' && root.dataset.page !== 'server';
  root.dataset.page = route.page;
  const state = currentState();
  document.title = `${friends ? '' : 'DEV · '}${route.page === 'server' ? `${sections.find(s => s.id === route.section).name} · ${manage.activeWorld()?.title || server.name}` : route.page === 'legal' ? 'Legal and contact' : ACCOUNT_PAGES[route.page] || (route.page === 'gate' ? sections.find(s => s.id === route.section).name : route.page === 'not-found' ? 'Page not found' : 'Your servers')} · ${site.name}`;
  let content;
  if (route.page === 'servers') content = picker(state);
  else if (route.page === 'legal') content = legalPage();
  else if (ACCOUNT_PAGES[route.page]) content = '<div id="account-page"></div>';
  else if (route.page === 'gate') content = gatePage(route);
  else if (route.section === 'map') content = mapPage(route);
  else if (route.page === 'not-found') content = `<section class="panel empty-state void-page"><h1>Page not found.</h1><a class="mc-button primary" href="#/servers">Back to servers ${icon('arrow')}</a></section>`;
  else content = `<div class="hero-wrap${route.section === 'overview' ? ' overview-world-wrap' : ''}">${hero(state, route.section)}</div><div class="ground"><div class="ground-inner page-content">${route.section === 'overview' ? overview(state) : siteOnly(route) ? friends.view(route.section) : manage.view(route.section)}</div><div class="bedrock"><span>${esc(site.name)} / Minecraft</span><span>${friends ? friendsBadge() : exampleMode ? 'Example data' : controls.connected() ? 'Dev · Owner panel' : 'Dev · Status only'}</span><p class="legal">${LEGAL}</p></div>${nether()}</div>`;
  root.innerHTML = `${sidebar(route, enteringServer)}<div class="workspace ${route.page !== 'server' ? 'picker-workspace' : ''}">${toolbar(route)}${readingStatus()}<main id="main" class="${animation === 'page' ? 'page-enter' : animation === 'state' ? 'state-enter' : ''}" tabindex="-1">${content}</main>${route.page === 'server' && route.section !== 'map' ? launchbar(state) : ''}</div><dialog id="about-dialog"><div class="dialog-heading"><h2>About</h2><button id="close-about" class="icon-button" aria-label="Close about dialog">X</button></div><dl class="about-facts"><div><dt>Server</dt><dd>${worldTitle()} · ${esc(site.loader)} ${gameVersion()} · ${esc(site.host)}</dd></div><div><dt>Data</dt><dd>${exampleMode ? 'Example: sample readings, nothing is sent' : friends ? 'The host' : 'Live from the host'}</dd></div><div><dt>Access</dt><dd>${friends ? (friends.me() ? `${esc(friends.me().name)} · ${esc(friends.me().rank || 'No rank')} ` : 'Visitor') : exampleMode ? 'None' : controls.connected() ? 'Owner' : 'Status only'}</dd></div></dl><button class="mc-button primary" id="dismiss-about">Close</button></dialog>`;
  document.querySelector('#refresh-status')?.addEventListener('click', refreshStatus);
  document.querySelector('#scenario')?.addEventListener('change', event => { scenario = event.target.value; render(false, 'state'); document.querySelector('#scenario').focus(); });
  document.querySelector('#example-rank')?.addEventListener('change', event => { friends.setExampleRank(event.target.value); manage.leave(); render(false, 'state'); document.querySelector('#example-rank').focus(); });
  document.querySelector('#logout')?.addEventListener('click', () => friends.logout());
  document.querySelector('#gate-login')?.addEventListener('click', () => { try { sessionStorage.setItem('after-login', location.hash); } catch {} });
  document.querySelector('#about').addEventListener('click', () => document.querySelector('#about-dialog').showModal());
  for (const id of ['close-about', 'dismiss-about']) document.querySelector(`#${id}`).addEventListener('click', () => document.querySelector('#about-dialog').close());
  document.querySelector('.metric-link.players')?.addEventListener('click', () => manage.playersTab('online'));
  document.querySelector('#climb')?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  manage.loadWorlds();
  if (siteOnly(route)) { manage.leave(); friends.mount(route.section, document.querySelector('#friends-page')); }
  else if (route.page === 'server' && MANAGED.includes(route.section)) manage.mount(route.section, document.querySelector('#manage'));
  else if (route.page === 'servers' && document.querySelector('#worlds-mount')) manage.mount('worlds', document.querySelector('#worlds-mount'));
  else manage.leave();
  if (friends && !siteOnly(route)) friends.leave();
  if (ACCOUNT_PAGES[route.page]) friends.account.mount(route.page, document.querySelector('#account-page'));
  else friends?.account.leave();
  if (friends && !facts && route.section === 'overview') loadFacts();
  if (friends && route.section === 'overview') loadPerformance();
  syncWorld(route);
  drawChunks(animation !== 'none');
  if (focusHeading) { document.querySelector('h1')?.setAttribute('tabindex', '-1'); document.querySelector('h1')?.focus(); window.scrollTo(0, 0); }
}
root.addEventListener('click', event => {
  const action = event.target.closest('[id^=control-]')?.id.slice(8);
  if (exampleMode || !['start', 'stop', 'restart'].includes(action) || !controls.can(action, currentState())) return;
  if (friends) {
    const n = currentState().online, name = manage.activeWorld()?.title || server.name;
    const text = action === 'start' ? `Start ${name}?` : `${action === 'stop' ? 'Stop' : 'Restart'} ${name}?${n ? ` ${n} ${n === 1 ? 'player is' : 'players are'} online, 60-second warning.` : ''}`;
    if (window.confirm(text)) void controls.request(action, currentState());
    return;
  }
  const detail = action === 'start' ? `Start ${manage.activeWorld()?.title || server.name}?` : `${action === 'stop' ? 'Stop' : 'Restart'} ${manage.activeWorld()?.title || server.name}? Connected players will be disconnected${currentState().id === 'generating' ? ' and world generation will be interrupted' : ''}.`;
  if (window.confirm(detail)) void controls.request(action, currentState());
});
root.addEventListener('click', async event => {
  const button = event.target.closest('[data-copy-address]');
  if (!button) return;
  const box = button.closest('.join-address');
  try {
    await navigator.clipboard.writeText(address());
    button.textContent = 'Copied';
    const orb = document.createElement('i');
    orb.className = 'xp-orb';
    orb.setAttribute('aria-hidden', 'true');
    button.append(orb);
  } catch {
    // Clipboard needs a secure page and permission. Select the text so a normal copy still works.
    const range = document.createRange(); range.selectNodeContents(box.querySelector('.join-field'));
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
  }
  clearTimeout(button.copyTimer);
  button.copyTimer = setTimeout(() => { if (button.isConnected) button.textContent = 'Copy'; }, 2000);
});
// A skip link moves keyboard focus without changing the hash-router page.
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  document.querySelector('#main')?.focus();
});
window.addEventListener('hashchange', () => render(true, 'page'));
window.addEventListener('resize', () => syncWorld(parseRoute(location.hash)));
render(false, 'page');
// Font swapping and wrapped toolbar text can change the shoreline's layout too.
const worldLayout = new ResizeObserver(() => syncWorld(parseRoute(location.hash)));
worldLayout.observe(root);

// Interaction must never depend on an animation or asset settling. The initial
// HTML is usable even if an older renderer is loaded during a preview update.
root.removeAttribute('inert');
root.setAttribute('aria-busy', 'false');
async function finishOpening() {
  const opening = document.querySelector('#opening');
  if (!opening) return;
  let automaticRefresh = false;
  try { automaticRefresh = sessionStorage.getItem('panel:auto-refresh') === '1'; sessionStorage.removeItem('panel:auto-refresh'); } catch {}
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || automaticRefresh) { opening.remove(); return; }
  opening.hidden = false;
  const hide = () => { opening.classList.add('is-ready'); setTimeout(() => opening.remove(), 240); };
  // Independent watchdog: a rejected/unsupported image API cannot strand a layer.
  const watchdog = setTimeout(hide, 1700);
  try {
    const images = Array.from(document.images, image => typeof image.decode === 'function' ? Promise.resolve().then(() => image.decode()) : Promise.resolve());
    const assets = Promise.allSettled([document.fonts?.ready ?? Promise.resolve(), ...images]);
    await Promise.all([
      Promise.race([assets, new Promise(resolve => setTimeout(resolve, 1200))]),
      new Promise(resolve => setTimeout(resolve, 680)),
    ]);
  } finally { clearTimeout(watchdog); hide(); }
}
finishOpening();

// The living world is decoration: if it cannot load, the panel still works.
import('./world.js').then(module => { if (module.start()) { world = module; feedWorld(null); loadPeople(); } }).catch(() => {});

// Players who have joined and their pets. Owner session only; read again every 10 minutes.
function feedWorld(pets) {
  if (!world) return;
  const list = known().sort((a, b) => (b.name === owner.name) - (a.name === owner.name));
  world.setPeople(list.map(p => ({ name: p.name, skin: p.skin })));
  if (pets) world.setPets(pets);
  world.setOnline(onlineNow());
}
async function loadPeople() {
  if (peopleBusy || !(exampleMode || (friends ? friends.ready() : controls.token()))) return;   // the friends' site first has to know who is asking
  peopleBusy = true;
  try { const result = await manage.people(); noPlayers = !result.players; noPets = !result.pets; feedWorld(result.pets); }
  catch { noPlayers = true; /* decoration only: the panel works without it */ }
  finally { peopleAt = Date.now(); peopleBusy = false; }
}
// A missing answer is asked for again soon; visitors may not see pets, so for them that is no gap.
const peopleMissing = () => noPlayers || noPets && (!friends || Boolean(friends.me()));
setInterval(() => { if (!document.hidden && Date.now() - peopleAt > (peopleMissing() ? 14000 : 600000)) loadPeople(); }, 15000);
onPeople(() => {
  const nav = document.querySelector('.nav-item .player-slot'); if (nav) nav.innerHTML = navIcon({ id: 'players' });
  const route = parseRoute(location.hash); if (route.page === 'server' && route.section === 'overview') updateLiveUI();
});

// Poll only while visible; cache/coalescing on the local server bounds queries.
function updateLiveUI() {
  if (!peopleAt && (friends || controls.token())) loadPeople();
  let route = parseRoute(location.hash);
  const gate = gateFor(route);
  if (gate !== (root.dataset.gate || '')) return render();
  if (gate) route = { page: 'gate', section: route.section, gate };
  else if (route.page === 'server' && !visibleSection(route.section)) route = { page: 'not-found' };
  if (siteOnly(route)) {
    for (const [sel, html] of [['.reading-status', readingStatus()], ['.launchbar', launchbar(currentState())], ['.sign-board .badge', badge(currentState())], ['.sidebar-bottom', friendsBottom()]]) { const node = document.querySelector(sel); if (node) node.outerHTML = html; }
    document.querySelector('#refresh-status')?.addEventListener('click', refreshStatus);
    document.querySelector('#about')?.addEventListener('click', () => document.querySelector('#about-dialog').showModal());
    document.querySelector('#logout')?.addEventListener('click', () => friends.logout());
    syncWorld(route); return;
  }
  const active = document.activeElement?.id;
  const aboutOpen = document.querySelector('#about-dialog')?.open;
  if (route.page === 'legal' || route.section === 'map' || friends && ACCOUNT_PAGES[route.page]) {
    // The site's first answer names the map's address; a page opened before it draws the map now.
    if (route.section === 'map' && friends?.mapOrigin() && !document.querySelector('.world-map-frame')) return render();
    if (ACCOUNT_PAGES[route.page]) friends.account.sync();
    const bar = document.querySelector('.reading-status'); if (bar) bar.outerHTML = readingStatus();
    document.querySelector('#refresh-status')?.addEventListener('click', refreshStatus);
    const caption = document.querySelector('.map-caption'); if (caption) caption.outerHTML = mapCaption(dimensions.find(item => item.id === route.dimension).name);
    syncWorld(route); return;
  }
  if (route.page === 'server' && MANAGED.includes(route.section)) {
    // Data pages keep their own state and inputs; only the status bar and controls refresh.
    const bar = document.querySelector('.reading-status'); if (bar) bar.outerHTML = readingStatus();
    document.querySelector('#refresh-status')?.addEventListener('click', refreshStatus);
    const launch = document.querySelector('.launchbar'); if (launch) launch.outerHTML = launchbar(currentState());
    const badgeNow = document.querySelector('.sign-board .badge'); if (badgeNow) badgeNow.outerHTML = badge(currentState());
    manage.statusChanged(); syncWorld(route);
    if (active && !document.getElementById(active)?.matches(':focus')) document.getElementById(active)?.focus({ preventScroll: true });
    return;
  }
  render();
  if (aboutOpen) document.querySelector('#about-dialog')?.showModal();
  if (active) document.getElementById(active)?.focus({ preventScroll: true });
}
function announceWorld(before, after) {
  const feed = document.querySelector('#world-events');
  if (document.hidden || after.players == null) feed.replaceChildren();
  if (document.hidden) return;
  for (const text of worldEvents(before, after).slice(-3)) {
    const toast = document.createElement('div');
    toast.textContent = text;
    if (feed.childElementCount >= 3) feed.firstElementChild.remove();
    feed.append(toast);
    setTimeout(() => toast.remove(), 5500);
  }
}
async function refreshStatus() {
  if (exampleMode || reading) return;
  const before = currentState();
  reading = true;
  const bar = document.querySelector('.reading-status'); if (bar) { bar.outerHTML = readingStatus(); document.querySelector('#refresh-status')?.addEventListener('click', refreshStatus); }
  try {
    if (friends) snapshot = await friends.refresh();
    else {
      const response = await fetch('/api/servers/survival/status', { cache: 'no-store', signal: AbortSignal.timeout(16000) });
      if (!response.ok) throw new Error('Status request failed');
      snapshot = validateStatus(await response.json());
    }
  } catch {
    snapshot = { status: 'unavailable', observedAt: null, expiresAt: null, lastSuccessAt: snapshot?.lastSuccessAt || snapshot?.observedAt || null, errors: ['NETWORK_FAILED'] };
  } finally {
    reading = false; clearTimeout(expiryTimer); updateLiveUI();
    announceWorld(before, currentState());
    if (snapshot.expiresAt) expiryTimer = setTimeout(updateLiveUI, Math.max(0, Date.parse(snapshot.expiresAt) - Date.now()) + 20);
  }
}
if (!exampleMode) {
  refreshStatus();
  controls.initialize();
  setInterval(() => { if (!document.hidden) refreshStatus(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { updateLiveUI(); refreshStatus(); } });
}
