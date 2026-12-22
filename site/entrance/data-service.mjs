// Data pages: console, players, files, mods, backups and settings. Every request becomes
// one checked object for the host adapter (server/data). No shell is involved.

export const READ_OPS = Object.freeze(['console', 'players', 'files', 'read', 'mods', 'backups', 'settings', 'worlds', 'leaderboard', 'gamerules', 'skins', 'pets', 'backup-diff', 'updates', 'update-plan']);
export const WRITE_OPS = Object.freeze(['command', 'player', 'write', 'file', 'settings-save', 'world-create', 'world-switch', 'gamerule', 'update-switch']);
// One JSON line, then raw bytes: uploads stream in, downloads stream out.
export const STREAM_OPS = Object.freeze(['upload', 'world-upload', 'download', 'world-download']);
export const FILE_ACTIONS = Object.freeze(['mkdir', 'delete', 'rename']);
export const SETTING_KEYS = Object.freeze(['difficulty', 'gamemode', 'hardcore', 'pvp', 'allow-flight', 'spawn-monsters', 'allow-nether', 'force-gamemode', 'generate-structures', 'white-list', 'enforce-whitelist', 'online-mode', 'max-players', 'spawn-protection', 'view-distance', 'simulation-distance', 'player-idle-timeout', 'max-world-size', 'motd']);
export const JOB_OPS = Object.freeze(['mod-toggle', 'mod-install', 'backup-now', 'backup-restore', 'update-now']);
export const PLAYER_ACTIONS = Object.freeze(['allow', 'unallow', 'op', 'deop', 'kick', 'ban', 'pardon', 'allowlist-on', 'allowlist-off']);
const LABEL = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,39}$/, SNAPSHOT = /^[0-9a-f]{8,64}$/;
// Worlds: folder name, shown title and seed.
const WORLD = /^[a-z0-9][a-z0-9_-]{1,31}$/, TITLE = /^[A-Za-z0-9][A-Za-z0-9 _.'-]{0,31}$/, SEED = /^-?[A-Za-z0-9_ ]{0,32}$/;
const WORLD_SKIP = ['bluemap', 'config', 'crash-reports', 'libraries', 'logs', 'mods', 'versions'];
const NAME = /^[A-Za-z0-9_]{3,16}$/, JAR = /^[A-Za-z0-9._+-]{1,120}\.jar$/, SLUG = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const nameOK = value => typeof value === 'string' && value.length >= 1 && value.length <= 255 && !/[/\\\x00-\x1f\x7f]/.test(value) && !['.', '..'].includes(value) && value === value.trim() && !value.endsWith('.panel-tmp');
const sizeOK = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const pathOK = value => typeof value === 'string' && value.length <= 400 && !/[\0\\]/.test(value) && !value.split('/').some(p => p === '..' || p === '.');

// Bad input never reaches the host.
export function validRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) return false;
  const keys = Object.keys(request).sort().join(',');
  switch (request.op) {
    case 'console': return keys === 'op' || (keys === 'op,since' && /^\d{1,20}-\d{1,20}$/.test(request.since));
    case 'players': case 'mods': case 'backups': case 'settings': case 'worlds': case 'leaderboard': case 'gamerules': case 'skins': case 'pets': case 'updates': case 'update-plan': return keys === 'op';
    case 'backup-diff': return keys === 'id,op' && typeof request.id === 'string' && SNAPSHOT.test(request.id);
    case 'gamerule': return keys === 'name,op,value' && typeof request.name === 'string' && /^[a-z0-9_]{1,64}$/.test(request.name)
      && (typeof request.value === 'boolean' || (Number.isSafeInteger(request.value) && request.value >= -2147483648 && request.value <= 2147483647));
    case 'world-create': return keys === 'difficulty,gamemode,hardcore,name,op,seed,title' && typeof request.name === 'string' && WORLD.test(request.name) && !WORLD_SKIP.includes(request.name)
      && typeof request.title === 'string' && TITLE.test(request.title) && typeof request.seed === 'string' && SEED.test(request.seed)
      && ['survival', 'creative', 'adventure', 'spectator'].includes(request.gamemode) && ['peaceful', 'easy', 'normal', 'hard'].includes(request.difficulty) && ['true', 'false'].includes(request.hardcore);
    case 'world-switch': return keys === 'name,op' && typeof request.name === 'string' && WORLD.test(request.name);
    case 'backup-now': return keys === 'op' || (keys === 'label,op' && typeof request.label === 'string' && LABEL.test(request.label));
    case 'backup-restore': return (keys === 'id,op' || keys === 'full,id,op' && request.full === true) && typeof request.id === 'string' && SNAPSHOT.test(request.id);
    case 'update-switch': return keys === 'auto,op' && typeof request.auto === 'boolean';
    // The exact plan that was shown, so nobody installs something they did not see.
    case 'update-now': return keys === 'op,set' && typeof request.set === 'string' && /^[0-9a-f]{64}$/.test(request.set);
    case 'files': case 'read': return keys === 'op,path' && pathOK(request.path);
    case 'command': return keys === 'op,text' && typeof request.text === 'string' && request.text.trim().length >= 1 && request.text.length <= 256 && !/[\x00-\x1f\x7f]/.test(request.text);
    case 'player': return PLAYER_ACTIONS.includes(request.action) && (request.action.startsWith('allowlist-') ? keys === 'action,op' : keys === 'action,name,op' && NAME.test(request.name));
    case 'write': return keys === 'content,mtime,op,path' && pathOK(request.path) && request.path !== '' && typeof request.content === 'string' && Buffer.byteLength(request.content) <= 524288 && /^\d{1,20}$/.test(request.mtime);
    case 'file': return FILE_ACTIONS.includes(request.action) && pathOK(request.path) && (request.action === 'delete' ? keys === 'action,op,path' && request.path !== '' : keys === 'action,name,op,path' && nameOK(request.name) && (request.action === 'mkdir' || request.path !== ''));
    case 'settings-save': return keys === 'mtime,op,values' && /^\d{1,20}$/.test(request.mtime) && request.values && typeof request.values === 'object' && !Array.isArray(request.values)
      && Object.keys(request.values).length >= 1 && Object.entries(request.values).every(([k, v]) => SETTING_KEYS.includes(k) && typeof v === 'string' && v.length <= 150 && !/[\x00-\x1f\x7f]/.test(v));
    case 'upload': return keys === 'name,op,path,size' && pathOK(request.path) && nameOK(request.name) && sizeOK(request.size, 4 * 2 ** 30);
    case 'world-upload': return keys === 'name,op,size' && nameOK(request.name) && /\.(zip|tar|tar\.gz|tgz)$/i.test(request.name) && sizeOK(request.size, 64 * 2 ** 30) && request.size > 0;
    case 'download': return keys === 'op,path' && pathOK(request.path) && request.path !== '';
    case 'world-download': return keys === 'op';
    case 'mod-toggle': return keys === 'enabled,file,op' && JAR.test(request.file) && typeof request.enabled === 'boolean';
    case 'mod-install': return keys === 'op,slug' && SLUG.test(request.slug);
    default: return false;
  }
}

