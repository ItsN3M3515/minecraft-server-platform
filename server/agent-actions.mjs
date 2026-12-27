// Carries out one start, stop or restart at a time and remembers how it went.
import { setTimeout as wait } from 'node:timers/promises';
import { Refused } from './hosts/errors.mjs';

const WARNINGS = [60, 30, 10, 5];   // seconds before the server stops
const MINUTES_TO_STOP = 5, MINUTES_TO_START = 10;
const MINUTE = 60_000;

/** look: asks the server for its state. step: the length of a second, shorter in the tests. */
export function createActions({ host, lock, look, log, every, step, signal, onFinished }) {
  const seen = new Set();
  let current = null;   // what the website is told: { id, phase, error? }
  let running = null;

  return {
    current: () => current,
    isRunning: () => running !== null,
    isNew: ({ id }) => !seen.has(id) && !running,
    finished: () => running,

    begin({ id, op, exp }) {
      seen.add(id);
      if (Date.now() > exp) {
        current = { id, phase: 'failed', error: 'EXPIRED' };
        return;
      }
      current = { id, phase: 'running' };
      running = perform(op).then(result => {
        current = { id, ...result };
        running = null;
        onFinished();
      });
    },

    /** A result is told once. An action that still runs, or ended meanwhile, is told again. */
    wasReported(action) {
      const isTold = action && action.phase !== 'running' && action === current;
      if (isTold) current = null;
    },
  };

  async function perform(operation) {
    try {
      if (lock.busy) throw new Refused('BUSY');
      await lock.hold(operation, () => carryOut(operation));
      return { phase: 'done' };
    } catch (error) {
      if (error instanceof Refused) return { phase: 'failed', error: error.code };
      log('Action failed:', error.message);
      return { phase: 'failed', error: 'COMMAND_FAILED' };
    }
  }

  async function carryOut(operation) {
    const { state, players } = await look();
    if (state === 'unknown') throw new Refused('STATUS_UNKNOWN');
    if (operation === 'start') {
      if (state !== 'offline') throw new Refused('ALREADY_ONLINE');
      return switchOn();
    }

    if (state !== 'online') throw new Refused('NOT_RUNNING');
    const isStop = operation.startsWith('stop');
    if (operation.endsWith('-empty')) refuseWithPlayers(players);
    if (operation.endsWith('-countdown')) await countDown(isStop ? 'stops' : 'restarts');
    await switchOff();
    if (!isStop) await switchOn();
  }

  async function countDown(whatHappens) {
    for (const [index, secondsLeft] of WARNINGS.entries()) {
      await host.command(`say The server ${whatHappens} in ${secondsLeft} seconds.`);
      const untilNext = secondsLeft - (WARNINGS[index + 1] ?? 0);
      await wait(untilNext * step, null, { signal });
    }
  }

  async function switchOff() {
    await host.power('stop');
    await waitFor('offline', MINUTES_TO_STOP);
  }

  async function switchOn() {
    await host.power('start');
    await waitFor('online', MINUTES_TO_START);
  }

  async function waitFor(wanted, minutes) {
    const end = Date.now() + minutes * MINUTE;
    while (Date.now() < end) {
      const { state } = await look();
      if (state === wanted) return;
      await wait(Math.min(every, 3 * step), null, { signal });
    }
    throw new Refused('NO_CONFIRMATION');
  }
}

function refuseWithPlayers(players) {
  if (players === null) throw new Refused('STATUS_UNKNOWN');
  if (players.online > 0) throw new Refused('PLAYERS_JOINED');
}
