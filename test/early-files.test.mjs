// The list of scripts at the top of index.html, which lets a browser ask for them all at once.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { listEarlyFiles } from '../tools/early-files.mjs';

const pages = new URL('../site/public/', import.meta.url);
const html = await readFile(new URL('index.html', pages), 'utf8');
const earlyFiles = [...html.matchAll(/<link rel="modulepreload" href="\.\/([^"]+)"/g)].map(match => match[1]);

test('every script is listed once, except app.js, which index.html starts itself, and the scenery', async () => {
  const names = await readdir(pages, { recursive: true });
  const scripts = names.map(name => name.replaceAll('\\', '/')).filter(name => name.endsWith('.js'));
  const isScenery = name => name === 'world.js' || name.startsWith('world/');
  assert.deepEqual([...earlyFiles].sort(), scripts.filter(name => name !== 'app.js' && !isScenery(name)).sort());
});

test('the list is current; if not, run node tools/early-files.mjs', async () => {
  assert.equal(await listEarlyFiles(html), html);
});

test('a page that does not start the panel is refused', async () => {
  await assert.rejects(listEarlyFiles('<html></html>'), /must start app\.js exactly once/);
});
