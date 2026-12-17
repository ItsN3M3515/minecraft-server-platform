// Offline excerpt. The permission catalog is limited to server lifecycle actions.
const GRANTABLE = new Set([
  'server.start',
  'server.stop.empty',
  'server.stop.players',
  'server.restart',
]);
export const grantable = id => typeof id === 'string' && GRANTABLE.has(id);
export function resolve(rows) {
  if (rows.some(r => r.source === 'owner')) return new Set(GRANTABLE);
  const held = new Set();
  for (const r of rows) if (['role', 'allow'].includes(r.source) && grantable(r.permission)) held.add(r.permission);
  for (const r of rows) if (r.source === 'deny') held.delete(r.permission);
  return held;
}
export class Refused extends Error {
  constructor(code, status = 409) { super(code); this.code = code; this.status = status; }
}
export const NEEDS = { start: ['server.start'], restart: ['server.restart'], 'stop-empty': ['server.stop.empty', 'server.stop.players'], 'stop-countdown': ['server.stop.players'],
  'restart-empty': ['server.restart'], 'restart-countdown': ['server.restart'] };
const may = (held, op) => NEEDS[op].some(p => held.has(p));
export function decide(kind, held, server, confirmed) {
  if (kind === 'start') {
    if (!may(held, 'start')) throw new Refused('NOT_ALLOWED', 403);
    if (server.state === 'online') throw new Refused('ALREADY_ONLINE');
    if (server.state === 'starting') throw new Refused('ALREADY_STARTING');
    return 'start';
  }
  if (!may(held, kind === 'stop' ? 'stop-empty' : 'restart')) throw new Refused('NOT_ALLOWED', 403);
  if (server.state === 'unknown') throw new Refused('STATUS_UNKNOWN');
  if (server.state !== 'online') throw new Refused(server.state === 'starting' ? 'ALREADY_STARTING' : 'NOT_RUNNING');
  if (server.players?.online === 0) {
    if (kind === 'stop' && !held.has('server.stop.empty')) return 'stop-countdown';
    return kind + '-empty';
  }
  if (!may(held, kind + '-countdown')) throw new Refused(server.players ? 'PLAYERS_ONLINE' : 'PLAYERS_UNKNOWN', 403);
  if (confirmed !== true) throw new Refused('CONFIRM_PLAYERS');
  return kind + '-countdown';
}
