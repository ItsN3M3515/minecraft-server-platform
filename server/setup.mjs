// npm run setup: the whole setup as questions in the terminal, for a computer without a browser.
import path from 'node:path';
import { serverFrom, settingsFrom } from './choices.mjs';
import { HOME, loadIfSaved } from './config.mjs';
import { openSiteDB } from './db.mjs';
import { askOwner } from './owner-commands.mjs';
import { hasOwner } from './owner.mjs';
import { save } from './private-files.mjs';
import { askServer } from './server-questions.mjs';
import { openTerminal } from './terminal.mjs';
import { tryServer } from './try-server.mjs';
import { Wrong } from './wrong.mjs';

export async function setup({ home = HOME } = {}) {
  const old = await loadIfSaved(home);
  const terminal = openTerminal();
  try {
    await askEverything(terminal, home, old);
  } finally {
    terminal.close();
  }
}

async function askEverything(terminal, home, old) {
  if (old && !await terminal.agrees('Settings exist. Replace the server in them?')) return;
  const name = await terminal.ask('Name of the server', { standard: old?.name, ok: isName });
  const server = await serverFrom(await askServer(terminal));
  const config = settingsFrom(server, { name, join: old?.join, origin: old?.origin }, old);

  const works = await showServerState(server);
  if (!works && !await terminal.agrees('Save anyway?')) return;
  await save(path.join(home, 'config.json'), config);
  console.log(`Saved in ${home}`);

  if (!await hasOwner(openSiteDB(home))) await askOwner(terminal, home);
  console.log('\nStart the website with: npm start');
}

function isName(answer) {
  return answer.length > 0 && answer.length <= 40;
}

/** Answers whether the server could be reached. */
async function showServerState(server) {
  process.stdout.write('\nAsking the server… ');
  try {
    const { state } = await tryServer(server);
    console.log(state);
    return true;
  } catch (error) {
    if (!(error instanceof Wrong)) throw error;
    console.log(error.message);
    return false;
  }
}
