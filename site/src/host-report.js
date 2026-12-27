// The host's regular report: what the server does, what it may publish, and how an action is going.
// The answer carries the next action or whisper. The site never calls the host for this; it only answers.
import { seal, unseal } from './crypto.js';
import { Refused, invalidRequest } from './refused.js';
import { isObject } from './input.js';
import { readText } from './requests.js';
import { HEADERS } from './responses.js';
import { writeFact } from './facts.js';
import { cleanStatus, CLEAN } from './published.js';
import { hostAction } from './host-actions.js';
import { nextWhisper } from './players.js';

const CLOCK_DIFFERENCE = 2 * 60000;
const REPORT_BYTES = 1 << 20;
const STATUS_REWRITTEN_AFTER = 25000;

export async function hostReport({ request, env, now }) {
  const { value, answer } = await openMessage(request, env, now);
  const status = cleanStatus(value);
  if (!status) throw invalidRequest();
  const observed = Math.min(now, value.ts * 1000);
  await writeFact(env, 'status', status, observed, now, STATUS_REWRITTEN_AFTER);
  const kept = await keepFacts(env, now, value.facts, observed);

  // What this database holds now, so the host resends at once after a reset or a restore.
  const { results } = await env.DB.prepare('SELECT key FROM facts').all();
  return answer({
    kept,
    held: results.map(row => row.key),
    action: await hostAction(env, now, value.action, status.state),
    whisper: await nextWhisper(env, now, value.whispered),
  });
}

/** Gives the names of the facts that passed the filter. */
async function keepFacts(env, now, sent, observed) {
  const kept = [];
  if (!isObject(sent)) return kept;
  for (const key of Object.keys(CLEAN)) {
    const fact = Object.hasOwn(sent, key) ? CLEAN[key](sent[key]) : null;
    if (!fact) continue;
    await writeFact(env, key, fact, observed, now);
    kept.push(key);
  }
  return kept;
}

async function openMessage(request, env, now) {
  const value = await unseal(env.HOST_KEY, 'HOST', await readText(request, REPORT_BYTES));
  const hasNonce = /^[0-9a-f]{32}$/.test(String(value?.n));
  const isRecent = Number.isInteger(value?.ts) && Math.abs(now - value.ts * 1000) <= CLOCK_DIFFERENCE;
  if (!hasNonce || !isRecent) throw new Refused('NOT_ALLOWED', 403);

  // The nonce comes back inside the signed answer, so an old answer can't be replayed to the host.
  const answer = async reply => new Response(await seal(env.HOST_KEY, 'HOST-REPLY', { n: value.n, ...reply }), { headers: { ...HEADERS, 'content-type': 'text/plain' } });
  return { value, answer };
}