// Reads and quick writes answer directly; long jobs run one at a time in the background.
export function createDataService({ execute, stream, now = Date.now }) {
  let job = null;
  return {
    job: () => job,
    // Validated child process for an upload or download, or null when refused.
    stream: request => STREAM_OPS.includes(request?.op) && validRequest(request) ? stream(request) : null,
    async call(request) {
      if (STREAM_OPS.includes(request?.op) || !validRequest(request)) return { code: 400, value: { ok: false, error: 'INVALID_REQUEST' } };
      if (JOB_OPS.includes(request.op)) {
        if (job?.status === 'running') return { code: 409, value: { ok: false, error: 'ACTION_IN_PROGRESS', job } };
        job = { op: request.op, target: request.file || request.slug || request.label || request.id || null, status: 'running', startedAt: new Date(now()).toISOString() };
        const mine = job;
        execute(request).then(result => Object.assign(mine, result.ok ? { status: 'done' } : { status: 'failed', error: result.error }))
          .catch(error => Object.assign(mine, { status: 'failed', error: error.message }))
          .finally(() => { mine.finishedAt = new Date(now()).toISOString(); });
        return { code: 202, value: { ok: true, job } };
      }
      try {
        const value = await execute(request);
        return { code: value?.ok ? 200 : 409, value };
      } catch (error) { return { code: error.message === 'ACTION_IN_PROGRESS' ? 409 : 503, value: { ok: false, error: error.message } }; }
    },
  };
}
