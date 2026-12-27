// Holds Minecraft's own saving back while the world is copied.
import { setTimeout as wait } from 'node:timers/promises';
import { Refused } from '../hosts/errors.mjs';

const TRIES = 4;
const STILL_OFF = 'AUTOSAVE IS STILL OFF. Type save-on in the console.';

/** patience: how many seconds the server may take to write the world down. */
export function autosavePause(server, patience) {
  let isPaused = false;

  /** While people play, the world is written down first and autosave waits until the work is done. */
  async function whileStill(work) {
    const state = await server.state();
    if (state === 'offline') {
      await server.mustBeOff();
      return work();
    }
    if (state !== 'online') throw new Refused(state === 'unknown' ? 'STATUS_UNKNOWN' : 'ACTION_IN_PROGRESS');

    try {
      isPaused = true;
      await server.host.command('save-off');
      if (!await server.confirmed('save-all flush', /^Saved the game$/, patience)) throw new Refused('SAVE_TIMEOUT');
      return await work();
    } finally {
      await resume();
    }
  }

  async function resume() {
    for (let turn = 1; ; turn++) {
      try {
        await server.host.command('save-on');
        break;
      } catch {
        // A server that went off starts again with autosave on.
        if (await server.state().catch(() => 'unknown') === 'offline') break;
        if (turn === TRIES) {
          server.log(STILL_OFF);
          throw new Refused('AUTOSAVE_OFF');
        }
        await wait(2000 * turn);
      }
    }
    isPaused = false;
  }

  /** The website closes: a backup that is cut off here must not leave autosave off. */
  async function close() {
    if (isPaused) await server.host.command('save-on').catch(() => server.log(STILL_OFF));
  }

  return { whileStill, close };
}
