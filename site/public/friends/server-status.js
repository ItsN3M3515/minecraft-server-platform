// The server's status in the panel's own words, from the Worker's words. "Asleep" is the host's signed goodbye.

const STATUS = { online: 'running', starting: 'starting', stopped: 'stopped', asleep: 'stopped' };
const STATUS_LASTS_MS = 45000;

const NO_METRICS = { tps: null, tick: null, heap: null, heapMax: null };
const ASK_PERFORMANCE_EVERY_MS = 25000;
const READING_LASTS_MS = 75000;

export function createServerStatus({ session, get }) {
  let reading = null;
  let askedAt = 0;

  async function refresh() {
    try {
      session.state = await get('/api/state');
      session.clockSkew = session.state.now - Date.now();
    } catch {
      session.state = withUnknownServer(session.state);
    }
    return snapshot() || {
      status: 'unavailable',
      observedAt: null,
      expiresAt: null,
      lastSuccessAt: null,
      errors: ['NETWORK_FAILED'],
    };
  }

  function snapshot() {
    if (!session.state) return null;

    const { server, now } = session.state;
    const status = STATUS[server.state] || 'unavailable';
    const isKnown = status !== 'unavailable';
    const lastHeard = server.heard ? new Date(server.heard).toISOString() : null;
    const running = runningFacts(server, status === 'running');

    return {
      status,
      observedAt: isKnown ? lastHeard || new Date(now).toISOString() : null,
      expiresAt: isKnown ? new Date(Date.now() + STATUS_LASTS_MS).toISOString() : null,
      lastSuccessAt: lastHeard,
      errors: [],
      metrics: { online: running.online, maxPlayers: running.maxPlayers, ...running.performance },
      players: running.names,
      generation: null,
      version: server.version ?? null,
    };
  }

  function runningFacts(server, isRunning) {
    if (!isRunning) return { online: null, maxPlayers: null, names: null, performance: NO_METRICS };

    const online = server.players?.online ?? null;
    // A list that does not match the count is from another moment.
    const namesMatch = Array.isArray(server.names) && server.names.length === online;
    const isFresh = reading && Date.now() - reading.at < READING_LASTS_MS;
    return {
      online,
      maxPlayers: server.players?.max ?? null,
      names: namesMatch ? server.names : null,
      performance: isFresh ? reading.metrics : NO_METRICS,
    };
  }

  // Read from the host only while Overview is open. The host shares one reading between everybody.
  async function readPerformance() {
    if (session.example || !session.me() || session.state.server.state !== 'online') return;
    if (Date.now() - askedAt < ASK_PERFORMANCE_EVERY_MS) return;

    askedAt = Date.now();
    try {
      const answer = await get('/api/servers/survival/performance');
      const metrics = Object.keys(NO_METRICS).map(name => [name, positiveNumber(answer[name])]);
      reading = { at: Date.now(), metrics: Object.fromEntries(metrics) };
      return true;
    } catch { /* The last reading stays until it is 75 seconds old. */ }
  }

  return { refresh, snapshot, readPerformance };
}

function withUnknownServer(state) {
  return state && { ...state, server: { state: 'unknown', heard: state.server.heard } };
}

function positiveNumber(value) {
  return Number.isFinite(value) && value >= 0 ? value : null;
}
