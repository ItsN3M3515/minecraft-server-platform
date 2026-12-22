// npm run demo: the whole website with a made-up server. Everything is in memory.
import { connect, temporaryKeys } from './config.mjs';
import { openDB } from './db.mjs';
import { setOwner } from './owner.mjs';
import { startApp } from './app.mjs';
import { createHostData } from '../site/entrance/demo-data.mjs';

export async function startDemo({ port = 8790, starts, step } = {}) {
  const keys = temporaryKeys(), db = openDB(), host = connect({ host: 'demo', starts });
  const made = createHostData({ minecraft: async () => (await host.status()).state === 'offline' ? 'stopped' : 'running' });
  const login = { username: 'demo', password: 'demo-password' };
  await setOwner(db, keys.pepper, login);
  // Everybody uses the same login here, so a new device does not wait for approval.
  await db.prepare('CREATE TRIGGER open_door AFTER INSERT ON checks BEGIN UPDATE checks SET approved = 1 WHERE id = new.id; END').run();
  const app = await startApp({ keys, db, host, step, config: { name: 'Example server', listen: '127.0.0.1', port, origin: null, join: 'play.example.com', map: null, discord: null, turnstile: null },
    data: { execute: made.execute, stream: made.stream, readStatus: made.readStatus, about: () => ({ world: 'Survival', loader: 'Fabric' }) } });
  return { ...app, login, db };
}
