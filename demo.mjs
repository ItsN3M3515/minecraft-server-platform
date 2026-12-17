import { decide, resolve, Refused } from './policy.mjs';

const roles = new Map([
  ['guest', []],
  ['player', ['server.start', 'server.stop.empty']],
  ['admin', ['server.start', 'server.stop.empty', 'server.stop.players', 'server.restart']],
]);
const examples = [
  ['player', 'start', 'offline'],
  ['player', 'stop', '0'],
  ['player', 'stop', '2'],
  ['player', 'stop', 'unknown'],
  ['admin', 'stop', '2'],
  ['admin', 'stop', '2', 'confirm'],
];

function simulate([role, action, count, confirmation, ...extra]) {
  const number = /^(0|[1-9][0-9]*)$/.test(count) && Number.isSafeInteger(Number(count));
  if (!roles.has(role) || !['start', 'stop', 'restart'].includes(action) ||
      !(number || ['offline', 'unknown', 'starting', 'unreachable'].includes(count)) ||
      (confirmation !== undefined && confirmation !== 'confirm') || extra.length) {
    console.error('Usage: node demo.mjs guest|player|admin start|stop|restart <count|offline|starting|unknown|unreachable> [confirm]');
    process.exitCode = 2;
    return;
  }
  const held = resolve(roles.get(role).map(permission => ({ permission, source: 'role' })));
  const state = number || count === 'unknown' ? 'online' : count === 'unreachable' ? 'unknown' : count;
  const players = number ? { online: Number(count) } : null;
  const label = [role, action, count, confirmation].filter(Boolean).join(' ').padEnd(24);
  try {
    console.log(label, 'would request', decide(action, held, { state, players }, confirmation === 'confirm'));
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    console.log(label, 'blocked', error.code);
  }
}

console.log('Offline simulation | synthetic roles and server state');
const args = process.argv.slice(2);
if (args.length) simulate(args);
else examples.forEach(simulate);
