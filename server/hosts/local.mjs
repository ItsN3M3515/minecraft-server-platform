import { spawn } from 'node:child_process';
import { Refused } from './errors.mjs';
import { folderFiles } from './folder.mjs';
import { ping } from './ping.mjs';

/** A server on this machine that the panel starts itself, for example ["java", "-jar", "server.jar", "nogui"]. */
export function local({ folder, run, address = '127.0.0.1:25565' }) {
  if (!Array.isArray(run) || !run.length || run.some(part => typeof part !== 'string')) throw new Error('local needs "run", a list such as ["java", "-jar", "server.jar", "nogui"]');
  const { files, log, quiet } = folderFiles(folder);
  let child = null, ready = false, stopping = false, ended = false;
  const mine = () => { if (!child) throw new Refused('NOT_STARTED_HERE'); return child; };
  const write = line => new Promise((done, fail) => mine().stdin.write(line + '\n', error => error ? fail(new Refused('CONSOLE_CLOSED')) : done()));

  async function start() {
    if (child) throw new Refused('ALREADY_ONLINE');
    const started = spawn(run[0], run.slice(1), { cwd: folder, stdio: ['pipe', 'ignore', 'ignore'], detached: true, windowsHide: true });
    child = started; ready = stopping = ended = false;
    started.stdin.on('error', () => {});
    started.once('exit', () => { if (child === started) { child = null; ended = true; } });
    await new Promise((done, fail) => {
      started.once('spawn', done);
      started.once('error', () => { if (child === started) child = null; fail(new Refused('START_FAILED')); });
    });
  }
  async function stop() {
    const running = mine();
    const gone = new Promise(done => running.once('exit', done));
    await write('stop');
    stopping = true;
    return gone;
  }
  return {
    name: 'This computer', files, log,
    settled: async () => !child && (ended || await quiet()),
    async status() {
      const seen = await ping(address);
      if (!child) return seen.state === 'online' ? { ...seen, elsewhere: true } : seen;
      if (stopping) return { state: 'stopping', players: null };
      if (seen.state === 'online') { ready = true; return seen; }
      return { state: ready ? 'online' : 'starting', players: null };
    },
    async power(signal) {
      if (signal === 'start') return start();
      const gone = await Promise.race([stop(), new Promise(done => setTimeout(done, 120_000, 'late').unref())]);
      if (gone === 'late') throw new Refused('STILL_STOPPING');
    },
    command: write,
    // Minecraft saves and exits by itself; closing the panel must not cut that short.
    async close() { if (child) await stop(); },
  };
}
