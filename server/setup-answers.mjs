// What the setup page asks this program: what is known, what is found, and to save the answers.
import path from 'node:path';
import { isUsername } from '../site/src/input.js';
import { serverFrom, settingsFrom } from './choices.mjs';
import { memoryChoices, usualMemory } from './find.mjs';
import { serversOf } from './hosted-servers.mjs';
import { SHORTEST_PASSWORD, setOwner } from './owner.mjs';
import { save } from './private-files.mjs';
import { siteKeys } from './site-keys.mjs';
import { explain, tryServer } from './try-server.mjs';
import { Wrong } from './wrong.mjs';

/** old: the settings in use, or null. owned: there is an owner already. port: () => where the setup listens. */
export function setupAnswers({ home, db, old, owned, find, port }) {
  return {
    'GET /setup/state': async () => ({
      owned,
      windows: process.platform === 'win32',
      memory: { choices: memoryChoices(), usual: usualMemory() },
      settings: old && withoutSecrets(old),
    }),
    'GET /setup/found': async () => ({ servers: await find() }),
    'POST /setup/servers': async answers => ({ servers: await serversForKey(answers, old) }),
    'POST /setup/save': saveAnswers,
  };

  async function saveAnswers(answers) {
    if (!owned) checkOwner(answers);
    const server = await serverFrom(answers, old?.server);
    // The website continues at the address where the setup is now.
    const config = settingsFrom(server, { ...answers, port: port() }, old);
    const seen = await tryUnlessSkipped(server, answers.anyway === true);

    const { pepper } = await siteKeys(home);
    await save(path.join(home, 'config.json'), config);
    if (!owned) await setOwner(db, pepper, { username: answers.username, password: answers.password2 });
    return { saved: true, elsewhere: seen?.elsewhere === true };
  }
}

/** Saved keys stay here; the page only learns that there is one. */
function withoutSecrets({ name, join, origin, server }) {
  const { key, password, run, ...shown } = server;
  if (run) shown.run = asLine(run);
  return { name, join, origin, saved: Boolean(key || password), server: shown };
}

function asLine(command) {
  return command.map(word => /\s/.test(word) ? `"${word}"` : word).join(' ');
}

async function serversForKey(answers, old) {
  const notChosenYet = 'x';
  const access = await serverFrom({ ...answers, server: notChosenYet }, old?.server);
  try {
    return await serversOf(access);
  } catch (error) {
    throw explain(error, access.host);
  }
}

function checkOwner({ username, password2 }) {
  if (!isUsername(username)) throw new Wrong('username', '3 to 20 letters, numbers or _');
  const isLongEnough = typeof password2 === 'string' && password2.length >= SHORTEST_PASSWORD;
  if (!isLongEnough) throw new Wrong('password2', 'At least 12 characters.');
}

/** A server that does not answer can be saved anyway. A wrong answer to a question cannot. */
async function tryUnlessSkipped(server, saveAnyway) {
  try {
    return await tryServer(server);
  } catch (error) {
    const skippable = !error.field;
    if (saveAnyway && skippable) return null;
    throw Object.assign(error, { skippable });
  }
}
