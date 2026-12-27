// Offline excerpt: who may start, stop or restart the server, and what a request turns into.
// The permission catalog is limited to server lifecycle actions.
const GRANTABLE = new Set(['server.start', 'server.stop.empty', 'server.stop.players', 'server.restart']);

/** One of these permissions is enough. */
export const NEEDS = {
  start: ['server.start'],
  'stop-empty': ['server.stop.empty', 'server.stop.players'],
  'stop-countdown': ['server.stop.players'],
  restart: ['server.restart'],
  'restart-empty': ['server.restart'],
  'restart-countdown': ['server.restart'],
};

export class Refused extends Error {
  constructor(code, status = 409) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/** The permissions someone holds. The owner has all; a personal denial wins from a role. */
export function resolve(rows) {
  if (rows.some(({ source }) => source === 'owner')) return new Set(GRANTABLE);

  const held = new Set();
  for (const { source, permission } of rows) {
    if (['role', 'allow'].includes(source) && grantable(permission)) held.add(permission);
  }
  for (const { source, permission } of rows) {
    if (source === 'deny') held.delete(permission);
  }
  return held;
}

export function grantable(id) {
  return typeof id === 'string' && GRANTABLE.has(id);
}

/** kind: start, stop or restart. Answers the operation to carry out, or throws why not. */
export function decide(kind, held, server, confirmed) {
  if (kind === 'start') return decideStart(held, server);

  if (!may(held, kind === 'stop' ? 'stop-empty' : 'restart')) throw new Refused('NOT_ALLOWED', 403);
  if (server.state === 'unknown') throw new Refused('STATUS_UNKNOWN');
  if (server.state === 'starting') throw new Refused('ALREADY_STARTING');
  if (server.state !== 'online') throw new Refused('NOT_RUNNING');

  if (server.players?.online === 0) {
    const mayStopEmpty = kind !== 'stop' || held.has('server.stop.empty');
    return mayStopEmpty ? `${kind}-empty` : 'stop-countdown';
  }
  if (!may(held, `${kind}-countdown`)) throw new Refused(server.players ? 'PLAYERS_ONLINE' : 'PLAYERS_UNKNOWN', 403);
  if (confirmed !== true) throw new Refused('CONFIRM_PLAYERS');
  return `${kind}-countdown`;
}

function decideStart(held, { state }) {
  if (!may(held, 'start')) throw new Refused('NOT_ALLOWED', 403);
  if (state === 'online') throw new Refused('ALREADY_ONLINE');
  if (state === 'starting') throw new Refused('ALREADY_STARTING');
  return 'start';
}

function may(held, operation) {
  return NEEDS[operation].some(permission => held.has(permission));
}
