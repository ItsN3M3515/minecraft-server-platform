// Data pages: console, players, files, mods, backups and settings. Every request becomes
// one checked object for the host adapter (server/data). No shell is involved.

export const READ_OPS = Object.freeze([
  'console', 'players', 'files', 'read', 'mods', 'backups', 'settings', 'worlds', 'leaderboard',
  'gamerules', 'skins', 'pets', 'backup-diff', 'updates', 'update-plan',
]);
export const WRITE_OPS = Object.freeze([
  'command', 'player', 'write', 'file', 'settings-save', 'world-create', 'world-switch', 'gamerule', 'update-switch',
]);
// One JSON line, then raw bytes: uploads stream in, downloads stream out.
export const STREAM_OPS = Object.freeze(['upload', 'world-upload', 'download', 'world-download']);
export const JOB_OPS = Object.freeze(['mod-toggle', 'mod-install', 'backup-now', 'backup-restore', 'update-now']);

export const FILE_ACTIONS = Object.freeze(['mkdir', 'delete', 'rename']);
export const PLAYER_ACTIONS = Object.freeze([
  'allow', 'unallow', 'op', 'deop', 'kick', 'ban', 'pardon', 'allowlist-on', 'allowlist-off',
]);
export const SETTING_KEYS = Object.freeze([
  'difficulty', 'gamemode', 'hardcore', 'pvp', 'allow-flight', 'spawn-monsters', 'allow-nether', 'force-gamemode',
  'generate-structures', 'white-list', 'enforce-whitelist', 'online-mode', 'max-players', 'spawn-protection',
  'view-distance', 'simulation-distance', 'player-idle-timeout', 'max-world-size', 'motd',
]);

const LOG_POSITION = /^\d{1,20}-\d{1,20}$/;
const FILE_TIME = /^\d{1,20}$/;
const PLAYER_NAME = /^[A-Za-z0-9_]{3,16}$/;
const GAME_RULE = /^[a-z0-9_]{1,64}$/;
const SNAPSHOT_ID = /^[0-9a-f]{8,64}$/;
const BACKUP_LABEL = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,39}$/;
const MOD_FILE = /^[A-Za-z0-9._+-]{1,120}\.jar$/;
const MOD_SLUG = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const UPDATE_PLAN = /^[0-9a-f]{64}$/;
const CONTROL_CHARACTER = /[\x00-\x1f\x7f]/;

// Worlds: folder name, shown title and seed.
const WORLD_FOLDER = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const WORLD_TITLE = /^[A-Za-z0-9][A-Za-z0-9 _.'-]{0,31}$/;
const WORLD_SEED = /^-?[A-Za-z0-9_ ]{0,32}$/;
const WORLD_ARCHIVE = /\.(zip|tar|tar\.gz|tgz)$/i;
const TAKEN_FOLDERS = ['bluemap', 'config', 'crash-reports', 'libraries', 'logs', 'mods', 'versions'];
const GAME_MODES = ['survival', 'creative', 'adventure', 'spectator'];
const DIFFICULTIES = ['peaceful', 'easy', 'normal', 'hard'];

const GIB = 2 ** 30;
const UPLOAD_BYTES = 4 * GIB;
const WORLD_UPLOAD_BYTES = 64 * GIB;
const EDITED_FILE_BYTES = 524288;
const COMMAND_CHARACTERS = 256;
const SETTING_CHARACTERS = 150;
const GAME_RULE_MIN = -2147483648;
const GAME_RULE_MAX = 2147483647;

/** One check per operation. Each looks at the exact set of fields first, then at every value. */
const CHECKS = {
  console: request => hasFields(request) || (hasFields(request, 'since') && isText(request.since, LOG_POSITION)),
  command: request => hasFields(request, 'text') && isCommand(request.text),

  players: hasNoFields,
  leaderboard: hasNoFields,
  skins: hasNoFields,
  pets: hasNoFields,
  player: isPlayerRequest,

  files: request => hasFields(request, 'path') && isPath(request.path),
  read: request => hasFields(request, 'path') && isPath(request.path),
  write: isFileWrite,
  file: isFileAction,
  upload: request => hasFields(request, 'name', 'path', 'size')
    && isPath(request.path) && isFileName(request.name) && isSize(request.size, UPLOAD_BYTES),
  download: request => hasFields(request, 'path') && isPath(request.path) && request.path !== '',

  settings: hasNoFields,
  'settings-save': isSettingsSave,
  gamerules: hasNoFields,
  gamerule: request => hasFields(request, 'name', 'value')
    && isText(request.name, GAME_RULE) && isGameRuleValue(request.value),

  mods: hasNoFields,
  'mod-toggle': request => hasFields(request, 'enabled', 'file')
    && isText(request.file, MOD_FILE) && typeof request.enabled === 'boolean',
  'mod-install': request => hasFields(request, 'slug') && isText(request.slug, MOD_SLUG),

  updates: hasNoFields,
  'update-plan': hasNoFields,
  'update-switch': request => hasFields(request, 'auto') && typeof request.auto === 'boolean',
  // The exact plan that was shown, so nobody installs something they did not see.
  'update-now': request => hasFields(request, 'set') && isText(request.set, UPDATE_PLAN),

  backups: hasNoFields,
  'backup-diff': request => hasFields(request, 'id') && isText(request.id, SNAPSHOT_ID),
  'backup-now': request => hasFields(request) || (hasFields(request, 'label') && isText(request.label, BACKUP_LABEL)),
  'backup-restore': request => (hasFields(request, 'id') || (hasFields(request, 'full', 'id') && request.full === true))
    && isText(request.id, SNAPSHOT_ID),

  worlds: hasNoFields,
  'world-create': isWorldCreate,
  'world-switch': request => hasFields(request, 'name') && isText(request.name, WORLD_FOLDER),
  'world-upload': request => hasFields(request, 'name', 'size')
    && isFileName(request.name) && WORLD_ARCHIVE.test(request.name)
    && isSize(request.size, WORLD_UPLOAD_BYTES) && request.size > 0,
  'world-download': hasNoFields,
};

// Bad input never reaches the host.
export function validRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) return false;
  if (typeof request.op !== 'string' || !Object.hasOwn(CHECKS, request.op)) return false;
  return CHECKS[request.op](request);
}

