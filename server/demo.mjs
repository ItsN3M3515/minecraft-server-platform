// npm run demo: the whole website with a made-up server. Everything is in memory.
import { createHostData } from '../site/entrance/demo-data.mjs';
import { startApp } from './app.mjs';
import { DEFAULT_PORT, connect } from './config.mjs';
import { openDB } from './db.mjs';
import { setOwner } from './owner.mjs';
import { newKeys } from './site-keys.mjs';

const LOGIN = { username: 'demo', password: 'demo-password' };
const CONFIG = { name: 'Example server', listen: '127.0.0.1', origin: null, join: 'play.example.com', map: null, discord: null, turnstile: null };

export async function startDemo({ port = DEFAULT_PORT, starts, step } = {}) {
  const keys = newKeys();
  const db = openDB();
  await setOwner(db, keys.pepper, LOGIN);
  await approveEveryDevice(db);

  const host = connect({ host: 'demo', starts });
  const minecraft = async () => (await host.status()).state === 'offline' ? 'stopped' : 'running';
  const { execute, stream, readStatus } = createHostData({ minecraft });
  const data = { execute, stream, readStatus, about: () => ({ world: 'Survival', loader: 'Fabric' }) };

  const app = await startApp({ config: { ...CONFIG, port }, keys, db, host, data, step });
  return { ...app, login: LOGIN, db };
}

/** Everybody uses the same login here, so a new device does not wait for approval. */
async function approveEveryDevice(db) {
  await db.prepare('CREATE TRIGGER open_door AFTER INSERT ON checks BEGIN UPDATE checks SET approved = 1 WHERE id = new.id; END').run();
}
