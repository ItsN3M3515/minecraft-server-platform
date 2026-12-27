// Reports what the server does and carries out the one action the website hands it.
// The website can only name an action (start, stop, restart); it never sends a command from here.
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { seal, unseal } from '../site/src/crypto.js';
import { Refused } from './hosts/errors.mjs';

/** What the public pages show, and which data request it comes from. */
const FACTS = { boards: 'leaderboard', mods: 'mods', rules: 'gamerules', settings: 'settings', skins: 'skins' };
const STATES = { online: 'online', starting: 'starting', stopping: 'online', offline: 'stopped' };
const COUNTDOWN = [60, 30, 10, 5];

export function startAgent({ host, execute, lock, key, post, log, every = host.every ?? 5000, factsEvery = host.factsEvery ?? 300000, step = 1000 }) {
  const signal = new AbortController(), seen = new Set();
  let action = null, running = null, whispered = null, facts = {}, factsAt = 0, gathering = false, last = { state: 'unknown', players: null }, called = false, turn = () => {};
  const wake = () => { called = true; turn(); };

  async function look() {
    try { last = await host.status(); } catch (error) { last = { state: 'unknown', players: null }; log('No answer from the server host:', error.code ?? error.message); }
    return last;
  }
  async function until(state, minutes) {
    for (const end = Date.now() + minutes * 60000; Date.now() < end; await wait(Math.min(every, 3 * step), null, { signal: signal.signal })) if ((await look()).state === state) return;
    throw new Refused('NO_CONFIRMATION');
  }
  async function countdown(word) {
    for (const [i, left] of COUNTDOWN.entries()) {
      await host.command(`say The server ${word} in ${left} seconds.`);
      await wait((left - (COUNTDOWN[i + 1] ?? 0)) * step, null, { signal: signal.signal });
    }
  }
  async function carryOut(op) {
    const now = await look();
    if (now.state === 'unknown') throw new Refused('STATUS_UNKNOWN');
    if (op !== 'start') {
      if (now.state !== 'online') throw new Refused('NOT_RUNNING');
      if (op.endsWith('-empty') && now.players === null) throw new Refused('STATUS_UNKNOWN');
      if (op.endsWith('-empty') && now.players.online > 0) throw new Refused('PLAYERS_JOINED');
      if (op.endsWith('-countdown')) await countdown(op.startsWith('stop') ? 'stops' : 'restarts');
      await host.power('stop');
      await until('offline', 5);
      if (op.startsWith('stop')) return;
    } else if (now.state !== 'offline') throw new Refused('ALREADY_ONLINE');
    await host.power('start');
    await until('online', 10);
  }
  function begin({ id, op, exp }) {
    seen.add(id);
    if (Date.now() > exp) { action = { id, phase: 'failed', error: 'EXPIRED' }; return; }
    action = { id, phase: 'running' };
    running = (lock.busy ? Promise.reject(new Refused('BUSY')) : lock.hold(op, () => carryOut(op))).then(() => ({ id, phase: 'done' }), error => {
      if (!(error instanceof Refused)) log('Action failed:', error.message);
      return { id, phase: 'failed', error: error instanceof Refused ? error.code : 'COMMAND_FAILED' };
    }).then(result => { action = result; running = null; factsAt = 0; wake(); });
  }
  async function gather() {
    gathering = true; factsAt = Date.now();
    for (const [name, op] of Object.entries(FACTS)) {
      const value = await execute({ op }).catch(error => ({ ok: false, error: error.message }));
      if (value?.ok) facts[name] = name === 'settings' ? value.properties : value;
    }
    gathering = false; wake();
  }
  async function whisper(w) {
    if (!/^\w{1,16}$/.test(w.player)) return { id: w.id, ok: false };
    return host.command(`tell ${w.player} Your code for the website: ${w.code}`).then(() => ({ id: w.id, ok: true }), () => ({ id: w.id, ok: false }));
  }
  async function report() {
    if (!running) await look();
    if (!gathering && Date.now() - factsAt > factsEvery) void gather();
    const n = randomBytes(16).toString('hex'), sent = facts, told = action; facts = {};
    const p = last.players;
    const value = { n, ts: Math.floor(Date.now() / 1000), state: STATES[last.state] ?? 'unknown', players: p && { online: p.online, max: p.max ?? p.online, names: p.names },
      ...(told ? { action: told } : {}), ...(whispered ? { whispered } : {}), ...(Object.keys(sent).length ? { facts: sent } : {}) };
    let answer;
    try {
      answer = await unseal(key, 'HOST-REPLY', await post(await seal(key, 'HOST', value)));
      if (answer?.n !== n) throw new Error('The website gave an unexpected answer');
    } catch (error) { facts = { ...sent, ...facts }; throw error; }
    if (told && told.phase !== 'running' && action === told) action = null;
    whispered = answer.whisper ? await whisper(answer.whisper) : null;
    if (answer.action && !seen.has(answer.action.id) && !running) { begin(answer.action); return true; }
    return Boolean(running || whispered || action);
  }
  const loop = (async () => {
    while (!signal.signal.aborted) {
      called = false;
      const soon = await report().catch(error => { log('Report failed:', error.message); return false; });
      if (!called) await Promise.race([wait(soon ? Math.min(every, 2 * step) : every, null, { signal: signal.signal }).catch(() => {}), new Promise(ok => { turn = ok; })]);
    }
  })();
  // An action on the page should not wait for the next turn.
  return { nudge: wake, stop: async () => { signal.abort(); await loop; await running; } };
}