/** The operation's name and exactly these fields. */
function hasFields(request, ...names) {
  return Object.keys(request).sort().join(',') === ['op', ...names].sort().join(',');
}

function hasNoFields(request) {
  return hasFields(request);
}

// A pattern alone would also accept a list with one text in it.
function isText(value, pattern) {
  return typeof value === 'string' && pattern.test(value);
}

function isCommand(text) {
  return typeof text === 'string'
    && text.trim().length >= 1
    && text.length <= COMMAND_CHARACTERS
    && !CONTROL_CHARACTER.test(text);
}

function isPlayerRequest(request) {
  if (!PLAYER_ACTIONS.includes(request.action)) return false;
  if (request.action.startsWith('allowlist-')) return hasFields(request, 'action');
  return hasFields(request, 'action', 'name') && isText(request.name, PLAYER_NAME);
}

function isPath(value) {
  return typeof value === 'string'
    && value.length <= 400
    && !/[\0\\]/.test(value)
    && !value.split('/').some(part => part === '..' || part === '.');
}

function isFileName(value) {
  return typeof value === 'string'
    && value.length >= 1
    && value.length <= 255
    && !/[/\\\x00-\x1f\x7f]/.test(value)
    && !['.', '..'].includes(value)
    && value === value.trim()
    && !value.endsWith('.panel-tmp');
}

function isSize(value, max) {
  return Number.isSafeInteger(value) && value >= 0 && value <= max;
}

function isFileWrite(request) {
  return hasFields(request, 'content', 'mtime', 'path')
    && isPath(request.path)
    && request.path !== ''
    && typeof request.content === 'string'
    && Buffer.byteLength(request.content) <= EDITED_FILE_BYTES
    && isText(request.mtime, FILE_TIME);
}

function isFileAction(request) {
  if (!FILE_ACTIONS.includes(request.action) || !isPath(request.path)) return false;
  // Only a new folder may be made in the server folder itself; the folder can not be deleted or renamed.
  if (request.action !== 'mkdir' && request.path === '') return false;
  if (request.action === 'delete') return hasFields(request, 'action', 'path');
  return hasFields(request, 'action', 'name', 'path') && isFileName(request.name);
}

function isSettingsSave(request) {
  if (!hasFields(request, 'mtime', 'values') || !isText(request.mtime, FILE_TIME)) return false;
  const { values } = request;
  if (!values || typeof values !== 'object' || Array.isArray(values)) return false;

  const settings = Object.entries(values);
  return settings.length >= 1 && settings.every(([key, value]) => SETTING_KEYS.includes(key) && isSettingValue(value));
}

function isSettingValue(value) {
  return typeof value === 'string' && value.length <= SETTING_CHARACTERS && !CONTROL_CHARACTER.test(value);
}

function isGameRuleValue(value) {
  if (typeof value === 'boolean') return true;
  return Number.isSafeInteger(value) && value >= GAME_RULE_MIN && value <= GAME_RULE_MAX;
}

function isWorldCreate(request) {
  return hasFields(request, 'difficulty', 'gamemode', 'hardcore', 'name', 'seed', 'title')
    && isText(request.name, WORLD_FOLDER)
    && !TAKEN_FOLDERS.includes(request.name)
    && isText(request.title, WORLD_TITLE)
    && isText(request.seed, WORLD_SEED)
    && GAME_MODES.includes(request.gamemode)
    && DIFFICULTIES.includes(request.difficulty)
    && ['true', 'false'].includes(request.hardcore);
}

// Reads and quick writes answer directly; long jobs run one at a time in the background.
export function createDataService({ execute, stream, now = Date.now }) {
  let job = null;
  const timestamp = () => new Date(now()).toISOString();
  const isStream = request => STREAM_OPS.includes(request?.op);

  function startJob(request) {
    if (job?.status === 'running') return refusal(409, 'ACTION_IN_PROGRESS', { job });

    const target = request.file || request.slug || request.label || request.id || null;
    const started = { op: request.op, target, status: 'running', startedAt: timestamp() };
    job = started;
    execute(request)
      .then(result => Object.assign(started, result.ok ? { status: 'done' } : { status: 'failed', error: result.error }))
      .catch(error => Object.assign(started, { status: 'failed', error: error.message }))
      .finally(() => { started.finishedAt = timestamp(); });
    return { code: 202, value: { ok: true, job } };
  }

  async function answerNow(request) {
    try {
      const value = await execute(request);
      return { code: value?.ok ? 200 : 409, value };
    } catch (error) {
      return refusal(error.message === 'ACTION_IN_PROGRESS' ? 409 : 503, error.message);
    }
  }

  return {
    job: () => job,
    // Validated child process for an upload or download, or null when refused.
    stream: request => isStream(request) && validRequest(request) ? stream(request) : null,
    async call(request) {
      if (isStream(request) || !validRequest(request)) return refusal(400, 'INVALID_REQUEST');
      return JOB_OPS.includes(request.op) ? startJob(request) : answerNow(request);
    },
  };
}

function refusal(code, error, more = {}) {
  return { code, value: { ok: false, error, ...more } };
}
