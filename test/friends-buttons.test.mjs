// A friend's start, stop and restart buttons: a refusal is said, then cleared.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replaceGlobals } from './globals.mjs';

const TIME_A_REFUSAL_IS_SHOWN = 15000;

test("a friend's refused power action is said, then cleared", async t => {
  const now = Date.now();
  const state = {
    ok: true,
    now,
    me: { name: 'SampleFriend', csrf: 'x', permissions: ['server.start'] },
    server: { state: 'stopped', heard: now },
    action: null,
  };
  const refusal = { ok: false, error: 'BUSY', message: 'Another action is running.' };
  replaceGlobals(t, {
    document: { documentElement: { dataset: { site: 'friends' } }, activeElement: null, hidden: false },
    location: { search: '', hash: '' },
    fetch: async address => address.includes('/api/state')
      ? Response.json(state)
      : Response.json(refusal, { status: 409 }),
  });
  // The file looks at the page while it loads, so it is loaded after the pretend page is there.
  const { createFriends } = await import('../site/public/friends.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });

  let redraws = 0;
  const friends = createFriends({ example: false, onChange: () => { redraws++; } });
  await friends.refresh();
  await friends.controls.request('start', { id: 'stopped', online: null });
  assert.ok(friends.controls.failure(), 'the refusal has a text to show');
  assert.equal(friends.controls.mode(), 'ready');

  const before = redraws;
  t.mock.timers.tick(TIME_A_REFUSAL_IS_SHOWN);
  assert.equal(friends.controls.failure(), null);
  assert.equal(redraws, before + 1, 'the page redraws when the text ends');
});

test('the bar with the buttons shows the refusal', () => {
  const launchbar = readFileSync(new URL('../site/public/app/launchbar.js', import.meta.url), 'utf8');
  assert.match(launchbar, /if \(friends && controls\.failure\(\)\) return \['warn', controls\.failure\(\)\]/);
});
