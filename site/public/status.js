// The server status the host reports: refusing a malformed one, turning it into what the page shows, naming what changed.
// Public read-only contract. No command, hostname override, credentials or writes.

const STATUSES = ['running', 'generating', 'starting', 'stopped', 'unavailable'];
const STATUSES_WITH_METRICS = ['running', 'generating'];
const METRICS = ['online', 'maxPlayers', 'tps', 'tick', 'heap', 'heapMax'];
const DIMENSIONS = ['overworld', 'nether', 'end'];

const CLOCK_DIFFERENCE_MS = 5000;
const LONGEST_VALIDITY_MS = 45000;
const MOST_PLAYERS = 10000;

const ERROR_CODE = /^[A-Z_]{1,40}$/;
const PLAYER_NAME = /^[A-Za-z0-9_]{1,16}$/;
const GAME_VERSION = /^[0-9A-Za-z.+-]{1,20}$/;

export function validateStatus(value, now = Date.now()) {
  if (!isStatusReport(value)) throw new Error('Invalid status response');
  if (!isErrorList(value.errors)) throw new Error('Invalid reading errors');
  if (!hasPastTimes(value, now)) throw new Error('Invalid status time');

  checkMetrics(value.metrics);
  checkInactiveState(value);
  if (value.status !== 'unavailable') checkReadingTime(value, now);

  if (value.players !== null && !isPlayerList(value.players, value.metrics.online)) {
    throw new Error('Invalid player list');
  }
  if (!DIMENSIONS.every(name => isProgress(value.generation?.[name]?.percent))) {
    throw new Error('Invalid generation progress');
  }
  if (value.version != null && !GAME_VERSION.test(value.version)) throw new Error('Invalid version');
  return value;
}

function isStatusReport(value) {
  return value
    && value.schemaVersion === 1
    && value.readOnly === true
    && value.serverId === 'survival'
    && STATUSES.includes(value.status);
}

function isErrorList(errors) {
  return Array.isArray(errors) && errors.every(code => typeof code === 'string' && ERROR_CODE.test(code));
}

function hasPastTimes(value, now) {
  return ['observedAt', 'lastSuccessAt'].every(key => {
    if (value[key] == null) return true;
    const time = Date.parse(value[key]);
    return Number.isFinite(time) && time <= now + CLOCK_DIFFERENCE_MS;
  });
}

function checkMetrics(metrics) {
  for (const key of METRICS) {
    const reading = metrics?.[key];
    const isKnown = reading !== null;
    if (isKnown && (!Number.isFinite(reading) || reading < 0)) throw new Error('Invalid reading');
  }

  const { online, maxPlayers } = metrics;
  if (online !== null && !isPlayerCount(online)) throw new Error('Invalid player count');
  if (maxPlayers !== null && (!isPlayerCount(maxPlayers) || online > maxPlayers)) {
    throw new Error('Invalid player limit');
  }
}

function isPlayerCount(value) {
  return Number.isInteger(value) && value <= MOST_PLAYERS;
}

function checkInactiveState({ status, metrics, players, generation, observedAt, expiresAt }) {
  const isActive = STATUSES_WITH_METRICS.includes(status);
  const hasReadings = Object.values(metrics).some(reading => reading !== null) || players !== null || generation !== null;
  if (!isActive && hasReadings) throw new Error('Inactive state contains live readings');

  const claimsReading = observedAt !== null || expiresAt !== null;
  if (status === 'unavailable' && claimsReading) throw new Error('Unavailable state claims a current read');
}

function checkReadingTime(value, now) {
  const observed = Date.parse(value.observedAt);
  const expires = Date.parse(value.expiresAt);
  const areTimes = Number.isFinite(observed) && Number.isFinite(expires);
  const isFromFuture = observed > now + CLOCK_DIFFERENCE_MS;
  const validity = expires - observed;

  if (!areTimes || isFromFuture || validity <= 0 || validity > LONGEST_VALIDITY_MS) {
    throw new Error('Invalid reading time');
  }
}

function isPlayerList(players, online) {
  return Array.isArray(players)
    && players.length === online
    && players.every(name => typeof name === 'string' && PLAYER_NAME.test(name));
}

function isProgress(percent) {
  if (percent == null) return true;
  return Number.isFinite(percent) && percent >= 0 && percent <= 100;
}

export function statusView(snapshot, now = Date.now()) {
  const isStale = Boolean(snapshot?.status !== 'unavailable'
    && snapshot?.expiresAt
    && now >= Date.parse(snapshot.expiresAt));
  const status = !snapshot || isStale ? 'unavailable' : snapshot.status;
  const isKnown = status !== 'unavailable';
  const metrics = STATUSES_WITH_METRICS.includes(status) ? snapshot.metrics : {};
  const generation = isKnown ? snapshot.generation : null;
  const { short, tone, description } = wordsFor(status, isStale);

  return {
    id: status,
    label: short,
    short,
    tone,
    description,
    stale: isStale,
    online: metrics.online ?? null,
    maxPlayers: metrics.maxPlayers ?? null,
    tps: oneDecimal(metrics.tps),
    tick: metrics.tick == null ? null : String(metrics.tick),
    heap: oneDecimal(metrics.heap),
    heapMax: oneDecimal(metrics.heapMax),
    version: isKnown ? snapshot.version ?? null : null,
    progress: generation?.overworld?.percent ?? null,
    generation,
    players: isKnown ? snapshot.players : null,
    hint: '',
  };
}

function wordsFor(status, isStale) {
  if (isStale) return { short: 'Stale readings', tone: 'muted', description: 'Last reading expired.' };
  return {
    running: { short: 'Running', tone: 'green', description: 'Online.' },
    generating: { short: 'Generating', tone: 'amber', description: 'Pre-generating the world.' },
    starting: { short: 'Starting', tone: 'amber', description: 'Starting.' },
    stopped: { short: 'Stopped', tone: 'muted', description: 'Stopped.' },
    unavailable: { short: 'Unavailable', tone: 'muted', description: 'Status unknown.' },
  }[status];
}

function oneDecimal(reading) {
  return reading == null ? null : reading.toFixed(1);
}

const STATE_EVENTS = {
  running: 'Server online',
  starting: 'Server starting',
  stopped: 'Server stopped',
  generating: 'World generating',
};

// Compare consecutive complete observations only. Lost permission or a stale
// reading cannot tell us that somebody left.
export function worldEvents(before, after) {
  if (!before || !after || [before.id, after.id].includes('unavailable')) return [];
  if (before.id !== after.id) return STATE_EVENTS[after.id] ? [STATE_EVENTS[after.id]] : [];
  if (!hasEveryName(before) || !hasEveryName(after)) return [];

  const namesBefore = namesByKey(before);
  const namesAfter = namesByKey(after);
  const left = missingFrom(namesAfter, namesBefore).map(name => `${name} left`);
  const joined = missingFrom(namesBefore, namesAfter).map(name => `${name} joined`);
  return [...left, ...joined];
}

function hasEveryName(state) {
  return Array.isArray(state.players) && state.online === state.players.length;
}

function namesByKey(state) {
  return new Map(state.players.map(name => [name.toLowerCase(), name]));
}

function missingFrom(others, names) {
  return [...names].filter(([key]) => !others.has(key)).map(([, name]) => name);
}
