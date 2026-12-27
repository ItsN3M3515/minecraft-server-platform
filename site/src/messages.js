// One wording for the website and the bot.
export const ERRORS = Object.freeze({
  LOGIN_REQUIRED: 'Log in first.',
  NOT_ALLOWED: "Your rank can't do that.",
  PLAYERS_ONLINE: "People are playing. Your rank can't stop it now.",
  PLAYERS_UNKNOWN: "Player count unknown. Your rank can't stop it now.",
  CONFIRM_PLAYERS: 'People may be playing. Confirm a 60 second countdown.',
  ALREADY_ONLINE: 'The server is already online.',
  ALREADY_STARTING: 'The server is already starting.',
  NOT_RUNNING: "The server isn't running. Use Start.",
  STATUS_UNKNOWN: 'Server state unknown. Nothing was sent.',
  ACTION_IN_PROGRESS: 'Another start, stop or restart is still in progress.',
  TOO_MANY: 'Too many tries. Wait a few minutes.',
  INVALID_REQUEST: "That request isn't valid.",
  ID_REUSED: "That request isn't valid.",
  ROLE_NAME_TAKEN: 'A rank with that name already exists.',
  ROLE_IN_USE: 'People still have this rank.',
  OWNER_FIXED: "The owner's rank can't be changed here.",
  OWNER_DECIDES: 'Only the owner can change this.',
  HOST_ASLEEP: 'The host is asleep.',
  HOST_SILENT: "The host isn't answering. Nothing was sent.",
  HOST_UNSURE: 'The host stopped answering. Result unknown.',
  UPLOAD_LIMIT: 'File too large.',
  CONFIRM_REQUIRED: "Confirm it's you first.",
  WRONG_LOGIN: 'Wrong username or password.',
  WRONG_PASSWORD: 'Wrong password.',
  USERNAME_TAKEN: 'Someone already has that username.',
  CHECK_FAILED: "The robot check didn't pass. Try it again.",
  CHECK_DOWN: "The robot check isn't answering.",
  NO_PASSWORD: 'This account has no password. Use Discord.',
  LAST_LOGIN: 'Add a password first.',
  PLAYER_OFFLINE: 'That player is not online.',
  PLAYER_TAKEN: 'That player belongs to another account.',
  PLAYER_SET: 'Unlink your player first.',
  CODE_WRONG: 'Wrong code.',
  CODE_GONE: 'Code expired. Ask for a new one.',
  LOGIN_GONE: 'Login refused or expired.',
  PASSKEY_FAILED: 'Passkey not accepted.',
  PASSKEYS_FULL: 'Ten passkeys is the limit.',
  NOT_FOUND: 'Not found.',
  INTERNAL: 'Something went wrong on the site.',
});

/** Why an action failed. */
export const FAILURES = Object.freeze({
  CONSOLE_CLOSED: 'The console closed. Check the server.',
  HOST_ANSWER_UNREADABLE: 'The host gave an unreadable answer.',
  HOST_KEY_REFUSED: 'The host refused the API key.',
  HOST_NOT_FOUND: 'The host does not know this server or file.',
  HOST_RATE_LIMIT: 'Too many requests to the host. Wait a minute.',
  HOST_REFUSED: 'The host refused the request.',
  HOST_UNREACHABLE: 'The host did not answer.',
  NOT_STARTED_HERE: 'The server was started outside this website.',
  NOT_SUPPORTED: 'This connection cannot do that.',
  START_FAILED: 'The start command did not run.',
  STILL_STOPPING: 'The server is still stopping.',
  NO_ANSWER: 'The host never picked up the request, so nothing was done.',
  NO_CONFIRMATION: 'The host never confirmed the result.',
  PLAYERS_JOINED: 'Someone joined first, so the server was left running.',
  BUSY: 'The host is busy with another server task.',
  GENERATING: 'The map is being generated, so the server was left running.',
  NOT_RUNNING: "The server wasn't running.",
  STATUS_UNKNOWN: "The host couldn't read the server's state, so nothing was changed.",
  INTERRUPTED: 'The host restarted in the middle of this.',
  COMMAND_FAILED: 'The host tried, but the server did not respond as expected.',
  EXPIRED: 'The host got the request too late, so nothing was done.',
  NO_LONGER_ALLOWED: 'The permission was removed before the host picked this up.',
});

const VERB = { start: 'Start', stop: 'Stop', restart: 'Restart' };
const RUNNING = { start: 'Minecraft is starting.', stop: 'The server is stopping.', restart: 'The server is restarting.' };
const DONE = { start: 'The server is online.', stop: 'The server is stopped.', restart: 'The server restarted and is online.' };

/** One line on how an action is going. */
export function progress(action, isHostAwake) {
  if (!action) return null;
  const { kind, status } = action;
  if (status === 'failed') return `${VERB[kind]} failed. ${FAILURES[action.error] || FAILURES.COMMAND_FAILED}`;
  if (status === 'done') return DONE[kind];
  if (status === 'running') {
    const isCountdown = action.op.endsWith('-countdown');
    return isCountdown ? `${VERB[kind]} in 60 seconds. Players are warned.` : RUNNING[kind];
  }

  return kind === 'start' && !isHostAwake ? 'Waiting for the host.' : 'Sent to the host.';
}
