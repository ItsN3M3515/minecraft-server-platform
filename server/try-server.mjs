// Asks the Minecraft server itself whether the answers of a setup are right.
import { connect } from './config.mjs';
import { Wrong } from './wrong.mjs';

const PROBLEMS = {
  HOST_KEY_REFUSED: ['key', 'The key or password was refused.'],
  HOST_NOT_FOUND: ['server', 'That server was not found.'],
  HOST_UNREACHABLE: [null, 'No answer from that address.'],
  HOST_RATE_LIMIT: [null, 'The host asks to wait. Try again in a minute.'],
};
const UNREADABLE = [null, 'The host gave an answer that could not be read.'];

/** Answers its state, or throws what is wrong. */
export async function tryServer(server) {
  const host = open(server);
  try {
    const { state, elsewhere } = await host.status();
    // The game's own answer needs no password, so RCON is asked too.
    if (server.host === 'rcon' && state === 'online') await host.quiet('list');
    if (state === 'unknown') throw new Wrong(null, 'The server gave no clear answer.');
    return { state, elsewhere: elsewhere === true };
  } catch (error) {
    throw error instanceof Wrong ? error : explain(error, server.host);
  }
}

function open(server) {
  try {
    return connect(server);
  } catch (error) {
    throw new Wrong(null, error.message);
  }
}

/** A refusal of the host, in words for the person who answers the questions. */
export function explain(error, host) {
  const [field, message] = PROBLEMS[error?.code] ?? UNREADABLE;
  const isRconPassword = host === 'rcon' && field === 'key';
  return new Wrong(isRconPassword ? 'password' : field, message);
}
