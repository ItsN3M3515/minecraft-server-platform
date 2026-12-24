// Owner data pages: console, players, files, mods,
// backups and settings, read from the host through the private owner service.
// Everything shown from the server is escaped. Example mode uses labelled samples
// and never writes. Without the owner service the pages say where they work.
import { sprite } from './pixel.js';
import { site } from './identity.js';
import { head, known, setKnown } from './skins.js';
import { RULES, RULE_GROUPS, ruleLabel, ruleGroup } from './gamerules.js';
import { complete, commonStart, suggest } from './complete.js';

export const MANAGED = Object.freeze(['players', 'leaderboard', 'console', 'files', 'mods', 'backups', 'settings']);
const API = '/api/servers/survival';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = (name, cls = '') => sprite(name, cls);
// Minecraft's own date format, ISO text or epoch milliseconds.
const parseTime = value => typeof value === 'number' ? new Date(value) : new Date(String(value || '').replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d(?::\d\d)?) ?([+-]\d\d):?(\d\d)$/, '$1T$2$3:$4'));
const when = value => {
  const date = parseTime(value);
  return Number.isNaN(date.getTime()) ? '?' : new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
};
// Short form for lists: "11 Dec, 01:20" this year, with the year otherwise.
const shortWhen = value => {
  const date = parseTime(value);
  if (Number.isNaN(date.getTime())) return '?';
  const year = d => new Intl.DateTimeFormat('en-GB', { year: 'numeric' }).format(d);
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', ...(year(date) === year(new Date()) ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
};
const size = bytes => bytes == null ? '' : bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KiB` : bytes < 1073741824 ? `${(bytes / 1048576).toFixed(1)} MiB` : `${(bytes / 1073741824).toFixed(2)} GiB`;
const MESSAGES = {
  AUTOSAVE_OFF: 'Autosave is off. Type save-on in the console.',
  CONSOLE_CLOSED: 'The console closed. Check the server.',
  FILES_UNAVAILABLE: 'This connection has no files.',
  FILE_DAMAGED: 'The file on the server is damaged.',
  FILE_TOO_LARGE: 'The file is too large.',
  HOST_ANSWER_UNREADABLE: 'The host gave an unreadable answer.',
  HOST_KEY_REFUSED: 'The host refused the API key.',
  HOST_NOT_FOUND: 'The host does not know this server or file.',
  HOST_RATE_LIMIT: 'Too many requests to the host. Wait a minute.',
  HOST_REFUSED: 'The host refused the request.',
  HOST_UNREACHABLE: 'The host did not answer.',
  INVALID_MOD: 'That mod is not there, or both copies exist.',
  JUST_STOPPED: 'The server stopped a moment ago. Wait a minute.',
  NOT_STARTED_HERE: 'The server was started outside this website.',
  NOT_SUPPORTED: 'This connection cannot do that.',
  ONLY_PARTLY: 'Only partly replaced. Restore the newest backup.',
  SAVE_TIMEOUT: 'The server did not confirm the save.',
  SETTINGS_UNAVAILABLE: 'server.properties was not found.',
  STATUS_UNKNOWN: 'The state of the server is unknown.',
  SERVER_STOPPED: 'The server is off.',
  SERVER_RUNNING: 'Stop the server first.',
  WORLD_IN_USE: 'Stop the server first.',
  NAME_TAKEN: 'Something with that name already exists here.',
  NAME_DENIED: 'Names cannot contain slashes, control characters or leading/trailing spaces.',
  NOT_FOUND: 'Not found.',
  NOT_A_FOLDER: 'That is not a folder.',
  NOT_A_FILE: 'That is not a file.',
  PATH_DENIED: 'That item is protected.',
  DISK_FULL: 'Not enough free space on the host for this upload.',
  UPLOAD_INCOMPLETE: 'Upload interrupted. Nothing was replaced.',
  UPLOAD_TOO_LARGE: 'That file is too large to upload here.',
  NOT_A_WORLD: 'Not a Minecraft world (no level.dat). Nothing was replaced.',
  BAD_ARCHIVE: 'The archive could not be unpacked. Nothing was replaced.',
  WORLD_TYPE: 'Worlds upload as .zip, .tar, .tar.gz or .tgz.',
  DOWNLOAD_DENIED: 'This file holds secrets or addresses and cannot be downloaded.',
  INVALID_SETTING: 'A value is out of range. Nothing was saved.',
  EXAMPLE: 'Example data: nothing is sent.',
  USE_SERVER_CONTROLS: 'Use the Stop or Restart button.',
  FILE_CHANGED: 'Changed on the server meanwhile. Nothing was saved. Reload it.',
  INVALID_JSON: 'That is not valid JSON. Nothing was saved.',
  EDIT_DENIED: 'This file cannot be edited from the panel.',
  PLAYER_NOT_FOUND: 'No Minecraft account has that name.',
  ACTION_IN_PROGRESS: 'Another server task is running. Try again when it finishes.',
  CONSOLE_UNAVAILABLE: 'The console did not accept the command.',
  BACKUP_FAILED: 'The backup did not finish. Nothing was changed.',
  RESTORE_FAILED: 'The restore did not finish. The current world was kept.',
  NOT_IN_BACKUP: 'Backup incomplete. Nothing was replaced.',
  PLAN_CHANGED: 'Newer versions came out. Nothing was changed. Check again.',
  UPDATE_CHECK_FAILED: 'Update check failed. Nothing was changed.',
  UPDATE_TEST_FAILED: 'The test copy did not start. Nothing was installed.',
  UPDATE_GAVE_WAY: 'Update stopped: the server was started. Nothing was changed.',
  UPDATER_MISSING: 'Updater not installed on the host.',
  UPDATE_FAILED: 'The update did not finish. Check the version.',
  INVALID_LABEL: 'Up to 40 letters, numbers, spaces, dots or dashes.',
  INVALID_BACKUP: 'That backup id is not valid.',
  INVALID_WORLD: 'World title: up to 32 letters or numbers.',
  BACKUPS_UNAVAILABLE: 'The backup list could not be read on the host.',
  INVALID_REQUEST: 'The panel refused that request.',
  INVALID_GAMERULE: 'Invalid value. Nothing was changed.',
  NOT_CONFIRMED: 'The server did not confirm the change. Result unknown.',
  GAMERULES_UNAVAILABLE: 'The game rules file could not be read.',
  BACKUP_UNREADABLE: 'That backup could not be read for comparison.',
  INVALID_COMMAND: 'Commands are one line of up to 256 characters.',
  JOB_LOST: 'The website restarted. Result unknown.',
  ACTION_TIMEOUT: 'The host took too long to answer. Result unknown.',
  OWNER_ONLY: 'Preview: no server connection.',
  NETWORK: 'Could not reach the host. It may be asleep or offline.',
  NO_REPORT: 'No data from the host yet.',
  HOST_ASLEEP: 'The host is asleep.',
  HOST_SILENT: 'The host is not answering.',
  NOT_ALLOWED: "Your rank can't do this. Ask the owner.",
  LOGIN_REQUIRED: 'Log in first.',
  CONFIRM_REQUIRED: "Nothing was sent: confirm it's you first.",
  HOST_UNSURE: 'The host stopped answering. Result unknown.',
  TOO_MANY: 'Too many tries. Wait a few minutes.',
  UPLOAD_LIMIT: 'File too large.',
  SITE_NETWORK: 'Could not reach the site.',
};
const message = code => MESSAGES[code] || (String(code).startsWith('INSTALL_FAILED') ? `Install failed: ${String(code).slice(16) || 'no reason given'}` : 'Something went wrong on the host. Nothing else was changed.');

// Labelled samples so the layout can be reviewed without a server.
export const SAMPLE = {
  console: { ok: true, running: true, cursor: '1-1', lines: ['[12:00:01] [Server thread/INFO]: Done (6.2s)! For help, type "help"', '[12:03:44] [Server thread/INFO]: SampleExplorer joined the game', '[12:04:10] [Server thread/INFO]: <SampleExplorer> sample chat line', '[12:06:02] [Server thread/WARN]: Sample warning: can\'t keep up!'] },
  players: { ok: true, running: true, allowlistOn: false, enforceAllowlist: true, bannedIps: 0, allowlist: [{ name: 'SampleExplorer' }], ops: [{ name: 'SampleExplorer', level: 4 }], banned: [], people: [{ name: 'SampleExplorer', uuid: '00000000-0000-4000-8000-000000000000', lastSeen: '2026-12-11 01:20:00 -0500', stats: { playHours: 12.5, deaths: 3, mobKills: 140, playerKills: 0, distanceKm: 31.2, jumps: 2200 } }, { name: 'SampleMiner', uuid: null, lastSeen: '2026-12-09 18:05:00 -0500', stats: null }] },
  files: { ok: true, path: '', level: 'world', entries: [{ name: 'config', folder: true, modified: '2026-12-01T12:00:00Z' }, { name: 'world', folder: true, modified: '2026-12-01T12:00:00Z' }, { name: 'server.properties', size: 1500, modified: '2026-12-01T12:00:00Z', viewable: true, editable: true }] },
  read: { ok: true, path: 'server.properties', content: '# Sample file\nmotd=Survival\nmax-players=20\n', editable: false, mtime: '1' },
  mods: { ok: true, running: false, version: '26.3', loader: 'Fabric', mods: [{ file: 'sample-mod-1.0.jar', name: 'Sample mod', version: '1.0', description: 'Example entry.', enabled: true, size: 120000 }] },
  updates: { ok: true, auto: true, busy: false, untested: false, running: false, version: '26.3', state: { ok: true, waiting: [{ game: '26.4', reason: 'age', missing: [], released: 1796723740 }] }, history: [{ time: '2026-12-12T03:10:00Z', event: 'installed', by: 'auto', game: { from: '26.3', to: '26.3' }, loader: { from: '0.20.1', to: '0.20.1' }, mods: [{ name: 'Sample mod', from: '0.9', to: '1.0' }] }] },
  plan: { ok: true, running: false, set: 'a'.repeat(64), game: { from: '26.3', to: '26.4' }, loader: { from: '0.20.1', to: '0.20.1' }, mods: [{ name: 'Sample mod', from: '1.0', to: '1.1' }], waiting: [], unknown: [] },
  backups: { ok: true, running: false, auto: true, damage: [], history: [], update: { ok: true, update: true, checked: '2026-12-11T15:00:00Z', game: { now: '26.3', latest: '26.4' }, loader: { now: '0.20.1', latest: '0.20.1' }, mods: [{ file: 'sample-mod-1.0.jar', latest: '1.1' }], backup: null }, snapshots: [{ id: 'sample02', time: '2026-12-06T15:00:00Z', files: 1810, bytes: 951000000, added: 3000000, label: 'Before the dragon event', keep: true, kind: null }, { id: 'sample01', time: '2026-12-05T03:00:00Z', files: 1800, bytes: 950000000, added: 12000000, label: null, keep: false, kind: null }] },
  leaderboard: { ok: true, world: 'survival', facts: { worldDays: 42, players: 3, deaths: 19, blocksMined: 18450, playHours: 61.5, travelKm: 88.2, topKiller: { mob: 'creeper', count: 6 }, mobKills: 305, diamonds: 49, itemsCrafted: 1240, heartsLost: 410, mostHunted: { mob: 'sheep', count: 40 } },
    players: [{ name: 'SampleExplorer', deaths: 9, playHours: 30.5, mobKills: 210, travelKm: 51.2, jumps: 4100, fallMeters: 640, creeperDeaths: 4, cakeSlices: 7, trades: 33, sleeps: 21, itemsDropped: 950, diamonds: 18, blocksPlaced: 5200, stoneDug: 7400, toolsBroken: 6, fishCaught: 12, animalsBred: 40, heartsLost: 210, raidsWon: 1, debris: 4 },
      { name: 'SampleMiner', deaths: 6, playHours: 21.0, mobKills: 95, travelKm: 22.7, jumps: 2300, fallMeters: 300, creeperDeaths: 2, cakeSlices: 0, trades: 5, sleeps: 9, itemsDropped: 400, diamonds: 31, blocksPlaced: 1900, stoneDug: 9800, toolsBroken: 11, fishCaught: 0, animalsBred: 3, heartsLost: 150, raidsWon: 0, debris: 9 },
      { name: 'SampleBuilder', deaths: 4, playHours: 10.0, mobKills: 20, travelKm: 14.3, jumps: 800, fallMeters: 90, creeperDeaths: 0, cakeSlices: 12, trades: 60, sleeps: 15, itemsDropped: 120, diamonds: 2, blocksPlaced: 8800, stoneDug: 600, toolsBroken: 1, fishCaught: 25, animalsBred: 70, heartsLost: 30, raidsWon: 0, debris: 0 }] },
  worlds: { ok: true, running: false, worlds: [{ name: 'survival', title: 'Survival', active: true, generated: true, created: null, gamemode: 'survival', difficulty: 'hard', hardcore: 'false', 'level-seed': '' }, { name: 'creative', title: 'Creative', active: false, generated: false, created: '2026-12-07T19:00:00Z', gamemode: 'creative', difficulty: 'peaceful', hardcore: 'false', 'level-seed': '' }] },
  gamerules: { ok: true, running: true, saved: 1765450000, rules: [{ name: 'keep_inventory', type: 'bool', value: true }, { name: 'players_sleeping_percentage', type: 'int', value: 30 }, { name: 'spawn_monsters', type: 'bool', value: true }, { name: 'pvp', type: 'bool', value: true }, { name: 'mob_griefing', type: 'bool', value: true }, { name: 'advance_time', type: 'bool', value: true }, { name: 'fall_damage', type: 'bool', value: true }, { name: 'random_tick_speed', type: 'int', value: 3 }, { name: 'show_death_messages', type: 'bool', value: true }, { name: 'tnt_explodes', type: 'bool', value: true }] },
  skins: { ok: true, players: [{ name: 'SampleExplorer', uuid: '00000000-0000-4000-8000-000000000000', lastSeen: '2026-12-11 01:20:00 -0500', skin: null }, { name: 'SampleMiner', uuid: '00000000-0000-4000-8000-000000000001', lastSeen: '2026-12-09 18:05:00 -0500', skin: null }, { name: 'SampleBuilder', uuid: '00000000-0000-4000-8000-000000000002', lastSeen: null, skin: null }] },
  pets: { ok: true, partial: false, pets: [{ type: 'cat', place: 'overworld', ownerName: 'SampleMiner', variant: 'siamese', name: null, sitting: false, baby: false, collar: 14 }, { type: 'wolf', place: 'overworld', ownerName: 'SampleExplorer', variant: 'pale', name: 'Sample dog', sitting: false, baby: false, collar: 11 }] },
  diff: { ok: true, id: 'sample01', version: { then: '26.2', now: '26.3' }, loader: { then: '0.20.0', now: '0.20.1' }, world: { then: 'survival', now: 'survival' }, days: { then: 30, now: 42 }, modsAdded: ['sample-map-1.0.jar'], modsRemoved: [], modsDisabled: [], settings: [{ key: 'white-list', then: 'true', now: 'false' }], rules: [{ name: 'keep_inventory', then: false, now: true }], newPlayers: ['SampleBuilder'] },
  settings: { ok: true, running: false, mtime: '1', properties: { motd: 'Survival', difficulty: 'hard', gamemode: 'survival', 'max-players': '20', 'view-distance': '16', 'simulation-distance': '10', 'spawn-protection': '16', 'max-world-size': '29999984', 'white-list': 'false', pvp: 'true', 'level-name': 'world', 'server-port': '25565' } },
};

export function createManage({ source = null, token, example, online, link, onTask = () => {}, onWorlds = () => {}, activeRow = () => '', openLink = () => '#/servers' }) {
  let el = null, section = null, timer = null, mountId = 0, denied = false;
  const S = {
    console: { lines: [], cursor: null, running: null, error: null, notice: null },
    players: { data: null, error: null, tab: 'everyone', selected: null, notice: null, arm: null },
    leaderboard: { data: null, error: null, all: false, open: new Set() },
    worlds: { data: null, error: null, notice: null, form: false, arm: null, busy: false },
    files: { path: '', data: null, error: null, file: null, notice: null, dirty: false, arm: null, rename: null, mkdir: false, confirm: null, upload: null },
    mods: { data: null, error: null, notice: null },
    updates: { data: null, error: null, notice: null, plan: null, planError: null, checking: false, saving: false },
    backups: { data: null, error: null, notice: null, arm: null, glance: null },
    settings: { data: null, error: null, draft: {}, notice: null },
    rules: { data: null, error: null, notice: null, busy: null, filter: '', drafts: {} },
  };
  let job = null, access = source?.access();
  const CSRF = source ? 'x-csrf' : 'X-Panel-CSRF';

  // Public site: the same pages, each behind a permission of the visitor's
  // rank. `source.copy` answers from the Worker's published copy when the rank or a sleeping host
  // leaves no live reading; null means "ask the host", through the Worker, at the same addresses.
  const friends = Boolean(source);
  const slow = path => path.startsWith('/backups') || path === '/updates/plan';
  async function call(path, body, again = false) {
    const copy = source && await source.copy(path, body);
    if (copy) return copy;
    if (example) {
      if (body) return { ok: false, error: 'EXAMPLE' };
      const op = path.startsWith('/files/content') ? 'read' : path.startsWith('/backups/diff') ? 'diff' : path === '/updates/plan' ? 'plan' : path.split(/[/?]/)[1];
      return SAMPLE[op];
    }
    // The read-only preview has no owner session: say so without asking the server.
    if (!token()) { denied = true; return { ok: false, error: 'OWNER_ONLY' }; }
    let response;
    try {
      response = await fetch(API + path, body ? { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', [CSRF]: token() }, body: JSON.stringify(body), signal: AbortSignal.timeout(slow(path) ? 65000 : 30000) } : { cache: 'no-store', signal: AbortSignal.timeout(slow(path) ? 65000 : 30000) });
    } catch { return { ok: false, error: 'NETWORK' }; }
    if (!friends && (response.status === 404 || response.status === 405)) return { ok: false, error: 'OWNER_ONLY' };
    let result; try { result = await response.json(); } catch { return { ok: false, error: 'NETWORK' }; }
    // The site refused before doing anything, so sending it again after "is it still you?" is safe.
    return friends && result?.error === 'CONFIRM_REQUIRED' && !again && await source.confirm() ? call(path, body, true) : result;
  }
  // May this person change things here? The owner may everywhere; on the public site each page asks its own permission.
  const can = permission => !example && (friends ? source.can(permission) : Boolean(token()));
  // The read-only version of a page: no permission for the full one, or only the published copy to show.
  const plain = (permission, data) => friends && (Boolean(data?.copy) || !source.has(permission));
  const readOnly = () => friends ? (example ? 'Example: nothing is sent' : 'Read-only for your rank') : 'Owner panel only';
  const heading = (title, tag) => `<div class="panel-heading"><h2>${title}</h2><span class="text-muted">${tag}</span></div>`;
  // The last answer stays on the page when a reload fails, but it is not LIVE any more.
  const old = data => Boolean(data) && Object.values(S).some(s => s.data === data && s.error);
  const tag = (live, data) => example ? 'EXAMPLE DATA' : data?.copy ? source.tag() : old(data) ? 'OLD READING' : live;
  const note = (text, tone = 'info') => text ? `<p class="manage-note note-${tone}" role="status">${icon(tone === 'warn' ? 'info' : 'check')}<span>${esc(text)}</span></p>` : '';
  const failure = (code, retry) => `<section class="panel empty-state">${icon('info', 'big-px')}<h2>${code === 'OWNER_ONLY' ? 'Owner panel only' : 'Could not read this page'}</h2><p>${esc(message(code))}</p>${code === 'OWNER_ONLY' ? '' : `<button class="mc-button" data-do="${retry}">${icon('refresh')} Try again</button>`}</section>`;
  const loading = text => `<section class="panel empty-state"><p class="eyebrow">HOST</p><h2>${text}</h2></section>`;

  // Console ------------------------------------------------------------------
  const lineClass = line => /\/(WARN)\]/.test(line) ? 'warn' : /\/(ERROR|FATAL)\]/.test(line) ? 'error' : /joined the game|left the game/.test(line) ? 'join' : /\]: <[^>]+>/.test(line) ? 'chat' : '';
  const lineHTML = line => { const m = /^(\[\d\d:\d\d:\d\d\])\s?(.*)$/.exec(line); return `<div class="${lineClass(line)}"><span>${esc(m ? m[1] : '')}</span><code>${esc(m ? m[2] : line)}</code></div>`; };
  const consoleState = c => c.error && c.lines.length ? 'No answer · last log' : c.running === null ? 'Reading…' : c.running ? 'Server on · live' : 'Server off · last log';
  function consoleView() {
    const c = S.console;
    if (c.error && !c.lines.length) return failure(c.error, 'console-retry');
    return `<section class="panel console-panel">${heading('Server console', tag(consoleState(c).toUpperCase()))}
      <div class="console-output" id="console-log" role="log" aria-live="polite" aria-label="Server console">${c.lines.length ? c.lines.map(lineHTML).join('') : '<p>No log lines yet.</p>'}</div>
      <form class="console-input" id="console-form" autocomplete="off"><span>/</span><label class="visually-hidden" for="console-command">Minecraft console command</label><span class="ghost-wrap"><input id="console-command" maxlength="256" spellcheck="false" placeholder="${can('console.use') ? 'Minecraft command · Tab takes the grey guess' : readOnly()}" aria-describedby="console-hint" ${can('console.use') ? '' : 'disabled'}><span class="console-ghost" id="console-ghost" aria-hidden="true"></span></span><button class="mc-button" ${can('console.use') ? '' : 'disabled'}>Send ${icon('arrow')}</button></form>
      <div id="console-hint" class="console-hint" aria-live="polite"></div>
      <div id="console-note">${note(c.notice?.[1], c.notice?.[0])}</div></section>`;
  }
  async function pollConsole(id) {
    if (friends && !document.hidden && Date.now() >= nextCatalog) fetchCatalog(id);
    const c = S.console;
    const result = await call(`/console${c.cursor ? `?since=${encodeURIComponent(c.cursor)}` : ''}`);
    if (id !== mountId || section !== 'console') return;
    if (!result?.ok) { c.error = result?.error || 'NETWORK'; const head = el.querySelector('.panel-heading .text-muted'); if (!c.lines.length) draw(); else if (head) head.textContent = tag(consoleState(c).toUpperCase()); }
    else {
      const first = c.running === null || c.error;
      c.error = null; c.cursor = result.cursor; c.running = result.running;
      const fresh = result.reset ? (c.lines = result.lines.slice(-600), true) : result.lines.length ? (c.lines.push(...result.lines), c.lines = c.lines.slice(-600), true) : false;
      if (first || result.reset) draw();
      else if (fresh) {
        const log = el.querySelector('#console-log');
        const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
        log.querySelector('p')?.remove();
        log.insertAdjacentHTML('beforeend', result.lines.map(lineHTML).join(''));
        while (log.children.length > 600) log.firstElementChild.remove();
        if (stick) log.scrollTop = log.scrollHeight;
      }
    }
    if (!example && c.error !== 'OWNER_ONLY') timer = setTimeout(() => pollConsole(id), friends ? (document.hidden ? 30000 : 5000) : document.hidden ? 8000 : 2500);
  }
  async function sendCommand(text) {
    const c = S.console;
    if (!text.trim() || !can('console.use')) return;
    const result = await call('/console', { text });
    if (result?.ok) remember(text.trim().replace(/^\//, ''));
    c.notice = result?.ok ? ['ok', `Sent /${text.trim().replace(/^\//, '')}`] : ['warn', message(result?.error)];
    const box = el?.querySelector('#console-note'); if (box) box.innerHTML = note(c.notice[1], c.notice[0]);
    if (result?.ok) { const input = el.querySelector('#console-command'); if (input && input.value === text) { input.value = ''; updateGhost(input); } clearTimeout(timer); setTimeout(() => pollConsole(mountId), 400); }
  }

  // Tab completion: one match fills it in; several fill their shared start, then
  // each further Tab steps through them (Shift+Tab goes back).
  let cycle = null, catalog = null, nextCatalog = 0;
  async function fetchCatalog(id) {
    nextCatalog = Date.now() + 60000;
    if (!friends || !can('console.use')) return;
    try {
      const response = await fetch('/api/console-catalog', {cache:'no-store', signal:AbortSignal.timeout(8000)});
      const data = response.ok ? await response.json() : null;
      if (mountId !== id) return;
      catalog = data?.commands && Array.isArray(data.items) ? data : null;
      const input = el?.querySelector('#console-command');
      if (input) updateGhost(input);
    } catch { /* Built-in hints still work offline. */ }
  }
  const completionPlayers = () => [...new Set([...known().map(p => p.name), ...(online() || []).map(String), ...(S.players.data?.people || []).map(p => p.name)])];
  function showHint(matches, chosen) {
    const box = el?.querySelector('#console-hint'); if (!box) return;
    if (!matches) { box.innerHTML = ''; return; }
    if (!matches.length) { box.innerHTML = '<span class="text-muted">No suggestions</span>'; return; }
    const start = Math.max(0, (chosen ?? 0) - 13);
    const shown = matches.slice(start, start + 14);
    box.innerHTML = shown.map((m, i) => `<span class="${start + i === chosen ? 'on' : ''}">${esc(m)}</span>`).join('') + (matches.length > shown.length ? `<span class="text-muted">+${matches.length - shown.length} more</span>` : '');
  }
  // Copilot-style guess drawn in grey after the cursor.
  // Sent commands are remembered in this browser only, newest last, so they are guessed first.
  const HISTORY = 'panel:console-history';
  const history = () => { try { const h = JSON.parse(localStorage.getItem(HISTORY) || '[]'); return Array.isArray(h) ? h.filter(x => typeof x === 'string' && x.length <= 256).slice(-40) : []; } catch { return []; } };
  function remember(text) { if (!text) return; try { localStorage.setItem(HISTORY, JSON.stringify([...history().filter(h => h !== text), text].slice(-40))); } catch {} }
  let guess = null, rulesAsked = false;
  function updateGhost(input) {
    const box = el?.querySelector('#console-ghost'); if (!box || !input) return;
    const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
    guess = atEnd && !cycle && input.scrollLeft === 0 ? suggest(input.value, { catalog, players: completionPlayers(), online: online() || [], rules: S.rules.data?.rules, history: history() }) : null;
    if (!S.rules.data && !rulesAsked && /^\/?gamerule\s/i.test(input.value)) { rulesAsked = true; loadRules(false).then(() => updateGhost(input)); }
    if (atEnd && !cycle && /^\/?(give|clear) +\S+ +\S+$/i.test(input.value)) {
      const {matches} = complete(input.value, {catalog});
      showHint(matches.length ? matches : null);
    }
    box.innerHTML = guess ? `<span class="typed">${esc(input.value)}</span><span class="fill">${esc(guess.fill)}</span><span class="next">${esc(guess.hint)}</span>` : '';
  }
  function takeGuess(input) {
    if (!guess?.accept || guess.accept === input.value || input.selectionStart !== input.value.length) return false;
    input.value = guess.accept; input.setSelectionRange(input.value.length, input.value.length);
    cycle = null; showHint(null); updateGhost(input); return true;
  }
  async function tabComplete(input, back) {
    if (cycle && input.value === cycle.shown) {
      cycle.i = (cycle.i + (back ? cycle.matches.length - 1 : 1)) % cycle.matches.length;
      input.value = cycle.shown = cycle.before + cycle.matches[cycle.i];
      return showHint(cycle.matches, cycle.i);
    }
    let found = complete(input.value, { catalog, players: completionPlayers(), rules: S.rules.data?.rules });
    if (found.needsRules && !S.rules.data) {
      const typed = input.value;
      await loadRules(false);
      if (input.value !== typed) return;
      found = complete(input.value, { catalog, players: completionPlayers(), rules: S.rules.data?.rules });
    }
    const { before, current, matches } = found;
    cycle = null;
    if (matches.length === 1) { input.value = before + matches[0] + ' '; return showHint(null); }
    const start = commonStart(matches);
    if (start.toLowerCase().startsWith(current.toLowerCase()) && start.length > current.length) { input.value = before + start; return showHint(matches); }
    if (matches.length > 1) { cycle = { before, matches, i: back ? matches.length - 1 : 0 }; input.value = cycle.shown = before + matches[cycle.i]; }
    showHint(matches, cycle?.i);
  }

  // Players ------------------------------------------------------------------
  const TABS = [['online', 'Online'], ['allowlist', 'Allowlist'], ['banned', 'Banned'], ['ops', 'Operators'], ['everyone', 'Everyone']];
  const ACTION_LABEL = { allow: 'Add to allowlist', unallow: 'Remove from allowlist', op: 'Make operator', deop: 'Remove operator', kick: 'Kick', ban: 'Ban', pardon: 'Unban' };
  function playerFlags(name) {
    const d = S.players.data, low = name.toLowerCase(), has = list => (d?.[list] || []).some(e => String(e.name).toLowerCase() === low);
    return { online: (online() || []).some(n => String(n).toLowerCase() === low), allow: has('allowlist'), op: has('ops'), banned: has('banned') };
  }
  // usercache.json gives each player's last join.
  const lastSeen = name => { const low = name.toLowerCase(); const p = S.players.data?.people.find(x => x.name.toLowerCase() === low) || known().find(x => x.name.toLowerCase() === low); return p?.lastSeen ? shortWhen(p.lastSeen) : '?'; };
  function playersView() {
    const p = S.players, d = p.data;
    if (p.error === 'OWNER_ONLY' && !d) {
      // Visitors without owner access still see who is online from the public status reading.
      const now = online();
      return `<section class="panel">${heading('Players', tag(now == null ? 'STATUS UNKNOWN' : 'LIVE STATUS'))}
        <div class="player-list" id="player-list">${now?.length ? now.map(n => `<div class="player-row static"><span class="slot">${head(String(n))}</span><span><strong>${esc(String(n))}</strong><small>Online</small></span><span class="badge green"><span class="dot"></span>Online</span></div>`).join('') : `<p class="text-muted list-empty">${now == null ? 'Online players are unknown right now.' : 'Nobody is online.'}</p>`}</div>
        <div class="editor-bar"><button class="mc-button" disabled title="Owner panel only">Manage</button></div>
</section>`;
    }
    if (p.error && !d) return failure(p.error, 'players-retry');
    if (!d) return loading('Reading the player lists…');
    const names = { everyone: d.people.map(x => x.name), online: (online() || []).map(String), allowlist: d.allowlist.map(x => x.name), ops: d.ops.map(x => x.name), banned: d.banned.map(x => x.name) };
    const list = names[p.tab] || [];
    // Friends see who is online (with a rank) and everyone with stats; the server's lists stay private.
    const basic = plain('players.manage', d), tabs = basic ? TABS.filter(([id]) => ['online', 'everyone'].includes(id)) : TABS;
    const row = name => { const f = playerFlags(name); return `<button class="player-row ${p.selected === name ? 'selected' : ''}" data-player="${esc(name)}"><span class="slot">${head(name)}</span><span><strong>${esc(name)}</strong><small>${[f.online ? 'Online' : basic ? 'Has stats in this world' : `Last joined ${lastSeen(name)}`, f.allow && 'Allowlisted', f.op && 'Operator', f.banned && 'Banned'].filter(Boolean).join(' · ')}</small></span>${f.online ? '<span class="badge green"><span class="dot"></span>Online</span>' : f.banned ? '<span class="badge muted">Banned</span>' : ''}</button>`; };
    return `<div class="players-layout"><section class="panel">${heading('People in your world', tag(d.running ? 'LIVE · SERVER ON' : 'LIVE · SERVER OFF', d))}
      <div class="tabs" role="tablist" aria-label="Player lists">${tabs.map(([id, label]) => `<button role="tab" id="tab-${id}" aria-controls="player-list" tabindex="${p.tab === id ? 0 : -1}" aria-selected="${p.tab === id}" data-tab="${id}" class="mc-button ${p.tab === id ? 'selected' : ''}">${label}<span class="tab-count">${id === 'online' && online() == null ? '?' : names[id].length}</span></button>`).join('')}</div>
      <div class="player-list" id="player-list" role="tabpanel">${list.length ? list.map(row).join('') : `<p class="text-muted list-empty">${p.tab === 'online' ? (online() == null ? 'Online players are unknown right now.' : 'Nobody is online.') : basic ? 'Nobody has stats in this world yet.' : 'Nobody in this list.'}</p>`}</div>
      ${basic ? '' : `<form class="add-player" id="add-player" autocomplete="off"><label for="new-player">Add a player to the allowlist</label><span><input id="new-player" maxlength="16" pattern="[A-Za-z0-9_]{3,16}" placeholder="Minecraft name" spellcheck="false" ${can('players.manage') ? '' : 'disabled'}><button class="mc-button" ${can('players.manage') ? '' : 'disabled'}>Add</button></span></form>
      <div class="allowlist-switch"><span>Allowlist: ${d.allowlistOn ? 'ON' : 'OFF'}</span>${can('players.manage') ? `<button class="mc-button small" data-act="${d.allowlistOn ? 'allowlist-off' : 'allowlist-on'}">${d.allowlistOn ? 'Turn off' : 'Turn on'}</button>` : ''}</div>`}
      ${note(p.notice?.[1], p.notice?.[0])}</section>
      ${playerDetail()}</div>`;
  }
  function playerDetail() {
    const p = S.players, name = p.selected;
    if (!name) return `<section class="panel player-detail empty-state"><p class="text-muted">No player selected.</p></section>`;
    const person = p.data.people.find(x => x.name.toLowerCase() === name.toLowerCase()) || { name };
    const f = playerFlags(name), st = person.stats, basic = plain('players.manage', p.data);
    const actions = [f.allow ? 'unallow' : 'allow', f.op ? 'deop' : 'op', ...(f.online ? ['kick'] : []), f.banned ? 'pardon' : 'ban'];
    const stat = (label, value, unit = '') => `<div><dt>${label}</dt><dd>${value == null ? '?' : esc(value)}<small>${unit}</small></dd></div>`;
    return `<section class="panel player-detail"><div class="detail-head"><span class="slot big">${head(person.name)}</span><div><h2>${esc(person.name)}</h2><small class="text-muted">${f.online ? 'Online now' : basic ? 'Not online now' : `Last joined ${person.lastSeen ? esc(when(person.lastSeen)) : '?'}`}</small>${basic ? '' : `<small class="text-muted uuid">${person.uuid ? esc(person.uuid) : 'UUID unknown'}</small>`}</div></div>
      <div class="flag-row">${(basic ? [['Online', f.online]] : [['Online', f.online], ['Allowlisted', f.allow], ['Operator', f.op], ['Banned', f.banned]]).map(([l, on]) => `<span class="flag ${on ? 'on' : ''}">${on ? icon('check') : ''}${l}</span>`).join('')}</div>
      ${st ? `<dl class="stat-grid">${stat('Time played', st.playHours, ' h')}${stat('Deaths', st.deaths)}${stat('Mobs killed', st.mobKills)}${stat('Players killed', st.playerKills)}${stat('Distance', st.distanceKm, ' km')}${stat('Jumps', st.jumps)}</dl>` : '<p class="text-muted">No stats in this world.</p>'}
      ${!basic && can('players.manage') ? `<div class="player-actions">${actions.map(a => `<button class="mc-button ${['ban', 'kick'].includes(a) ? 'danger' : ''} ${p.arm === a ? 'armed' : ''}" data-act="${a}" data-name="${esc(person.name)}">${p.arm === a ? `Confirm: ${ACTION_LABEL[a].toLowerCase()}?` : ACTION_LABEL[a]}</button>`).join('')}</div>` : ''}</section>`;
  }
  async function loadPlayers() {
    const result = await call('/players');
    if (section !== 'players') return;
    if (result?.ok) { S.players.data = result; S.players.error = null; } else S.players.error = result?.error || 'NETWORK';
    draw();
  }
  async function playerAction(action, name) {
    const p = S.players;
    const needsConfirm = ['ban', 'kick', 'op', 'unallow', 'allowlist-off'].includes(action);
    if (needsConfirm && p.arm !== action) { p.arm = action; draw(); setTimeout(() => { if (p.arm === action) { p.arm = null; if (section === 'players') draw(); } }, 4000); return; }
    p.arm = null; p.notice = ['info', 'Working…']; draw();
    const result = await call('/players', action.startsWith('allowlist-') ? { action } : { action, name });
    p.notice = result?.ok ? ['ok', `${action.startsWith('allowlist-') ? `Allowlist turned ${action.endsWith('on') ? 'on' : 'off'}` : `${ACTION_LABEL[action]}: ${name}`}${result.via === 'file' ? ' (applies at the next start)' : ''}.`] : ['warn', message(result?.error)];
    setTimeout(loadPlayers, result?.via === 'console' ? 900 : 0);
  }

  // Files --------------------------------------------------------------------
  // Files are read/write, with upload and download, and
  // the world can be downloaded or replaced from an archive. Anything replaced or
  // deleted is kept in .panel-backups first.
  const join = (dir, name) => (dir ? dir + '/' : '') + name;
  const fileURL = path => `${API}/files/download?path=${encodeURIComponent(path)}`;
  const noDownload = path => /^(logs|crash-reports)(\/|$)/.test(path) || /^server\.properties/.test(path.split('/').pop());
  function uploadSlot(kind) {
    const u = S.files.upload;
    if (!u || u.kind !== kind) return `<div class="upload-slot" data-kind="${kind}"></div>`;
    const pct = u.total ? Math.min(100, Math.floor(u.loaded * 100 / u.total)) : 0;
    return `<div class="upload-slot" data-kind="${kind}"><label class="upload-bar"><span>${esc(u.name)} · ${u.loaded >= u.total ? (kind === 'world' ? 'unpacking on the host…' : 'saving on the host…') : `${pct}% of ${size(u.total)}`}</span><progress max="100" value="${pct}">${pct}%</progress></label></div>`;
  }
  function confirmBox(kind) {
    const c = S.files.confirm; if (!c || c.kind !== kind) return '';
    const text = kind === 'world' ? `Replace the world with ${c.file.name} (${size(c.file.size)})? Old world: .panel-backups` : `${c.file.name} already exists here. Replace it? Old file: .panel-backups`;
    return `<div class="confirm-box" role="alert"><span>${esc(text)}</span><button class="mc-button danger" data-do="confirm-go">${kind === 'world' ? 'Replace world' : 'Replace'}</button><button class="mc-button" data-do="confirm-cancel">Cancel</button></div>`;
  }
  function filesView() {
    const f = S.files;
    if (f.file) return editorView();
    if (f.error && !f.data) return failure(f.error, 'files-retry');
    if (!f.data) return loading('Reading the server folder…');
    const w = can('files.write'), read = can('files.read'), parts = f.data.path ? f.data.path.split('/') : [];
    const crumbs = [`<button class="crumb" data-dir="">minecraft</button>`, ...parts.map((part, i) => `<button class="crumb" data-dir="${esc(parts.slice(0, i + 1).join('/'))}">${esc(part)}</button>`)].join(icon('chevron'));
    const row = e => {
      const path = join(f.data.path, e.name), world = !f.data.path && e.name === f.data.level, kept = !f.data.path && e.name === '.panel-backups';
      const main = `<button class="file-main" ${e.folder ? `data-dir="${esc(path)}"` : `data-open="${esc(path)}"`}><span class="slot">${icon(e.folder ? (world ? 'grass' : 'folder') : e.editable ? 'book' : 'archive')}</span><span class="file-name">${esc(e.name)}${world ? '<small>world</small>' : ''}</span><span class="file-size">${e.folder ? '' : size(e.size)}</span><span class="file-time">${when(e.modified)}</span></button>`;
      if (f.rename === path) return `<div class="file-row entry">${main}<form class="inline-form" id="rename-form" data-path="${esc(path)}" autocomplete="off"><label class="visually-hidden" for="rename-input">New name for ${esc(e.name)}</label><input id="rename-input" maxlength="255" value="${esc(e.name)}" spellcheck="false"><button class="mc-button small primary">Save</button><button type="button" class="mc-button small" data-do="rename-cancel">Cancel</button></form></div>`;
      const tools = !(w || read) || world || kept ? '' : `<span class="file-tools">${e.folder || noDownload(path) ? '' : `<a class="mc-button small" href="${fileURL(path)}" download="${esc(e.name)}" aria-label="Download ${esc(e.name)}" title="Download">${icon('arrow', 'down')}</a>`}${!w ? '' : `<button class="mc-button small" data-rename="${esc(path)}" aria-label="Rename ${esc(e.name)}">Rename</button><button class="mc-button small danger ${f.arm === path ? 'armed' : ''}" data-delete="${esc(path)}" aria-label="Delete ${esc(e.name)}">${f.arm === path ? 'Delete?' : 'Delete'}</button>`}</span>`;
      return `<div class="file-row entry">${main}${tools}</div>`;
    };
    const toolbar = w ? `<div class="editor-bar"><label class="mc-button ${f.upload ? 'disabled' : ''}">${icon('arrow', 'up')} Upload file<input type="file" id="upload-input" class="visually-hidden" ${f.upload ? 'disabled' : ''}></label><button class="mc-button" data-do="mkdir-open">${icon('folder')} New folder</button><button class="mc-button" data-do="files-refresh">${icon('refresh')} Refresh</button></div>
      ${f.mkdir ? `<form class="inline-form" id="mkdir-form" autocomplete="off"><label class="visually-hidden" for="mkdir-input">Folder name</label><input id="mkdir-input" maxlength="255" placeholder="Folder name" spellcheck="false"><button class="mc-button small primary">Create</button><button type="button" class="mc-button small" data-do="mkdir-cancel">Cancel</button></form>` : ''}` : '';
    return `<section class="panel">${heading('Server files', tag('LIVE · HOST', f.data))}${toolbar}${confirmBox('file')}${uploadSlot('file')}${note(f.notice?.[1], f.notice?.[0])}<nav class="crumbs" aria-label="Folder">${crumbs}</nav>
      <div class="file-list">${f.data.path ? `<button class="file-row" data-dir="${esc(parts.slice(0, -1).join('/'))}"><span class="slot">${icon('arrow', 'up')}</span><span class="file-name">Up one folder</span></button>` : ''}${f.data.entries.map(row).join('') || '<p class="text-muted list-empty">Empty folder.</p>'}</div>
      ${f.data.truncated ? '<p class="text-muted">First 600 entries shown.</p>' : ''}</section>
      ${friends && !source.has('worlds.manage') ? '' : worldView()}`;
  }
  function worldView() {
    const f = S.files, w = can('worlds.manage') && !f.upload;
    return `<section class="panel">${heading('World', tag(f.data?.level ? esc(f.data.level).toUpperCase() : 'SURVIVAL'))}
      <div class="editor-bar"><a class="mc-button primary ${can('worlds.manage') ? '' : 'disabled'}" ${can('worlds.manage') ? `href="${API}/world/download" download` : 'aria-disabled="true"'}>${icon('arrow', 'down')} Download world (.tar)</a><label class="mc-button ${w ? '' : 'disabled'}">${icon('arrow', 'up')} Replace from archive<input type="file" id="world-input" class="visually-hidden" accept=".zip,.tar,.tgz,.gz,application/zip,application/x-tar,application/gzip" ${w ? '' : 'disabled'}></label></div>
      ${confirmBox('world')}${uploadSlot('world')}</section>`;
  }
  function editorView() {
    const f = S.files, file = f.file, w = can('files.write'), edit = file.editable && w;
    const body = file.tooLarge ? `<p>${size(file.size)}: too large to open here.</p>` : file.binary ? `<p>Binary file · ${size(file.size)}</p>`
      : edit ? `<label class="visually-hidden" for="file-text">Contents of ${esc(file.path)}</label><textarea id="file-text" class="file-editor" spellcheck="false">\n${esc(f.dirty ? f.text : file.content)}</textarea>`
      : `<pre class="file-view">${esc(file.content)}</pre>`;
    return `<section class="panel">${heading(esc(file.path), edit ? (f.dirty ? 'UNSAVED CHANGES' : 'EDITABLE') : 'VIEW ONLY')}
      <div class="editor-bar"><button class="mc-button" data-do="file-close">${icon('arrow', 'back')} Back</button>${edit ? `<button class="mc-button" data-do="file-reload">${icon('refresh')} Reload</button><button class="mc-button primary" data-do="file-save" ${f.dirty ? '' : 'disabled'}>Save</button>` : ''}${w && file.downloadable ? `<a class="mc-button" href="${fileURL(file.path)}" download="${esc(file.path.split('/').pop())}">${icon('arrow', 'down')} Download</a>` : ''}${w ? `<button class="mc-button danger ${f.arm === file.path ? 'armed' : ''}" data-delete="${esc(file.path)}">${f.arm === file.path ? 'Delete?' : 'Delete'}</button>` : ''}</div>
      ${note(f.notice?.[1], f.notice?.[0])}${body}
      ${/^server\.properties/.test(file.path) ? '<p class="panel-footnote">Applies at the next restart.</p>' : file.truncated ? '<p class="panel-footnote">First 512 KiB shown.</p>' : ''}</section>`;
  }
  async function loadFolder(path, keepNotice = false) {
    const f = S.files; f.path = path; if (!keepNotice) f.notice = null; f.arm = null;
    const result = await call(`/files${path ? `?path=${encodeURIComponent(path)}` : ''}`);
    if (section !== 'files') return;
    if (result?.ok) { f.data = result; f.error = null; } else { f.error = result?.error || 'NETWORK'; if (f.data) f.notice = ['warn', message(f.error)]; }
    draw();
  }
  async function openFile(path, keepNotice = false) {
    const f = S.files;
    const result = await call(`/files/content?path=${encodeURIComponent(path)}`);
    if (result?.ok) { f.file = result; f.dirty = false; f.arm = null; if (!keepNotice) f.notice = null; } else f.notice = ['warn', message(result?.error)];
    if (section === 'files') draw();
  }
  async function saveFile() {
    const f = S.files, text = el.querySelector('#file-text')?.value;
    if (text == null) return;
    f.notice = ['info', 'Saving…']; draw(); el.querySelector('#file-text').value = text;
    const result = await call('/files/content', { path: f.file.path, content: text, mtime: f.file.mtime });
    if (result?.ok) { f.notice = ['ok', `Saved. Previous version: ${result.backup}.${/^server\.properties/.test(f.file.path) ? ' Restart to apply.' : ''}`]; await openFile(f.file.path, true); }
    else { f.notice = ['warn', message(result?.error)]; draw(); el.querySelector('#file-text').value = text; f.dirty = true; }
  }
  async function fileAction(body, describe) {
    const f = S.files; f.notice = ['info', 'Working…']; f.rename = null; f.mkdir = false; draw();
    const result = await call('/files/action', body);
    f.notice = result?.ok ? ['ok', describe(result)] : ['warn', message(result?.error)];
    if (result?.ok && body.action === 'delete' && f.file?.path === body.path) { f.file = null; f.dirty = false; }
    if (f.file) draw(); else await loadFolder(f.path, true);
  }
  function deleteItem(path) {
    const f = S.files;
    if (f.arm !== path) { f.arm = path; draw(); setTimeout(() => { if (f.arm === path) { f.arm = null; if (section === 'files') draw(); } }, 4000); return; }
    f.arm = null;
    const name = path.split('/').pop();
    fileAction({ action: 'delete', path }, r => r.kept ? `Deleted ${name}. A copy is in ${r.kept}.` : `Deleted ${name} for good.`);
  }
  async function sendUpload(kind, url, file, done, again = false) {
    const f = S.files;
    if (friends && file.size > site.uploadLimit) { f.confirm = null; return done({ ok: false, error: 'UPLOAD_LIMIT' }); }
    if (friends && !await source.fresh()) { f.confirm = null; return done({ ok: false, error: 'CONFIRM_REQUIRED' }); }
    f.upload = { kind, name: file.name, loaded: 0, total: file.size }; f.confirm = null; f.notice = null; draw();
    const xhr = new XMLHttpRequest();
    xhr.open('POST', API + url);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader(CSRF, token());
    xhr.upload.onprogress = event => { if (!f.upload) return; f.upload.loaded = event.loaded; const slot = el?.querySelector(`.upload-slot[data-kind=${kind}]`); if (slot) slot.outerHTML = uploadSlot(kind); };
    const finish = async result => {
      f.upload = null;
      // The site's clock decides. If it says the last check is too old after all, ask and send once more.
      if (friends && !again && result?.error === 'CONFIRM_REQUIRED') { draw(); if (await source.confirm()) return sendUpload(kind, url, file, done, true); }
      done(result);
    };
    xhr.onload = () => { let result; try { result = JSON.parse(xhr.responseText); } catch { result = { ok: false, error: xhr.status === 413 ? 'UPLOAD_TOO_LARGE' : 'NETWORK' }; } finish(result); };
    xhr.onerror = () => finish({ ok: false, error: 'NETWORK' });
    xhr.send(file);
  }
  function uploadFile(file) {
    if (!can('files.write')) return;
    const dir = S.files.path;
    sendUpload('file', `/files/upload?path=${encodeURIComponent(dir)}&name=${encodeURIComponent(file.name)}`, file, result => {
      S.files.notice = result?.ok ? ['ok', `Uploaded ${file.name}${result.kept ? `. The old one is in ${result.kept}` : ''}.`] : ['warn', message(result?.error)];
      if (section === 'files' && !S.files.file) loadFolder(S.files.path, true); else draw();
    });
  }
  async function uploadWorld(file) {
    if (!can('worlds.manage')) return;
    // Ask first: a refusal after gigabytes have started sending looks like a network error.
    const now = await call('/settings');
    if (now?.ok && now.running) { S.files.confirm = null; S.files.notice = ['warn', message('SERVER_RUNNING')]; return draw(); }
    onTask(true);
    sendUpload('world', `/world/upload?name=${encodeURIComponent(file.name)}`, file, result => {
      onTask(false);
      S.files.notice = result?.ok ? ['ok', `World replaced from ${file.name}.${result.kept ? ` Previous world: ${result.kept}.` : ''}`] : ['warn', message(result?.error)];
      if (section === 'files' && !S.files.file) loadFolder(S.files.path, true); else draw();
    });
  }
  function confirmUpload() {
    const c = S.files.confirm; if (!c) return;
    if (c.kind === 'world') uploadWorld(c.file); else uploadFile(c.file);
  }

  // Mods and backups ---------------------------------------------------------
  const jobText = j => !j ? '' : j.status === 'running' ? `${{ 'backup-now': j.target ? `Making backup "${j.target}"` : 'Making a backup', 'backup-restore': `Loading backup ${j.target}`, 'mod-toggle': `Switching ${j.target}`, 'mod-install': `Installing ${j.target}`, 'update-now': 'Updating' }[j.op]}…` : j.status === 'done' ? `${{ 'backup-now': 'Backup finished', 'backup-restore': `Loaded backup ${j.target}`, 'mod-toggle': `Switched ${j.target}`, 'mod-install': `Installed ${j.target}`, 'update-now': 'Update installed' }[j.op]}.` : message(j.error);
  function jobNote() { return job && Date.now() - Date.parse(job.finishedAt || job.startedAt) < 600000 ? note(jobText(job), job.status === 'failed' ? 'warn' : job.status === 'done' ? 'ok' : 'info') : ''; }
  const busy = () => job?.status === 'running';
  function modsView() {
    const m = S.mods, d = m.data;
    if (m.error && !d) return failure(m.error, 'mods-retry');
    if (!d) return loading('Reading the mods folder…');
    const basic = plain('mods.edit', d), locked = !can('mods.edit') || d.running || busy();
    const card = x => `<article class="mod-card ${x.enabled ? '' : 'off'}"><span class="slot">${icon('cube')}</span><div><strong>${esc(x.name || x.file)}</strong><small>${basic ? `Version ${esc(x.version || '?')}` : `${esc(x.version || '?')} · ${esc(x.file)} · ${size(x.size)}`}</small>${x.description ? `<p>${esc(x.description)}</p>` : ''}</div>${basic ? '' : `<button class="mc-button small ${x.enabled ? '' : 'primary'}" data-mod="${esc(x.file)}" data-enable="${!x.enabled}" ${locked ? 'disabled' : ''}>${x.enabled ? 'Disable' : 'Enable'}</button>`}</article>`;
    const on = d.mods.filter(x => x.enabled), off = d.mods.filter(x => !x.enabled);
    return `<section class="panel">${heading('Mods', tag(`${d.loader.toUpperCase()} ${esc(d.version ?? '?')} · ${on.length} ON`, d))}
      ${d.running && !basic ? note('Locked: server on', 'warn') : ''}${jobNote()}${note(m.notice?.[1], m.notice?.[0])}
      <div class="mod-list">${on.map(card).join('')}</div>${off.length ? `<h3 class="sub-heading">Disabled</h3><div class="mod-list">${off.map(card).join('')}</div>` : ''}
      ${basic ? (on.length ? '' : '<p class="text-muted">No mods reported.</p>') : `<form class="add-player" id="install-mod" autocomplete="off"><label for="mod-slug">Install from Modrinth (project slug, for ${esc(d.version ?? '?')})</label><span><input id="mod-slug" maxlength="64" pattern="[a-z0-9][a-z0-9_\\-]{1,63}" placeholder="e.g. lithium" spellcheck="false" ${locked ? 'disabled' : ''}><button class="mc-button" ${locked ? 'disabled' : ''}>Install</button></span></form>`}
</section>`;
  }
  // Updates: automatic when the server stops, or "Update now" after seeing what changes.
  const WHY = { mods: w => `waits for ${w.missing.map(esc).join(', ') || '?'}`,
    age: w => S.updates.data?.auto === true && w.released ? `automatic from ${when((w.released + 7 * 86400) * 1000)}` : 'under 7 days old',
    failed: () => 'failed its test' };
  const arrow = x => `${esc(x.from ?? '?')} → ${esc(x.to ?? '?')}`;
  const changeList = p => [p.game.from !== p.game.to && `<li><strong>Minecraft</strong> ${arrow(p.game)}</li>`, p.loader.from !== p.loader.to && `<li><strong>Loader</strong> ${arrow(p.loader)}</li>`,
    ...p.mods.map(m => `<li><strong>${esc(m.name)}</strong> ${arrow(m)}</li>`)].filter(Boolean).join('');
  const waitingText = list => (list || []).map(w => `<p class="manage-note">${icon('info')}<span>Minecraft ${esc(w.game)}: ${(WHY[w.reason] || (() => 'waits'))(w)}</span></p>`).join('');
  const EVENT = { installed: 'Installed', undone: 'Undone: server did not start', 'undo-failed': 'Server did not start, backup not restored', 'test-failed': 'Not installed: test failed', interrupted: 'Interrupted, nothing changed' };
  function updatesView() {
    const u = S.updates, d = u.data;
    if (u.error && !d) return `<section class="panel updates-panel">${heading('Updates', tag('NO READING'))}${note(message(u.error), 'warn')}<button class="mc-button" data-do="updates-retry">${icon('refresh')} Try again</button></section>`;
    if (!d) return `<section class="panel updates-panel">${heading('Updates', tag('READING'))}<p class="text-muted">Reading the updates…</p></section>`;
    const w = can('mods.edit') && !busy() && !u.saving, p = u.plan;
    const plan = u.checking ? note('Checking…') : u.planError ? note(message(u.planError), 'warn') : !p ? '' : `<div class="update-plan" role="region" aria-label="What would change">${p.set ? `<h3 class="sub-heading">Changes</h3><ul>${changeList(p)}</ul>` : note('Nothing to install.', 'ok')}
      ${waitingText(p.waiting)}${p.unknown.length ? note(`Not on Modrinth: ${p.unknown.join(', ')}`) : ''}
      ${p.set ? `${d.running ? note('Locked: server on', 'warn') : ''}<div class="confirm-buttons"><button class="mc-button" data-do="plan-close">Not now</button><button class="mc-button primary" data-do="update-go" ${w && !d.running ? '' : 'disabled'}>Install now</button></div>` : ''}</div>`;
    const past = d.history.slice(0, 5).map(h => { const list = changeList(h); return `<li><strong>${shortWhen(h.time)}</strong> ${EVENT[h.event] || '?'}${h.by === 'now' ? ' (Update now)' : ''}${list ? `<details><summary>Changes</summary><ul>${list}</ul></details>` : ''}</li>`; }).join('');
    return `<section class="panel updates-panel">${heading('Updates', tag(`MINECRAFT ${esc(d.version ?? '?')}`, d))}
      <div class="allowlist-switch"><span>Automatic updates</span><button type="button" id="update-auto" class="mc-button small toggle ${d.auto ? 'on' : ''}" data-do="update-auto" aria-pressed="${d.auto === true}" aria-label="Automatic updates" ${w ? '' : 'disabled'}>${d.auto === null ? '?' : d.auto ? 'ON' : 'OFF'}</button></div>
      ${d.busy && !busy() ? note('Update running') : ''}${d.untested ? note('Last update: not started yet') : ''}
      ${p || u.checking ? '' : d.state?.ok ? waitingText(d.state.waiting) : note('Last check failed', 'warn')}
      ${note(u.notice?.[1], u.notice?.[0])}${plan}
      ${p?.set || u.checking ? '' : `<button class="mc-button" data-do="plan-open" ${(w || example) ? '' : 'disabled'}>${icon('refresh')} ${p ? 'Check again' : 'Update now…'}</button>`}
      ${past ? `<h3 class="sub-heading">Last updates</h3><ul class="update-history">${past}</ul>` : ''}</section>`;
  }
  const modsPage = () => modsView() + (S.mods.data && !plain('mods.edit', S.mods.data) ? updatesView() : '');
  async function loadUpdates() {
    if (friends && !example && !source.has('mods.edit')) return;
    const result = await call('/updates');
    if (result?.ok) { S.updates.data = result; S.updates.error = null; } else S.updates.error = result?.error || 'NETWORK';
    if (section === 'mods') draw();
  }
  async function openPlan() {
    const u = S.updates; if (u.checking) return;
    Object.assign(u, { plan: null, planError: null, notice: null, checking: true }); draw();
    const result = await call('/updates/plan');
    u.checking = false;
    if (result?.ok) { u.plan = result; if (u.data) u.data.running = result.running; } else u.planError = result?.error || 'NETWORK';
    if (section === 'mods') draw();
  }
  async function switchUpdates() {
    const u = S.updates, auto = !u.data.auto; u.saving = true; u.notice = null; draw();
    const result = await call('/updates', { auto });
    u.saving = false;
    u.notice = result?.ok ? null : ['warn', message(result?.error)];
    await loadUpdates();
  }
  async function installUpdate() {
    const set = S.updates.plan?.set; if (!set) return;
    S.updates.plan = null;
    await startJob({ set }, '/updates', 'mods');
  }
  const KIND = { 'before-update': 'BEFORE UPDATE', 'before-restore': 'BEFORE RESTORE', 'broken-world': 'DAMAGED WORLD' };
  function backupRow(x) {
    const b = S.backups, locked = !can('backups.restore') || b.data.running || busy(), armed = b.arm === x.id;
    const badge = x.label ? `<span class="badge keep">${esc(x.label)}</span>` : x.kind ? `<span class="badge">${KIND[x.kind] || esc(x.kind)}</span>` : '';
    const tools = armed ? `<span class="file-tools"><span>Restore</span><button class="mc-button small danger" data-do="restore-go">World only</button>${can('mods.edit') ? '<button class="mc-button small danger" data-do="restore-full">World, mods and version</button>' : ''}<button class="mc-button small" data-do="restore-cancel">Cancel</button></span>`
      : `<span class="file-tools"><button class="mc-button small" data-restore="${esc(x.id)}" ${locked ? 'disabled' : ''}>Restore</button></span>`;
    const open = b.glance?.id === x.id;
    return `<div class="file-row entry backup-row ${armed ? 'armed' : ''} ${open ? 'open' : ''}"><span class="slot">${icon('archive')}</span><button type="button" class="file-name backup-open" data-glance="${esc(x.id)}" aria-expanded="${open}" title="Compare with what runs now">${when(x.time)} ${badge}<small>${esc(x.id)} · ${size(x.bytes)} · ${x.files ?? '?'} files · +${size(x.added) || '?'}</small></button>${tools}</div>${open ? glanceView() : ''}`;
  }
  // What differs between a backup and the server running now.
  function glanceView() {
    const g = S.backups.glance, d = g.data;
    if (g.error) return `<div class="backup-glance">${note(message(g.error), 'warn')}</div>`;
    if (!d) return `<div class="backup-glance"><p class="text-muted">Comparing…</p></div>`;
    const v = x => x == null ? '?' : esc(String(x));
    const pair = (label, x) => x.then === x.now ? `<li><span>${label}</span><strong>${v(x.now)}</strong><small>same</small></li>` : `<li class="diff"><span>${label}</span><strong>${v(x.then)} → ${v(x.now)}</strong><small>backup → now</small></li>`;
    const list = (label, items, fmt = esc) => items?.length ? `<li class="diff wide"><span>${label}</span><strong>${items.map(fmt).join(', ')}</strong></li>` : '';
    const change = c => `${esc(c.key ?? ruleLabel(c.name))}: ${v(c.then)} → ${v(c.now)}`;
    const quiet = !d.modsAdded.length && !d.modsRemoved.length && !d.modsDisabled.length && !d.settings.length && !d.rules?.length && d.version.then === d.version.now && d.loader.then === d.loader.now;
    return `<div class="backup-glance" role="region" aria-label="Backup compared with now"><ul>
      ${pair('Minecraft', d.version)}${pair('Loader', d.loader)}${pair('World', d.world)}${pair('In-game days', d.days)}
      ${list('Mods added since', d.modsAdded)}${list('Mods removed since', d.modsRemoved)}${list('Mods turned off since', d.modsDisabled)}
      ${list('Settings changed', d.settings, change)}${d.rules === null ? '<li class="wide"><span>Game rules</span><strong>?</strong><small>not readable in one of the two</small></li>' : list('Game rules changed', d.rules, change)}
      ${list('New players since', d.newPlayers)}</ul>
      ${quiet ? '<p class="text-muted">Same versions, mods, settings and rules.</p>' : ''}</div>`;
  }
  async function openGlance(id) {
    const b = S.backups;
    if (b.glance?.id === id) { b.glance = null; return draw(); }
    b.glance = { id, data: null, error: null }; draw();
    const result = await call('/backups/diff?id=' + encodeURIComponent(id));
    if (b.glance?.id !== id) return;
    if (result?.ok) b.glance.data = result; else b.glance.error = result?.error || 'NETWORK';
    if (section === 'backups') draw();
  }
  function updateNote(u) {
    if (!u?.ok) return '';
    const checked = u.checked ? ` · checked ${when(u.checked)}` : '';
    if (!u.update) return `<p class="panel-footnote">Up to date${checked}</p>`;
    const parts = [u.game && u.game.latest && u.game.latest !== u.game.now && `Minecraft ${u.game.now} → ${u.game.latest}`, u.loader && u.loader.latest && u.loader.latest !== u.loader.now && `Loader ${u.loader.now} → ${u.loader.latest}`, u.mods?.length && `${u.mods.length} mod update${u.mods.length > 1 ? 's' : ''}`].filter(Boolean);
    return note(`Update available: ${parts.join(' · ') || 'new versions'}${checked}`, 'info');
  }
  function backupsView() {
    const b = S.backups, d = b.data;
    if (b.error && !d) return failure(b.error, 'backups-retry');
    if (!d) return loading('Reading the backup repository…');
    const w = can('backups.create') && !busy(), last = d.history?.[0];
    const recent = last && Date.now() - Date.parse(last.time) < 7 * 86400000 ? note(`${last.mode === 'auto' ? 'Automatic restore' : 'Restore'} ${when(last.time)}: ${last.result}${last.snapshot && last.snapshot !== '-' ? ` (${last.snapshot})` : ''}.`, last.mode === 'auto' ? 'warn' : 'info') : '';
    const damage = d.damage?.length ? note(`Damaged chunks in the log: ${d.damage[d.damage.length - 1]}.`, 'warn') : '';
    return `<section class="panel">${heading('Backups', tag(`${d.snapshots.length} RESTORE POINTS`, d))}
      <form class="editor-bar backup-form" id="backup-form" autocomplete="off"><input id="backup-label" maxlength="40" placeholder="Name (optional)" aria-label="Backup name (optional)" spellcheck="false" ${w ? '' : 'disabled'}><button class="mc-button primary" ${w ? '' : 'disabled'}>${icon('archive')} Back up now</button></form>
      ${jobNote()}${note(b.notice?.[1], b.notice?.[0])}${updateNote(d.update)}${recent}${damage}${d.running ? note('Locked: server on', 'warn') : ''}
      <div class="file-list">${d.snapshots.map(backupRow).join('')}</div>
      <p class="panel-footnote">Auto-restore: ${d.auto ? 'on' : 'off'}</p>
</section>`;
  }
  async function loadSimple(name) {
    const result = await call('/' + name);
    if (section !== name) return;
    if (result?.ok) { S[name].data = result; S[name].error = null; } else S[name].error = result?.error || 'NETWORK';
    draw();
  }
  async function startJob(body, path, owner) {
    const result = await call(path, body);
    if (!result?.ok) { S[owner].notice = ['warn', message(result?.error)]; draw(); return; }
    S[owner].notice = null; job = result.job; draw(); watchJob(owner);
  }
  async function watchJob(owner) {
    onTask(true);
    while (job?.status === 'running') {
      await new Promise(resolve => setTimeout(resolve, 3000));
      const result = await call('/jobs'); if (result?.job) job = result.job;
      // The website restarted and forgot the job: say so instead of waiting for ever.
      else if (result?.job === null) job = { ...job, status: 'failed', error: 'JOB_LOST', finishedAt: new Date().toISOString() };
      if (section === owner) draw();
    }
    onTask(false);
    if (section === owner) loadSimple(owner);
    if (owner === 'mods') loadUpdates();
  }

  // Settings -----------------------------------------------------------------
  // An editable form over a whitelist of server.properties keys (the helper checks
  // every value again). Everything else stays in the full file editor.
  // pvp, spawn-monsters and allow-nether left server.properties in 26.x: they are
  // the game rules pvp, spawn_monsters and allow_entering_nether_using_portals now.
  const FIELDS = [
    ['Gameplay', [['difficulty', 'Difficulty', ['peaceful', 'easy', 'normal', 'hard']], ['gamemode', 'Game mode', ['survival', 'creative', 'adventure', 'spectator']], ['hardcore', 'Hardcore'], ['allow-flight', 'Allow flight'], ['force-gamemode', 'Force game mode on join']]],
    ['World', [['view-distance', 'View distance', [3, 32], 'chunks'], ['simulation-distance', 'Simulation distance', [3, 32], 'chunks'], ['spawn-protection', 'Spawn protection', [0, 64], 'blocks'], ['max-world-size', 'World border radius', [1, 29999984], 'blocks'], ['generate-structures', 'Generate structures']]],
    ['Players', [['max-players', 'Player slots', [1, 200]], ['player-idle-timeout', 'Kick idle players after', [0, 1440], 'minutes · 0 = never'], ['white-list', 'Allowlist'], ['enforce-whitelist', 'Kick players not on the allowlist'], ['online-mode', 'Verify Minecraft accounts']]],
    ['Server list', [['motd', 'Server description (MOTD)', 'text']]],
  ];
  const FIELD = Object.fromEntries(FIELDS.flatMap(([, list]) => list.map(x => [x[0], x])));
  const changes = () => { const d = S.settings.data; return d ? Object.entries(S.settings.draft).filter(([k, v]) => v !== (d.properties[k] ?? '')) : []; };
  function fieldError(key, value) {
    const rule = FIELD[key][2];
    if (Array.isArray(rule) && typeof rule[0] === 'number') return /^\d{1,8}$/.test(value) && +value >= rule[0] && +value <= rule[1] ? '' : `${FIELD[key][1]}: ${rule[0]} to ${rule[1]}.`;
    if (rule === 'text') return value.length <= 150 && !/[\x00-\x1f\x7f]/.test(value) ? '' : `${FIELD[key][1]}: up to 150 characters.`;
    return '';
  }
  // Friends read values as text: nothing on their page looks pressable unless it is.
  const shown = (v, rule) => !rule ? (v === 'true' ? 'ON' : v === 'false' ? 'OFF' : v || '?') : v || '?';
  function control([key, label, rule, unit]) {
    const s = S.settings, p = s.data.properties, v = s.draft[key] ?? p[key] ?? '', id = 'set-' + key, off = can('settings.edit') && !(key === 'motd' && decoding) ? '' : 'disabled';
    if (plain('settings.edit', s.data)) return `<div class="set-row ${rule === 'text' ? 'wide' : ''}"><span class="set-label">${label}${unit ? `<small>${unit}</small>` : ''}</span><span class="set-value ${!rule && v === 'true' ? 'on' : ''}">${esc(shown(v, rule))}</span></div>`;
    const changed = s.draft[key] !== undefined && s.draft[key] !== (p[key] ?? '');
    const input = !rule ? `<button type="button" id="${id}" class="mc-button small toggle ${v === 'true' ? 'on' : ''}" data-toggle="${key}" aria-pressed="${v === 'true'}" ${off}>${v === 'true' ? 'ON' : 'OFF'}</button>`
      : rule === 'text' ? `<input id="${id}" class="set-text" data-set="${key}" maxlength="150" value="${esc(v)}" spellcheck="false" ${off}>`
      : typeof rule[0] === 'string' ? `<select id="${id}" data-set="${key}" ${off}>${(rule.includes(v) ? rule : [v, ...rule]).map(o => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input id="${id}" class="set-number" data-set="${key}" type="number" inputmode="numeric" min="${rule[0]}" max="${rule[1]}" step="1" value="${esc(v)}" ${off}>`;
    return `<div class="set-row ${changed ? 'changed' : ''} ${rule === 'text' ? 'wide' : ''}" data-row="${key}"><label for="${id}">${label}${unit ? `<small>${unit}</small>` : ''}</label>${input}</div>`;
  }
  function saveBar() {
    const n = changes().length, w = can('settings.edit');
    return `<span>${n ? `${n} unsaved change${n > 1 ? 's' : ''}` : 'No unsaved changes'}</span><button class="mc-button" data-do="settings-revert" ${n ? '' : 'disabled'}>Revert</button><button class="mc-button primary" data-do="settings-save" ${n && w ? '' : 'disabled'}>Save</button>`;
  }
  let savedIcon = null, serverIcon = null, iconNotice = '', decoding = false, iconRead = 0;
  const grass = '<img width="44" height="44" src="art/grass-side.png" alt="Grass block">';
  let iconKnown = false;
  const defaultMotd = 'Survival';
  function canReset() {
    const s = S.settings;
    return can('files.write') && !decoding && !S.files.upload && (serverIcon?.file ||
      (can('settings.edit') && (savedIcon || iconKnown) &&
       (savedIcon || s.data?.properties.motd !== defaultMotd || (s.draft.motd ?? defaultMotd) !== defaultMotd)));
  }
  function iconPreview() {
    return serverIcon ? `<img width="64" height="64" src="${serverIcon.url}" alt="${serverIcon.file ? 'Selected' : 'Saved'} server icon">` : grass;
  }
  async function readIcon() {
    if (example || !can('files.read') || decoding || S.files.upload || serverIcon?.file) return;
    iconKnown = false;
    const read = ++iconRead;
    let url, status;
    try {
      // Asking for a file that is not there shows as an error in the browser, so look first.
      const root = await call('/files?path=');
      const r = root?.ok && !root.entries.some(f => f.name === 'server-icon.png') ? Response.json({error:'NOT_FOUND'}, {status:404})
        : await fetch(fileURL('server-icon.png'), {cache:'no-store', signal:AbortSignal.timeout(10000)});
      if (!r.ok || r.headers.get('content-type')?.split(';')[0] !== 'application/octet-stream') {
        const error = (await r.json()).error;
        if (!['NOT_A_FILE','NOT_FOUND','FILE_NOT_FOUND'].includes(error)) throw Error();
        status = 'No custom icon'; if (read === iconRead) iconKnown = true;
      } else {
        if (Number(r.headers.get('content-length')) > 1048576) throw Error();
        const bytes = new Uint8Array(await r.arrayBuffer());
        if (bytes.length > 1048576 || bytes.length < 24 ||
            ![137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)) throw Error();
        const header = new DataView(bytes.buffer);
        if (header.getUint32(16) !== 64 || header.getUint32(20) !== 64) throw Error();
        const bitmap = await createImageBitmap(new Blob([bytes], {type:'image/png'}));
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
        canvas.getContext('2d').drawImage(bitmap,0,0); bitmap.close();
        url = canvas.toDataURL(); status = 'Saved icon';
      }
    } catch { status = 'Saved icon unavailable'; }
    if (read !== iconRead) return;
    savedIcon = serverIcon = url ? {url} : null; iconNotice = status;
    if (section !== 'settings') return;
    const reset = el.querySelector('[data-do=reset-icon]');
    if (reset) reset.disabled = !canReset();
    const preview = el.querySelector('.listing-icon');
    if (preview) { preview.innerHTML = iconPreview(); el.querySelector('.listing-status').textContent = status; }
  }
  function serverListing(p) {
    const ready = can('files.write') && !S.files.upload && !decoding;
    return `<div class="server-preview">
      <span class="listing-icon">${iconPreview()}</span>
      <div>Survival<br><span id="motd-preview">${esc(S.settings.draft.motd ?? p.motd ?? '')}</span></div></div>
      <small class="listing-status">${esc(iconNotice || 'Preview')}</small>
      ${can('files.write') ? `<div class="editor-bar"><button class="mc-button small" data-do="choose-icon" ${ready ? '' : 'disabled'}>Choose image</button>
      <input hidden id="server-icon-input" type="file" accept="image/png,image/jpeg,image/webp">
      <button class="mc-button small primary" data-do="save-icon" ${ready && serverIcon?.file ? '' : 'disabled'}>Replace icon</button>
      <button class="mc-button small" data-do="reset-icon" ${canReset() ? '' : 'disabled'}>${serverIcon?.file ? 'Cancel preview' : 'Reset'}</button></div>
      <small>Center crop · 64×64 PNG · Restart to apply</small>${uploadSlot('icon')}` : ''}`;
  }
  async function chooseIcon(file) {
    if (!can('files.write') || S.files.upload || decoding) return;
    ++iconRead; decoding = true;
    let bitmap;
    try {
      if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 8388608) throw Error();
      bitmap = await createImageBitmap(file);
      const size = Math.min(bitmap.width, bitmap.height);
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = size > 64;
      ctx.drawImage(bitmap, (bitmap.width-size)/2, (bitmap.height-size)/2, size, size, 0, 0, 64, 64);
      const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
      if (!blob || blob.type !== 'image/png') throw Error();
      serverIcon = { url: canvas.toDataURL(), file: new File([blob], 'server-icon.png', {type:'image/png'}) };
      iconNotice = 'Preview only. Replace icon to save.';
    } catch { iconNotice = 'Choose a PNG, JPEG or WebP under 8 MB.'; }
    finally { bitmap?.close(); decoding = false; if (section === 'settings') draw(); }
  }
  async function resetIcon() {
    if (!can('files.write') || decoding || S.files.upload) return;
    if (serverIcon?.file) {
      serverIcon = savedIcon; iconNotice = savedIcon ? 'Saved icon' : 'Preview';
      draw(); return readIcon();
    }
    if (!canReset() || !window.confirm('Reset to “Survival” and the default icon? PNG backup in Files.')) return;
    ++iconRead; decoding = true;
    const s = S.settings;
    iconNotice = 'Resetting…'; draw();
    try {
      if (s.data.properties.motd !== defaultMotd) {
        const saved = await call('/settings', {values:{motd:defaultMotd}, mtime:s.data.mtime});
        if (!saved?.ok) { iconNotice = message(saved?.error); return; }
        delete s.draft.motd;
        await loadSimple('settings');
      }
      delete s.draft.motd;
      if (savedIcon) {
        const name = 'previous-icon-' + crypto.randomUUID() + '.png';
        const result = await call('/files/action', {action:'rename', path:'server-icon.png', name});
        if (!result?.ok) { iconNotice = 'Description reset. Icon: ' + message(result?.error); return; }
        savedIcon = serverIcon = null; iconKnown = true;
        S.files.data = null;
      }
      iconNotice = 'Listing reset. Restart to apply.';
    } finally {
      decoding = false;
      if (section === 'settings') draw();
    }
  }
  async function saveIcon() {
    if (!serverIcon?.file || !can('files.write') || S.files.upload || decoding) return;
    decoding = true;
    try {
      await sendUpload('icon', '/files/upload?path=&name=server-icon.png', serverIcon.file, result => {
        if (result?.ok) savedIcon = serverIcon = { url: serverIcon.url };
        iconNotice = result?.ok ? 'Icon saved. Restart to apply.' : message(result?.error);
        if (section === 'settings') draw();
      });
    } finally { decoding = false; if (section === 'settings') draw(); }
  }
  function settingsView() {
    const s = S.settings, d = s.data;
    if (s.error && !d) return failure(s.error, 'settings-retry');
    if (!d) return loading('Reading server.properties…');
    const p = d.properties, basic = plain('settings.edit', d), fact = (label, value) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
    return `<section class="panel settings-panel">${heading('Server settings', tag(d.running ? 'LIVE · SERVER ON' : 'LIVE · SERVER OFF', d))}
      ${note(s.notice?.[1], s.notice?.[0])}
      <div class="set-grid">${FIELDS.map(([title, list]) => [title, basic ? list.filter(x => p[x[0]] != null) : list]).filter(([, list]) => list.length).map(([title, list]) => `<fieldset class="set-group"><legend>${title}</legend>${list.map(control).join('')}${title === 'Server list' && !basic ? serverListing(p) : ''}</fieldset>`).join('')}
      ${basic ? '</div>' : `<fieldset class="set-group facts"><legend>${esc(site.host)}</legend><dl>${fact('World folder', p['level-name'] ?? '?')}${fact('Port', p['server-port'] ?? '?')}</dl>${can('settings.edit') && (!friends || source.can('files.write')) ? `<button class="mc-button small" data-do="edit-properties">${icon('book')} Edit full server.properties</button>` : ''}</fieldset></div>`}
      ${basic ? '' : `<div class="save-bar" id="save-bar">${saveBar()}</div>
      <p class="panel-footnote">Applies at the next restart.</p>`}</section>
      ${rulesView()}`;
  }

  // Game rules ---------------------------------------------------------------
  // Read from the world's saved game_rules.dat; changed live with /gamerule, which
  // the helper confirms from the server log before reporting success.
  async function loadRules(redraw = true) {
    const result = await call('/gamerules');
    if (result?.ok) { S.rules.data = result; S.rules.error = null; } else S.rules.error = result?.error || 'NETWORK';
    if (redraw && section === 'settings') drawRules();
  }
  function drawRules() {
    const box = el?.querySelector('#rules-panel'); if (!box) return;
    const focus = document.activeElement?.id, value = document.activeElement?.value;
    box.outerHTML = rulesView();
    const again = focus && el.querySelector('#' + focus); if (again) { if (value != null && 'value' in again) again.value = value; again.focus({ preventScroll: true }); }
  }
  function ruleControl(rule, live) {
    if (plain('settings.edit', S.rules.data)) return `<span class="set-value ${rule.value === true ? 'on' : ''}">${rule.type === 'bool' ? (rule.value ? 'ON' : 'OFF') : esc(rule.value)}</span>`;
    const off = live && S.rules.busy !== rule.name ? '' : 'disabled', id = 'rule-' + rule.name;
    if (rule.type === 'bool') return `<button type="button" id="${id}" class="mc-button small toggle ${rule.value ? 'on' : ''}" data-rule="${esc(rule.name)}" aria-pressed="${rule.value}" ${off}>${S.rules.busy === rule.name ? '…' : rule.value ? 'ON' : 'OFF'}</button>`;
    const draft = S.rules.drafts[rule.name] ?? String(rule.value);
    return `<span class="rule-number"><input id="${id}" class="set-number" type="number" inputmode="numeric" step="1" data-rule-input="${esc(rule.name)}" value="${esc(draft)}" ${off}><button type="button" class="mc-button small" data-rule-apply="${esc(rule.name)}" ${off} ${draft === String(rule.value) ? 'hidden' : ''}>${S.rules.busy === rule.name ? '…' : 'Apply'}</button></span>`;
  }
  function rulesView() {
    const r = S.rules, d = r.data;
    const shell = (body, state = '') => `<section class="panel rules-panel" id="rules-panel">${heading('Game rules', state)}${body}</section>`;
    if (r.error && !d) return shell(`<p class="text-muted">${esc(message(r.error))}</p><button class="mc-button small" data-do="rules-retry">${icon('refresh')} Try again</button>`);
    if (!d) return shell('<p class="text-muted">Reading the game rules…</p>');
    const basic = plain('settings.edit', d), live = d.running && can('settings.edit');
    const words = r.filter.trim().toLowerCase();
    const shown = d.rules.filter(x => !words || ruleLabel(x.name).toLowerCase().includes(words) || x.name.includes(words.replaceAll(' ', '_')));
    const groups = RULE_GROUPS.map(g => [g, shown.filter(x => ruleGroup(x.name) === g)]).filter(([, list]) => list.length);
    const row = x => { const help = RULES[x.name]; return `<div class="set-row rule-row" data-rule-row="${esc(x.name)}"><${basic ? 'span class="set-label"' : `label for="rule-${esc(x.name)}"`}>${esc(ruleLabel(x.name))}<small>${help?.[2] ? esc(help[2]) + ' ' : ''}${help?.[3] ? `(${esc(help[3])}) ` : ''}<code>${esc(x.name)}</code></small></${basic ? 'span' : 'label'}>${ruleControl(x, live)}</div>`; };
    return shell(`${note(r.notice?.[1], r.notice?.[0])}
      <label class="rules-filter"><span class="visually-hidden">Filter game rules</span><input id="rules-filter" type="search" placeholder="Filter ${d.rules.length} rules" value="${esc(r.filter)}" spellcheck="false" autocomplete="off"></label>
      <div class="set-grid">${groups.length ? groups.map(([g, list]) => `<fieldset class="set-group ${g === 'Most used' ? 'wide' : ''}"><legend>${g}</legend>${list.map(row).join('')}</fieldset>`).join('') : '<p class="text-muted">No rule matches that filter.</p>'}</div>
      ${basic ? '' : !d.running ? '<p class="panel-footnote">Locked: server off</p>' : can('settings.edit') ? '' : `<p class="panel-footnote">${readOnly()}</p>`}`,
      tag(d.running ? 'LIVE · SERVER ON' : 'SAVED · SERVER OFF', d));
  }
  async function setRule(name, value) {
    const r = S.rules, rule = r.data?.rules.find(x => x.name === name);
    if (!rule || r.busy) return;
    if (rule.type === 'int' && !(Number.isInteger(value) && value >= -2147483648 && value <= 2147483647)) { r.notice = ['warn', `${ruleLabel(name)} needs a whole number.`]; return drawRules(); }
    r.busy = name; r.notice = null; drawRules();
    const result = await call('/gamerules', { name, value });
    r.busy = null;
    if (result?.ok) { rule.value = value; delete r.drafts[name]; r.notice = ['ok', `${ruleLabel(name)} is now ${rule.type === 'bool' ? (value ? 'ON' : 'OFF') : value}.`]; }
    else r.notice = ['warn', message(result?.error)];
    if (section === 'settings') drawRules();
  }
  function refreshRow(key) {
    const row = el?.querySelector(`[data-row="${key}"]`), p = S.settings.data.properties;
    row?.classList.toggle('changed', S.settings.draft[key] !== undefined && S.settings.draft[key] !== (p[key] ?? ''));
    const reset = el?.querySelector('[data-do=reset-icon]');
    if (reset) reset.disabled = !canReset();
    const bar = el?.querySelector('#save-bar'); if (bar) bar.innerHTML = saveBar();
  }
  function editSetting(key, value) { if (!FIELD[key]) return; S.settings.draft[key] = value; refreshRow(key); }
  function toggleSetting(key) {
    const s = S.settings, now = (s.draft[key] ?? s.data.properties[key] ?? 'false') === 'true';
    s.draft[key] = now ? 'false' : 'true';
    const b = el.querySelector('#set-' + key); b.classList.toggle('on', !now); b.setAttribute('aria-pressed', String(!now)); b.textContent = now ? 'OFF' : 'ON';
    refreshRow(key);
  }
  async function saveSettings() {
    const s = S.settings, values = Object.fromEntries(changes());
    const problem = Object.entries(values).map(([k, v]) => fieldError(k, v)).find(Boolean);
    if (problem) { s.notice = ['warn', problem]; return draw(); }
    s.notice = ['info', 'Saving…']; draw();
    const result = await call('/settings', { values, mtime: s.data.mtime });
    if (result?.ok) { s.draft = {}; s.notice = ['ok', `Saved. Previous copy: ${result.backup}. Restart the server to apply.`]; }
    else s.notice = ['warn', message(result?.error)];
    if (result?.ok) await loadSimple('settings'); else draw();
  }


  // Leaderboard ----------------------------------------------------------------
  // Classics, odd ones, mining and building, five extras
  // and server facts. Six boards change every day; top three on a podium.
  const BOARDS = [
    ['Classics', 'deaths', 'Most deaths', 'deaths'], ['Classics', 'playHours', 'Most time played', 'h'], ['Classics', 'mobKills', 'Most mobs killed', 'mobs'],
    ['Classics', 'travelKm', 'Farthest travelled', 'km'], ['Classics', 'jumps', 'Most jumps', 'jumps'],
    ['Odd ones', 'fallMeters', 'Fell the farthest', 'm'], ['Odd ones', 'creeperDeaths', 'Blown up by creepers', 'times'], ['Odd ones', 'cakeSlices', 'Most cake eaten', 'slices'],
    ['Odd ones', 'trades', 'Most villager trades', 'trades'], ['Odd ones', 'sleeps', 'Most nights slept', 'nights'], ['Odd ones', 'itemsDropped', 'Most items dropped', 'items'],
    ['Mining and building', 'diamonds', 'Most diamonds mined', 'diamonds'], ['Mining and building', 'blocksPlaced', 'Most blocks placed', 'blocks'],
    ['Mining and building', 'stoneDug', 'Most stone dug', 'blocks'], ['Mining and building', 'toolsBroken', 'Most tools broken', 'tools'],
    ['Extras', 'fishCaught', 'Most fish caught', 'fish'], ['Extras', 'animalsBred', 'Most animals bred', 'animals'], ['Extras', 'heartsLost', 'Most hearts lost', 'hearts'],
    ['Extras', 'raidsWon', 'Most raids won', 'raids'], ['Extras', 'debris', 'Most ancient debris found', 'debris'],
    // About 50 boards. Empty ones stay: being first is part of the fun.
    ['Odd ones', 'bellsRung', 'Most bells rung', 'rings'], ['Odd ones', 'gamesLeft', 'Most times logged off', 'times'],
    ['Odd ones', 'hoursAwake', 'Longest without sleeping', 'h'], ['Odd ones', 'hoursAlive', 'Longest alive right now', 'h'],
    ['Mining and building', 'oresMined', 'Most ores mined', 'ores'], ['Mining and building', 'ironMined', 'Most iron ore mined', 'ores'],
    ['Mining and building', 'netherrackDug', 'Most netherrack dug', 'blocks'], ['Mining and building', 'blockKinds', 'Most kinds of block mined', 'kinds'],
    ['Getting around', 'elytraKm', 'Farthest glided', 'km'], ['Getting around', 'sprintKm', 'Farthest sprinted', 'km'],
    ['Getting around', 'swimKm', 'Farthest swum', 'km'], ['Getting around', 'boatKm', 'Farthest by boat', 'km'],
    ['Getting around', 'horseKm', 'Farthest on horseback', 'km'], ['Getting around', 'pigKm', 'Farthest riding a pig', 'km'],
    ['Getting around', 'climbMeters', 'Most ladders and vines climbed', 'm'], ['Getting around', 'sneakMeters', 'Farthest sneaked', 'm'],
    ['Fighting', 'heartsDealt', 'Most damage dealt', 'hearts'], ['Fighting', 'heartsBlocked', 'Most blocked with a shield', 'hearts'],
    ['Fighting', 'playerKills', 'Most players defeated', 'players'], ['Fighting', 'undeadKills', 'Most undead slain', 'undead'],
    ['Fighting', 'spiderKills', 'Most spiders squashed', 'spiders'], ['Fighting', 'blazeKills', 'Most blazes put out', 'blazes'],
    ['Fighting', 'endermanKills', 'Most endermen killed', 'endermen'], ['Fighting', 'dragonKills', 'Dragon slayer', 'dragons'],
    ['Crafting and farming', 'itemsCrafted', 'Most items crafted', 'items'], ['Crafting and farming', 'cropsHarvested', 'Most crops harvested', 'crops'],
    ['Crafting and farming', 'logsChopped', 'Most logs chopped', 'logs'], ['Crafting and farming', 'foodEaten', 'Most food eaten', 'bites'],
    ['Crafting and farming', 'enchants', 'Most items enchanted', 'items'], ['Crafting and farming', 'chestsOpened', 'Most chests opened', 'chests'],
  ];
  const today = () => new Intl.DateTimeFormat('en-CA', { }).format(new Date());
  function dailyBoards(players) {
    // Same six for everyone all day: a seeded shuffle of the date, boards with a winner first.
    let seed = [...today()].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
    const rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const order = BOARDS.map(b => [rand(), b]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const won = b => players.some(p => Number(p[b[1]]) > 0);
    return [...order.filter(won), ...order.filter(b => !won(b))].slice(0, 6);
  }
  const number = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 1 });
  function podium([, key, title, unit], players) {
    const top = players.filter(p => Number(p[key]) > 0).sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name)).slice(0, 3);
    const step = (p, place) => `<div class="podium-step place-${place}">${p ? `<span class="slot">${head(p.name)}</span><strong>${esc(p.name)}</strong><small>${number(p[key])} ${unit}</small>` : '<span class="slot"></span><strong>-</strong><small>&nbsp;</small>'}<div class="podium-block"><b>${place}</b></div></div>`;
    const open = S.leaderboard.open.has(key), places = top.length ? `<div class="podium">${step(top[1], 2)}${step(top[0], 1)}${step(top[2], 3)}</div>` : '<p class="text-muted board-empty">Nobody yet.</p>';
    if (!players.length) return `<article class="board"><h3>${title}</h3>${places}</article>`;
    return `<article class="board ${open ? 'open' : ''}"><div class="board-top"><h3><button type="button" class="board-toggle" id="board-${key}" data-board="${key}" aria-expanded="${open}"${open ? ` aria-controls="ranking-${key}"` : ''}>${title}</button></h3>${places}</div>${open ? ranking(key, unit, players) : ''}</article>`;
  }
  // Everyone, in the podium's order. Zero has no place; a value the reader did not send is unknown (?), never 0.
  function ranking(key, unit, players) {
    const known = p => typeof p[key] === 'number', size = p => known(p) ? p[key] : -1;
    const rows = [...players].sort((a, b) => size(b) - size(a) || a.name.localeCompare(b.name));
    return `<ol class="board-ranking" id="ranking-${key}">${rows.map((p, i) => `<li${p[key] > 0 ? '' : ' class="none"'}><b>${p[key] > 0 ? i + 1 : '-'}</b><span class="slot">${head(p.name)}</span><strong>${esc(p.name)}</strong><span>${known(p) ? `${number(p[key])} ${unit}` : '?'}</span></li>`).join('')}</ol>`;
  }
  function leaderboardView() {
    const l = S.leaderboard, d = l.data;
    if (l.error && !d) return failure(l.error, 'leaderboard-retry');
    if (!d) return loading('Reading player stats…');
    const f = d.facts, fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    // A fact an older reader does not send yet stays unknown (?), never 0.
    const count = v => typeof v === 'number' ? number(v) : '?';
    const mob = m => m ? `${esc(m.mob[0].toUpperCase() + m.mob.slice(1))} (${number(m.count)})` : '-';
    const facts = `<dl class="server-facts">${fact('World age', f.worldDays == null ? '?' : `${number(f.worldDays)} in-game days`)}${fact('Players with stats', number(f.players))}${fact('Deaths, everyone', number(f.deaths))}${fact('Blocks mined', number(f.blocksMined))}${fact('Hours played, everyone', number(f.playHours))}${fact('Distance travelled', `${number(f.travelKm)} km`)}${fact('Top killer', mob(f.topKiller))}${fact('Mobs killed, everyone', count(f.mobKills))}${fact('Most hunted mob', mob(f.mostHunted))}${fact('Diamonds mined, everyone', count(f.diamonds))}${fact('Items crafted, everyone', count(f.itemsCrafted))}${fact('Hearts lost, everyone', count(f.heartsLost))}</dl>`;
    const boards = l.all ? BOARDS : dailyBoards(d.players);
    const groups = l.all ? [...new Set(BOARDS.map(b => b[0]))].map(g => `<h3 class="board-group">${g}</h3><div class="boards">${BOARDS.filter(b => b[0] === g).map(b => podium(b, d.players)).join('')}</div>`).join('') : `<div class="boards">${boards.map(b => podium(b, d.players)).join('')}</div>`;
    return `<section class="panel">${heading('Server facts', tag('LIVE · THIS WORLD', d))}${facts}</section>
      <section class="panel leaderboard-panel">${heading(l.all ? 'All leaderboards' : "Today's leaderboards", tag(l.all ? `${BOARDS.length} BOARDS` : 'CHANGES DAILY', d))}
      ${d.players.length ? '' : note('No stats in this world.', 'info')}
      ${groups}<div class="editor-bar"><button class="mc-button" data-do="leaderboard-all">${l.all ? "Show today's six" : `Show all ${BOARDS.length}`}</button></div></section>`;
  }

  // Worlds ---------------------------------------------------------------------
  // "Add server" makes another world in the same
  // container; one world runs at a time and switching needs the server off.
  const slugify = title => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
  const activeWorld = () => S.worlds.data?.worlds.find(w => w.active) || null;
  let worldsPending = null;
  async function loadWorlds(redraw = true) {
    const result = await call('/worlds');
    if (result?.ok) {
      const before = activeWorld()?.title;
      S.worlds.data = result; S.worlds.error = null;
      if (activeWorld()?.title !== before) onWorlds();
    } else S.worlds.error = result?.error || 'NETWORK';
    if (redraw && section === 'worlds') draw();
  }
  // A saved world that is not running: a dimmed row in the server list, like Minecraft's multiplayer screen.
  function worldRow(w) {
    const running = S.worlds.data.running, armed = S.worlds.arm === w.name;
    const info = [w.gamemode && `${w.gamemode} mode`, w.difficulty, w.hardcore === 'true' && 'hardcore', w['level-seed'] && `seed ${w['level-seed']}`, `folder ${w.name}`].filter(Boolean).join(' · ');
    const button = !can('worlds.manage') ? '' : armed ? `<button class="mc-button primary small armed" data-do="world-go">Switch now?</button><button class="mc-button small" data-do="world-cancel">Cancel</button>`
      : `<button class="mc-button small" data-world="${esc(w.name)}" ${running ? 'disabled title="Stop the server first"' : ''}>Switch to this world</button>`;
    return `<div class="server-row world-off"><span class="row-icon ghost"><span class="cube3d row-cube" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span></span><span class="row-main"><strong>${esc(w.title)}</strong><span class="motd off">${w.generated ? 'Saved world' : 'Not started yet'}</span><span class="row-meta">${esc(info)}</span></span><span class="row-right world-tools">${button}</span></div>`;
  }
  function worldForm() {
    const opts = (id, list, value) => `<select id="${id}">${list.map(o => `<option ${o === value ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    return `<form class="world-form" id="world-form" autocomplete="off">
      <label for="world-title">Name<input id="world-title" maxlength="32" required placeholder="Creative" spellcheck="false"></label>
      <label for="world-name">Folder<input id="world-name" maxlength="32" required pattern="[a-z0-9][a-z0-9_\\-]{1,31}" placeholder="creative" spellcheck="false"></label>
      <label for="world-seed">Seed <small>optional</small><input id="world-seed" maxlength="32" placeholder="random" spellcheck="false"></label>
      <label for="world-mode">Game mode${opts('world-mode', ['survival', 'creative', 'adventure', 'spectator'], 'survival')}</label>
      <label for="world-difficulty">Difficulty${opts('world-difficulty', ['peaceful', 'easy', 'normal', 'hard'], 'normal')}</label>
      <label class="check" for="world-hardcore"><input type="checkbox" id="world-hardcore"> Hardcore</label>
      <span class="form-buttons"><button class="mc-button" type="button" data-do="world-form-cancel">Cancel</button><button class="mc-button primary" ${S.worlds.busy ? 'disabled' : ''}>Create world</button></span></form>`;
  }
  function worldsView() {
    const w = S.worlds, d = w.data, worlds = d?.worlds || [], others = worlds.filter(x => !x.active), count = worlds.length || 1;
    const list = `<section class="server-list" aria-label="Your servers"><div class="list-head"><h2>Your servers</h2><span>${count} world${count === 1 ? '' : 's'}</span></div>${activeRow()}${others.map(worldRow).join('')}</section>`;
    const form = w.form ? `<section class="server-list world-form-box" aria-label="Add world"><div class="list-head"><h2>Add world</h2><span>Generated on its first start</span></div>${worldForm()}</section>` : '';
    const text = w.notice?.[1] || (w.error && w.error !== 'OWNER_ONLY' && !d ? message(w.error) : '');
    const notice = text ? `<p class="world-notice ${w.notice?.[0] || 'warn'}" role="status">${esc(text)}</p>` : '';
    const add = d && !plain('worlds.manage', d) && (can('worlds.manage') || example) ? `<button class="mc-button big" data-do="world-form-open" ${w.form ? 'disabled' : ''}>Add world</button>` : '';
    return `${list}${notice}${form}<div class="picker-actions"><a class="mc-button primary big" href="${openLink()}">Open server ${icon('arrow')}</a>${add}</div>`;
  }
  async function createWorld() {
    const v = id => el.querySelector('#' + id).value.trim();
    const body = { title: v('world-title'), name: v('world-name'), seed: v('world-seed'), gamemode: v('world-mode'), difficulty: v('world-difficulty'), hardcore: el.querySelector('#world-hardcore').checked ? 'true' : 'false' };
    if (!/^[A-Za-z0-9][A-Za-z0-9 _.'-]{0,31}$/.test(body.title) || !/^[a-z0-9][a-z0-9_-]{1,31}$/.test(body.name) || !/^-?[A-Za-z0-9_ ]{0,32}$/.test(body.seed)) { S.worlds.notice = ['warn', message('INVALID_WORLD')]; return draw(); }
    S.worlds.busy = true; S.worlds.notice = ['info', 'Creating…']; draw();
    const result = await call('/worlds', body);
    S.worlds.busy = false;
    if (result?.ok) { S.worlds.form = false; S.worlds.notice = ['ok', `Created ${body.title}. Stop the server, then switch to it; it is generated on its first start.`]; await loadWorlds(false); }
    else S.worlds.notice = ['warn', message(result?.error)];
    draw();
  }
  async function switchWorld(name) {
    const target = S.worlds.data.worlds.find(w => w.name === name);
    S.worlds.notice = ['info', 'Switching…']; draw();
    const result = await call('/worlds', { name });
    if (result?.ok) { S.worlds.notice = ['ok', `${target?.title || name} is now the active world.`]; await loadWorlds(false); for (const key of ['players', 'leaderboard', 'settings', 'backups', 'files']) S[key].data = null; }
    else S.worlds.notice = ['warn', message(result?.error)];
    draw();
  }

  // Shared -------------------------------------------------------------------
  const VIEWS = { worlds: worldsView, leaderboard: leaderboardView, console: consoleView, players: playersView, files: filesView, mods: modsPage, backups: backupsView, settings: settingsView };
  function draw() {
    if (!el || !el.isConnected) return;
    const active = document.activeElement, id = active?.id, value = active?.value, old = el.querySelector('#console-log');
    // Keep the reader's place only if they scrolled up; otherwise show the newest lines.
    const scroll = old && old.scrollHeight - old.scrollTop - old.clientHeight >= 40 ? old.scrollTop : null;
    el.innerHTML = VIEWS[section]();
    const log = el.querySelector('#console-log'); if (log) log.scrollTop = scroll ?? log.scrollHeight;
    if (id && el.querySelector('#' + id)) { const again = el.querySelector('#' + id); if (value != null && 'value' in again && id !== 'file-text') again.value = value; again.focus({ preventScroll: true }); }
  }
  function onClick(event) {
    const t = event.target.closest('button'); if (!t || t.disabled) return;
    const d = t.dataset;
    if (d.tab) { S.players.tab = d.tab; return draw(); }
    if (d.player) { S.players.selected = d.player; S.players.arm = null; return draw(); }
    if (d.act) return playerAction(d.act, d.name);
    if (d.dir !== undefined) { S.files.rename = null; S.files.mkdir = false; S.files.confirm = null; return loadFolder(d.dir); }
    if (d.open) return openFile(d.open);
    if (d.rename) { S.files.rename = d.rename; S.files.arm = null; draw(); return el.querySelector('#rename-input')?.select(); }
    if (d.delete !== undefined) return deleteItem(d.delete);
    if (d.toggle) return toggleSetting(d.toggle);
    if (d.rule) { const rule = S.rules.data?.rules.find(x => x.name === d.rule); return rule && setRule(rule.name, !rule.value); }
    if (d.ruleApply) return setRule(d.ruleApply, Number(S.rules.drafts[d.ruleApply] ?? NaN));
    if (d.glance) return openGlance(d.glance);
    if (d.board) { const open = S.leaderboard.open; if (!open.delete(d.board)) open.add(d.board); return draw(); }
    if (d.restore) { S.backups.arm = d.restore; S.backups.notice = null; return draw(); }
    if (d.world) { S.worlds.arm = d.world; S.worlds.notice = null; return draw(); }
    if (d.mod) return startJob({ file: d.mod, enabled: d.enable === 'true' }, '/mods', 'mods');
    const run = { 'console-retry': () => { S.console.error = null; mount(section, el); }, 'players-retry': loadPlayers, 'files-retry': () => loadFolder(S.files.path), 'mods-retry': () => { loadSimple('mods'); loadUpdates(); }, 'updates-retry': loadUpdates, 'plan-open': openPlan, 'plan-close': () => { S.updates.plan = null; draw(); }, 'update-go': installUpdate, 'update-auto': switchUpdates, 'backups-retry': () => loadSimple('backups'), 'settings-retry': () => loadSimple('settings'), 'rules-retry': () => { S.rules.error = null; drawRules(); loadRules(); },
      'file-close': () => { if (S.files.dirty && !t.classList.contains('armed')) { t.classList.add('armed'); t.textContent = 'Discard changes?'; return; } S.files.file = null; S.files.dirty = false; S.files.notice = null; loadFolder(S.files.path); },
      'file-reload': () => openFile(S.files.file.path), 'file-save': saveFile, 'restore-go': () => { const id = S.backups.arm; S.backups.arm = null; startJob({ id }, '/backups', 'backups'); }, 'restore-full': () => { const id = S.backups.arm; S.backups.arm = null; startJob({ id, full: true }, '/backups', 'backups'); }, 'restore-cancel': () => { S.backups.arm = null; draw(); },
      'leaderboard-retry': () => loadSimple('leaderboard'), 'leaderboard-all': () => { S.leaderboard.all = !S.leaderboard.all; draw(); },
      'worlds-retry': () => loadWorlds(), 'world-form-open': () => { S.worlds.form = true; S.worlds.notice = null; draw(); el.querySelector('#world-title')?.focus(); }, 'world-form-cancel': () => { S.worlds.form = false; draw(); },
      'world-go': () => { const name = S.worlds.arm; S.worlds.arm = null; switchWorld(name); }, 'world-cancel': () => { S.worlds.arm = null; draw(); },
      'files-refresh': () => loadFolder(S.files.path), 'mkdir-open': () => { S.files.mkdir = true; S.files.rename = null; draw(); el.querySelector('#mkdir-input')?.focus(); },
      'mkdir-cancel': () => { S.files.mkdir = false; draw(); }, 'rename-cancel': () => { S.files.rename = null; draw(); },
      'confirm-cancel': () => { S.files.confirm = null; draw(); }, 'confirm-go': confirmUpload,
      'choose-icon': () => el.querySelector('#server-icon-input')?.click(), 'save-icon': saveIcon, 'reset-icon': resetIcon,
      'settings-save': saveSettings, 'settings-revert': () => { S.settings.draft = {}; S.settings.notice = null; draw(); },
      'edit-properties': () => { S.files.file = null; location.hash = link('files'); openFile('server.properties'); } }[d.do];
    run?.();
  }
  function onSubmit(event) {
    event.preventDefault();
    if (event.target.id === 'console-form') sendCommand(el.querySelector('#console-command').value);
    if (event.target.id === 'world-form') createWorld();
    if (event.target.id === 'add-player') { const name = el.querySelector('#new-player').value.trim(); if (/^[A-Za-z0-9_]{3,16}$/.test(name)) { S.players.selected = name; playerAction('allow', name); } else { S.players.notice = ['warn', 'Minecraft names are 3 to 16 letters, numbers or underscores.']; draw(); } }
    if (event.target.id === 'rename-form') { const name = el.querySelector('#rename-input').value, path = event.target.dataset.path; if (name && name !== path.split('/').pop()) fileAction({ action: 'rename', path, name }, r => `Renamed to ${r.path.split('/').pop()}.`); else { S.files.rename = null; draw(); } }
    if (event.target.id === 'mkdir-form') { const name = el.querySelector('#mkdir-input').value.trim(); if (name) fileAction({ action: 'mkdir', path: S.files.path, name }, () => `Created folder ${name}.`); }
    if (event.target.id === 'backup-form') { const label = el.querySelector('#backup-label').value.trim(); if (label && !/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,39}$/.test(label)) { S.backups.notice = ['warn', message('INVALID_LABEL')]; return draw(); } startJob(label ? { label } : {}, '/backups', 'backups'); }
    if (event.target.id === 'install-mod') { const slug = el.querySelector('#mod-slug').value.trim().toLowerCase(); if (/^[a-z0-9][a-z0-9_-]{1,63}$/.test(slug)) startJob({ slug }, '/mods', 'mods'); }
  }
  function onKey(event) {
    if (event.key === 'Enter' && event.target.dataset?.ruleInput) { event.preventDefault(); return setRule(event.target.dataset.ruleInput, Number(event.target.value)); }
    // An empty console box lets Tab move focus as usual.
    if (event.target.id === 'console-command' && event.key === 'Tab' && event.target.value.trim() && !event.altKey && !event.ctrlKey) {
      // Tab takes the grey guess; with no guess (or Shift+Tab) it lists and steps through the choices.
      event.preventDefault(); if (!event.shiftKey && !cycle && takeGuess(event.target)) return;
      return tabComplete(event.target, event.shiftKey).then(() => updateGhost(event.target));
    }
    if (event.target.id === 'console-command' && event.key === 'ArrowRight' && takeGuess(event.target)) return event.preventDefault();
    if (event.target.id === 'console-command' && event.key === 'Escape') { cycle = null; guess = null; const g = el.querySelector('#console-ghost'); if (g) g.innerHTML = ''; return showHint(null); }
    const tab = event.target.closest?.('[data-tab]'); if (!tab) return;
    const ids = TABS.map(t => t[0]), at = ids.indexOf(S.players.tab);
    const next = { ArrowRight: (at + 1) % ids.length, ArrowLeft: (at + ids.length - 1) % ids.length, Home: 0, End: ids.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault(); S.players.tab = ids[next]; draw(); el.querySelector('#tab-' + ids[next])?.focus();
  }
  function onInput(event) {
    if (event.target.id === 'console-command') { if (!cycle || event.target.value !== cycle.shown) { cycle = null; showHint(null); } return updateGhost(event.target); }
    if (event.target.id === 'world-title') { const box = el.querySelector('#world-name'); if (box && !box.dataset.touched) box.value = slugify(event.target.value); return; }
    if (event.target.id === 'world-name') { event.target.dataset.touched = '1'; return; }
    if (event.target.id === 'set-motd' && el.querySelector('#motd-preview')) el.querySelector('#motd-preview').textContent = event.target.value;
    if (event.target.dataset?.set) return editSetting(event.target.dataset.set, event.target.value);
    if (event.target.id === 'rules-filter') { S.rules.filter = event.target.value.slice(0, 40); return drawRules(); }
    if (event.target.dataset?.ruleInput) { const name = event.target.dataset.ruleInput, rule = S.rules.data?.rules.find(x => x.name === name); S.rules.drafts[name] = event.target.value; const b = el.querySelector(`[data-rule-apply="${name}"]`); if (b) b.hidden = event.target.value === String(rule?.value); return; }
    if (event.target.id === 'file-text') S.files.text = event.target.value;
    if (event.target.id === 'file-text' && !S.files.dirty) { S.files.dirty = true; const tag = el.querySelector('.panel-heading .text-muted'); if (tag) tag.textContent = 'UNSAVED CHANGES'; const save = el.querySelector('[data-do=file-save]'); if (save) save.disabled = false; }
  }
  function onChange(event) {
    const input = event.target; if (input.type !== 'file' || !input.files?.length) return;
    const file = input.files[0]; input.value = '';
    if (input.id === 'server-icon-input') return chooseIcon(file);
    if (input.id === 'world-input') {
      if (!/\.(zip|tar|tar\.gz|tgz)$/i.test(file.name)) { S.files.notice = ['warn', message('WORLD_TYPE')]; return draw(); }
      S.files.confirm = { kind: 'world', file }; return draw();
    }
    if (input.id === 'upload-input') {
      if (S.files.data?.entries.some(e => e.name === file.name)) { S.files.confirm = { kind: 'file', file }; return draw(); }
      uploadFile(file);
    }
  }
  function mount(name, container) {
    leave(); denied = false;
    section = name; el = container; const id = ++mountId;
    el.addEventListener('click', onClick); el.addEventListener('submit', onSubmit); el.addEventListener('input', onInput); el.addEventListener('keydown', onKey); el.addEventListener('change', onChange);
    draw();
    if (name === 'console') { catalog = null; fetchCatalog(id); pollConsole(id); }
    else if (name === 'players') loadPlayers();
    else if (name === 'files') S.files.file ? draw() : loadFolder(S.files.path);
    else if (name === 'worlds') loadWorlds();
    else loadSimple(name);
    if (name === 'settings') { loadRules(); readIcon(); }
    if (name === 'mods') { S.updates.plan = null; S.updates.planError = null; loadUpdates(); }
    if (!example && (!friends || source.can('jobs.view')) && !job && token()) call('/jobs').then(result => { if (result?.job?.status === 'running' && !job) { job = result.job; watchJob(name === 'backups' || name === 'mods' ? name : 'backups'); } });
  }
  function leave() {
    clearTimeout(timer); mountId++;
    if (el) { el.removeEventListener('click', onClick); el.removeEventListener('submit', onSubmit); el.removeEventListener('input', onInput); el.removeEventListener('keydown', onKey); el.removeEventListener('change', onChange); }
    el = null; section = null;
  }
  return {
    view: name => `<div id="manage" class="manage" data-section="${name}">${loading('Connecting to the host…')}</div>`,
    mount, leave,
    playersTab(tab) { S.players.tab = tab; },
    activeWorld,
    worldCount: () => S.worlds.data?.worlds.length ?? null,
    // Everyone who has joined, with skins, and their tamed pets, for the menu heads and the animated world.
    // Owner session only; null means unknown, never "nobody".
    async people() {
      if (!example && !friends && !token()) return { players: null, pets: null };
      const [skins, pets] = await Promise.all([call('/skins'), call('/pets')]);
      if (skins?.ok) setKnown(skins.players);
      return { players: skins?.ok ? skins.players : null, pets: pets?.ok && Array.isArray(pets.pets) ? pets.pets : null };
    },
    worldsHTML: () => worldsView(),
    loadWorlds: () => { if ((example || friends || token()) && !S.worlds.data && !worldsPending) worldsPending = loadWorlds().finally(() => { worldsPending = null; }); },
    // Status changes (server on/off, players online) only redraw pages that show them.
    statusChanged() {
      // Public site: a login, a rank change or the host waking swaps the public copy for the live page, or back.
      if (friends && access !== source.access()) {
        access = source.access(); S.worlds.data = null; this.loadWorlds();
        if (section && !this.dirty()) { const name = section, box = el; for (const key of Object.keys(S)) S[key].error = null; mount(name, box); return; }
      }
      // The owner session arrives after the first paint: reload pages that were refused.
      if (section && denied && token()) { denied = false; for (const key of Object.keys(S)) S[key].error = null; mount(section, el); return; }
      if (section === 'players' && S.players.data) draw();
      if (section === 'settings' && S.rules.data) loadRules();
    },
    dirty: () => (section === 'files' && S.files.dirty) || Boolean(S.files.upload) || (section === 'settings' && changes().length > 0),
  };
}
