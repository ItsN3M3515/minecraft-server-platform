// A server on this machine that the panel starts itself.
import { spawn } from 'node:child_process';
import { Refused } from './errors.mjs';
import { folderFiles } from './folder.mjs';
import { ping } from './ping.mjs';

const STOP_TIME = 120_000;

/** run: the command that starts it, for example ["java", "-jar", "server.jar", "nogui"]. */
export function local({ folder, run, address = '127.0.0.1:25565' }) {
  const isCommand = Array.isArray(run) && run.length > 0 && run.every(part => typeof part === 'string');
  if (!isCommand) throw new Error('local needs "run", a list such as ["java", "-jar", "server.jar", "nogui"]');
  const { files, log, quiet } = folderFiles(folder);
  const program = serverProgram(folder, run);

  return {
    name: 'This computer',
    files,
    log,
    settled: async () => !program.isRunning() && (program.hasEnded() || await quiet()),
    async status() {
      const seen = await ping(address);
      return program.isRunning() ? program.status(seen) : startedElsewhere(seen);
    },
    async power(signal) {
      if (signal === 'start') return program.start();
      const late = new Promise(done => setTimeout(done, STOP_TIME, 'late').unref());
      const outcome = await Promise.race([program.stop(), late]);
      if (outcome === 'late') throw new Refused('STILL_STOPPING');
    },
    command: program.write,
    // Minecraft saves and exits by itself; closing the panel must not cut that short.
    async close() {
      if (program.isRunning()) await program.stop();
    },
  };
}

function startedElsewhere(seen) {
  return seen.state === 'online' ? { ...seen, elsewhere: true } : seen;
}

/** The server as a program that was started here, or was not. */
function serverProgram(folder, run) {
  let child = null;
  let isReady = false;
  let isStopping = false;
  let hasEnded = false;

  function running() {
    if (!child) throw new Refused('NOT_STARTED_HERE');
    return child;
  }

  async function start() {
    if (child) throw new Refused('ALREADY_ONLINE');
    const [command, ...words] = run;
    const started = spawn(command, words, { cwd: folder, stdio: ['pipe', 'ignore', 'ignore'], detached: true, windowsHide: true });
    child = started;
    isReady = false;
    isStopping = false;
    hasEnded = false;

    started.stdin.on('error', () => {});
    started.once('exit', () => {
      if (child !== started) return;
      child = null;
      hasEnded = true;
    });
    await new Promise((done, fail) => {
      started.once('spawn', done);
      started.once('error', () => {
        if (child === started) child = null;
        fail(new Refused('START_FAILED'));
      });
    });
  }

  /** Finished when the program is gone. */
  async function stop() {
    const stopped = running();
    const gone = new Promise(done => stopped.once('exit', done));
    await write('stop');
    isStopping = true;
    return gone;
  }

  function write(line) {
    return new Promise((done, fail) => {
      running().stdin.write(line + '\n', error => {
        if (error) fail(new Refused('CONSOLE_CLOSED'));
        else done();
      });
    });
  }

  /** seen: what the game itself answers. It says nothing yet while it starts, and may still answer while it stops. */
  function status(seen) {
    if (isStopping) return { state: 'stopping', players: null };
    if (seen.state !== 'online') return { state: isReady ? 'online' : 'starting', players: null };
    isReady = true;
    return seen;
  }

  return { start, stop, write, status, isRunning: () => Boolean(child), hasEnded: () => hasEnded };
}
