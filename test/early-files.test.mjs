// The list of scripts at the top of index.html, which lets a browser ask for all of them at once.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { listEarlyFiles } from '../tools/early-files.mjs';

const pages = new URL('../site/public/', import.meta.url);
const html = await readFile(new URL('index.html', pages), 'utf8');
const earlyFiles = [...html.matchAll(/<link rel="modulepreload" href="\.\/([^"]+)"/g)].map(match => match[1]);

test('every script of the pages is listed once, except the one that index.html starts itself', async () => {
  const names = await readdir(pages, { recursive: true });
  const scripts = names.map(name => name.replaceAll('\\', '/')).filter(name => name.endsWith('.js'));
  assert.deepEqual([...earlyFiles].sort(), scripts.filter(name => name !== 'app.js').sort());
});

test('the scenery is listed after everything the page needs to work', () => {
  const firstOfScenery = earlyFiles.indexOf('world.js');
  assert.ok(firstOfScenery > earlyFiles.indexOf('app/state.js'));
  assert.ok(earlyFiles.slice(firstOfScenery).every(name => name.startsWith('world')));
});

test('the list is current; if not, run node tools/early-files.mjs', async () => {
  assert.equal(await listEarlyFiles(html), html);
});

test('a page that does not start the panel is refused', async () => {
  await assert.rejects(listEarlyFiles('<html></html>'), /must start app\.js exactly once/);
});
