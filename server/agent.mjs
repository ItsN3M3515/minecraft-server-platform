// Reports what the server does and carries out the one action the website hands it.
// The website can only name an action (start, stop, restart); it never sends a command from here.
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { seal, unseal } from '../site/src/crypto.js';
import { createActions } from './agent-actions.mjs';
import { createFacts } from './agent-facts.mjs';

const STATES = { online: 'online', starting: 'starting', stopping: 'online', offline: 'stopped' };
const NOTHING_KNOWN = { state: 'unknown', players: null };
const FIVE_SECONDS = 5000, FIVE_MINUTES = 300_000;

/** post: sends one sealed report to the website and gives its sealed answer. */
export function startAgent({ host, execute, lock, key, post, log, every = host.every ?? FIVE_SECONDS, factsEvery = host.factsEvery ?? FIVE_MINUTES, step = 1000 }) {
  const stopping = new AbortController();
  const pause = createPause(stopping.signal);
  const facts = createFacts({ execute, every: factsEvery, onGathered: pause.end });
  const actions = createActions({ host, lock, look, log, every, step, signal: stopping.signal, onFinished });
  let lastSeen = NOTHING_KNOWN;
  let whispered = null;

  const loop = reportUntilStopped();
  return {
    // An action on the page should not wait for the next turn.
    nudge: pause.end,
    async stop() {
      stopping.abort();
      await loop;
      await actions.finished();
    },
  };

  async function reportUntilStopped() {
    while (!stopping.signal.aborted) {
      pause.prepare();
      const isBusy = await report().catch(error => {
        log('Report failed:', error.message);
        return false;
      });
      await pause.wait(isBusy ? Math.min(every, 2 * step) : every);
    }
  }

  /** Answers whether something is going on, so that the next report should come soon. */
  async function report() {
    if (!actions.isRunning()) await look();
    facts.gatherIfOld();

    const news = facts.take();
    const action = actions.current();
    const answer = await send({ action, news }).catch(error => {
      facts.giveBack(news);
      throw error;
    });

    actions.wasReported(action);
    whispered = answer.whisper ? await whisper(answer.whisper) : null;
    if (answer.action && actions.isNew(answer.action)) {
      actions.begin(answer.action);
      return true;
    }
    return Boolean(actions.isRunning() || whispered || actions.current());
  }

  async function look() {
    try {
      lastSeen = await host.status();
    } catch (error) {
      lastSeen = NOTHING_KNOWN;
      log('No answer from the server host:', error.code ?? error.message);
    }
    return lastSeen;
  }

  async function send({ action, news }) {
    const { state, players } = lastSeen;
    const number = randomBytes(16).toString('hex');
    const message = {
      n: number,
      ts: Math.floor(Date.now() / 1000),
      state: STATES[state] ?? 'unknown',
      players: players && { online: players.online, max: players.max ?? players.online, names: players.names },
    };
    if (action) message.action = action;
    if (whispered) message.whispered = whispered;
    if (Object.keys(news).length) message.facts = news;

    const answer = await unseal(key, 'HOST-REPLY', await post(await seal(key, 'HOST', message)));
    if (answer?.n !== number) throw new Error('The website gave an unexpected answer');
    return answer;
  }

  /** Tells one player, inside the game, the code that proves the name is theirs. */
  async function whisper({ id, player, code }) {
    const isPlayerName = /^\w{1,16}$/.test(player);
    if (!isPlayerName) return { id, ok: false };
    try {
      await host.command(`tell ${player} Your code for the website: ${code}`);
      return { id, ok: true };
    } catch {
      return { id, ok: false };
    }
  }

  function onFinished() {
    facts.areOld();
    pause.end();
  }
}

/** The time between two reports. It can be ended early, also before it begins. */
function createPause(signal) {
  let wasEnded = false;
  let endNow = () => {};

  return {
    prepare() {
      wasEnded = false;
    },
    end() {
      wasEnded = true;
      endNow();
    },
    async wait(milliseconds) {
      if (wasEnded) return;
      await Promise.race([
        wait(milliseconds, null, { signal }).catch(() => {}),
        new Promise(resolve => { endNow = resolve; }),
      ]);
    },
  };
}
