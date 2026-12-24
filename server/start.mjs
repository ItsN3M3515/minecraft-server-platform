import path from 'node:path';
import { HOME, connect, keys, load } from './config.mjs';
import { startApp } from './app.mjs';
import { createData } from './data/index.mjs';
import { openDB } from './db.mjs';
import { createLock } from './lock.mjs';

export async function startReal({ home = HOME, log = console.error, step, every } = {}) {
  const config = await load(home).catch(error => { throw error.code === 'ENOENT' ? new Error('Nothing is set up yet. Run: npm run setup') : error; });
  const db = openDB(path.join(home, 'site.db'));
  if (!await db.prepare('SELECT person FROM owner').first()) throw new Error('There is no owner yet. Run: npm run password');
  const host = connect(config.server), lock = createLock();
  const data = createData({ host, lock, folder: path.join(home, 'backups'), keep: config.backups.keep, log });
  // The site is up even while the server's host is not; the names follow when it answers.
  void data.learn().catch(() => {});
  const app = await startApp({ config, keys: await keys(home), db, host, data, lock, log, step, every });
  // Only now: another website with the same folder would already have stopped this one at the port.
  await data.tidy().catch(error => log('Tidying the backups failed:', error.code ?? error.message));
  return { ...app, db, async close() { await data.close(); await app.close(); db.close(); }, address: config.origin ?? `http://${config.listen === '::1' ? '[::1]' : config.listen}:${app.port}/` };
}
