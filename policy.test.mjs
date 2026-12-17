import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve, decide, Refused } from './policy.mjs';

const empty = 'server.stop.empty';
const countdown = 'server.stop.players';
const start = 'server.start';
const restart = 'server.restart';

for (const [label, kind, grants, state, count, confirmed, expected] of [
  ['guest cannot start', 'start', [], 'offline', null, false, 'NOT_ALLOWED'],
  ['wake requested', 'start', [start], 'offline', null, false, 'start'],
  ['duplicate wake', 'start', [start], 'starting', null, false, 'ALREADY_STARTING'],
  ['already running', 'start', [start], 'online', 1, false, 'ALREADY_ONLINE'],
  ['status missing', 'stop', [empty], 'unknown', 0, false, 'STATUS_UNKNOWN'],
  ['empty', 'stop', [empty], 'online', 0, false, 'stop-empty'],
  ['missing count', 'stop', [empty], 'online', null, true, 'PLAYERS_UNKNOWN'],
  ['confirmation cannot grant permission', 'stop', [empty], 'online', 2, true, 'PLAYERS_ONLINE'],
  ['prompt required', 'stop', [countdown], 'online', 2, false, 'CONFIRM_PLAYERS'],
  ['strict confirmation', 'stop', [countdown], 'online', 2, 'true', 'CONFIRM_PLAYERS'],
  ['countdown', 'stop', [countdown], 'online', 2, true, 'stop-countdown'],
  ['restart empty', 'restart', [restart], 'online', 0, false, 'restart-empty'],
  ['restart occupied', 'restart', [restart], 'online', 2, true, 'restart-countdown'],
]) {
  test(label, () => {
    const players = count === null ? null : { online: count };
    const run = () => decide(kind, new Set(grants), { state, players }, confirmed);
    if (/^[A-Z]/.test(expected)) {
      assert.throws(run, e => e instanceof Refused && e.code === expected);
    } else assert.equal(run(), expected);
  });
}

test('a personal denial wins in either order and unknown grants are ignored', () => {
  const rows = [{ source: 'deny', permission: start }, { source: 'role', permission: start },
    { source: 'allow', permission: empty }, { source: 'role', permission: 'other' }];
  for (const order of [rows, rows.toReversed()]) assert.deepEqual(resolve(order), new Set([empty]));
});

for (const args of ['admin stop -1', 'guest run 2', 'player stop 1 yes', 'owner start offline']) {
  test('reject ' + args, () => {
    const result = spawnSync(process.execPath, ['demo.mjs', ...args.split(' ')]);
    assert.equal(result.status, 2);
    assert.doesNotMatch(result.stdout.toString(), /would request/);
  });
}
