// Starts the website for the real server, with the settings saved in the private folder.
import path from 'node:path';
import { startApp } from './app.mjs';
import { HOME, connect, loadIfSaved } from './config.mjs';
import { createData } from './data/index.mjs';
import { openSiteDB } from './db.mjs';
import { createLock } from './lock.mjs';
import { hasOwner } from './owner.mjs';
import { siteKeys } from './site-keys.mjs';

export async function startReal({ home = HOME, log = console.error, step, every } = {}) {
  const config = await loadIfSaved(home);
  if (!config) throw new Error('Nothing is set up yet. Run: npm run setup');
  const db = openSiteDB(home);
  if (!await hasOwner(db)) throw new Error('There is no owner yet. Run: npm run password');

  const host = connect(config.server);
  const lock = createLock();
  const data = createData({ host, lock, folder: path.join(home, 'backups'), keep: config.backups.keep, log });
  // The site is up even while the server's host is not; the names follow when it answers.
  void data.learn().catch(() => {});
  const app = await startApp({ config, keys: await siteKeys(home), db, host, data, lock, log, step, every });
  // Only now: another website with the same folder would already have stopped this one at the port.
  await data.tidy().catch(error => log('Tidying the backups failed:', error.code ?? error.message));

  return {
    ...app,
    db,
    address: config.origin ?? `http://${config.listen === '::1' ? '[::1]' : config.listen}:${app.port}/`,
    async close() {
      await data.close();
      await app.close();
      db.close();
    },
  };
}
