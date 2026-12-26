// Lists every script of the pages at the top of index.html, so a browser asks for all of them at once.
// Without the list it finds the files in rounds: it has to read one script before it knows the next.
//   node tools/early-files.mjs   write the list again, after adding, renaming or removing a script
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PAGES = new URL('../site/public/', import.meta.url);

const FIRST_SCRIPT = 'app.js';
const FIRST_SCRIPT_TAG = `  <script type="module" src="./${FIRST_SCRIPT}`;
const EARLY_LINE = /^ *<link rel="modulepreload"[^>]*>\n/gm;
const IMPORT = /^(?:import|export)\b[^'";(]*'(\.{1,2}\/[^'?]+\.js)/gm;
const LATER_IMPORT = /\bimport\('(\.{1,2}\/[^'?]+\.js)/g;

/** `html` with a new list. */
export async function listEarlyFiles(html, root = PAGES) {
  const withoutList = html.replace(EARLY_LINE, '');
  const [beforeScript, afterScript, ...more] = withoutList.split(FIRST_SCRIPT_TAG);
  if (afterScript === undefined || more.length) throw new Error(`index.html must start ${FIRST_SCRIPT} exactly once`);

  const files = await filesInLoadingOrder(root);
  const list = files.map(file => `  <link rel="modulepreload" href="./${file}">\n`).join('');
  return beforeScript + list + FIRST_SCRIPT_TAG + afterScript;
}

/** What the page needs to work comes first; what it loads afterwards, the scenery, comes last. */
async function filesInLoadingOrder(root) {
  const found = new Set([FIRST_SCRIPT]);
  const later = new Set();
  await follow(found);
  for (const file of later) found.add(file);
  await follow(found);
  found.delete(FIRST_SCRIPT);
  return [...found];

  // A Set also visits the files that are added while it is being read.
  async function follow(files) {
    for (const file of files) {
      const code = await readFile(new URL(file, root), 'utf8');
      for (const linked of linksOf(code, IMPORT, file)) files.add(linked);
      for (const linked of linksOf(code, LATER_IMPORT, file)) later.add(linked);
    }
  }
}

function linksOf(code, pattern, file) {
  return [...code.matchAll(pattern)].map(match => path.posix.join(path.posix.dirname(file), match[1]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = new URL('index.html', PAGES);
  await writeFile(page, await listEarlyFiles(await readFile(page, 'utf8')));
}
