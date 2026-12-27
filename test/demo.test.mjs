// The demo: it starts, and its console sends every line once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startDemo } from '../server/demo.mjs';
import { createHostData } from '../site/entrance/demo-data.mjs';

test('the demo starts and answers', async t => {
  const demo = await startDemo({ port: 0 });
  t.after(() => demo.close());
  assert.equal((await fetch(`http://127.0.0.1:${demo.port}/`)).status, 200);
});

test('the demo console sends every line once', async () => {
  const { execute } = createHostData({ minecraft: async () => 'running' });
  const first = await execute({ op: 'console' });
  assert.equal(first.reset, true);
  assert.ok(first.lines.length);

  const idle = await execute({ op: 'console', since: first.cursor });
  assert.equal(idle.reset, false);
  assert.deepEqual(idle.lines, []);

  await execute({ op: 'command', text: 'list' });
  const next = await execute({ op: 'console', since: idle.cursor });
  assert.equal(next.lines.length, 1);
  assert.match(next.lines[0], /list/);
});

test('the demo console starts again after a place it does not know', async () => {
  const { execute } = createHostData({ minecraft: async () => 'running' });
  assert.equal((await execute({ op: 'console', since: '1-9999' })).reset, true);
});
