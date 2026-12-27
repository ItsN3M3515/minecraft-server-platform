// The agent: what it reports to the website, and what it does when an answer is wrong.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startAgent } from '../server/agent.mjs';
import { createLock } from '../server/lock.mjs';
import { seal, unseal } from '../site/src/crypto.js';

const KEY = 'ab'.repeat(32);
const MODS = { ok: true, mods: ['Sodium'] };

test('facts are sent again after an answer that belongs to another report', async t => {
  const reportedMods = [];
  let agent;
  const sentAgain = new Promise(resolve => {
    agent = startAgent({
      host: { status: async () => ({ state: 'online', players: null }) },
      execute: async ({ op }) => (op === 'mods' ? MODS : { ok: false }),
      lock: createLock(),
      key: KEY,
      every: 5,
      log() {},
      async post(sealed) {
        const report = await unseal(KEY, 'HOST', sealed);
        if (report.facts) reportedMods.push(report.facts.mods);
        if (reportedMods.length === 2) resolve();
        const isFirstTime = report.facts && reportedMods.length === 1;
        return seal(KEY, 'HOST-REPLY', { n: isFirstTime ? 'another report' : report.n });
      },
    });
  });
  t.after(() => agent.stop());

  const outcome = await Promise.race([sentAgain, new Promise(resolve => setTimeout(resolve, 2000, 'not sent again'))]);

  assert.equal(outcome, undefined);
  assert.deepEqual(reportedMods, [MODS, MODS]);
});
