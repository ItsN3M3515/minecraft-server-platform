// What the start files do: set up when needed, then start and show the website.
import { spawn } from 'node:child_process';
import { HOME, loadIfSaved } from './config.mjs';
import { openSiteDB } from './db.mjs';
import { hasOwner } from './owner.mjs';
import { startReal } from './start.mjs';
import { startWizard } from './wizard.mjs';

const OPENERS = { win32: ['rundll32', 'url.dll,FileProtocolHandler'], darwin: ['open'] };
const OTHER_OPENER = ['xdg-open'];

/** again: go through the setup also when there are settings. Answers null when the website already runs. */
export async function go({ home = HOME, again = false, open = openPage, say = console.log, onApp = () => {} } = {}) {
  const old = await loadIfSaved(home);
  if (old && await isRunning(old.port)) {
    if (again) throw new Error('The website is running. Close its window first, then change the settings.');
    say('The website is already running.');
    open(`http://127.0.0.1:${old.port}/`);
    return null;
  }

  const needsSetup = again || !old || !await isOwned(home);
  if (needsSetup) await setUpInBrowser({ home, old, open, say, onApp });
  const app = await startReal({ home });
  onApp(app);
  return { ...app, here: `http://127.0.0.1:${app.port}/`, setUp: needsSetup };
}

/** Is it this website that already answers there? */
async function isRunning(port) {
  try {
    const answer = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(3000) });
    const state = await answer.json();
    return typeof state?.server?.state === 'string';
  } catch {
    return false;
  }
}

async function isOwned(home) {
  const db = openSiteDB(home);
  try {
    return await hasOwner(db);
  } finally {
    db.close();
  }
}

async function setUpInBrowser({ home, old, open, say, onApp }) {
  const wizard = await startWizard({ home, old });
  onApp(wizard);
  say(`Setup: ${wizard.address}`);
  open(wizard.address);
  await wizard.done;
  await wizard.close();
}

/** Opens a page in the usual browser. When that fails, the address in the window is still there. */
export function openPage(url) {
  if (process.env.PANEL_NO_BROWSER) return;
  const [command, ...args] = OPENERS[process.platform] ?? OTHER_OPENER;
  const child = spawn(command, [...args, url], { stdio: 'ignore', detached: true });
  child.on('error', () => {});
  child.unref();
}
