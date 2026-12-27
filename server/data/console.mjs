// The Console page: the server's log and the commands typed into it.
import { Refused } from '../hosts/errors.mjs';
import { redact } from './names.mjs';

const FIRST_BYTES = 98304;
const FIRST_LINES = 400;
const NEWLINE = 10;
/** The website has its own buttons for these, which wait and check. */
const SERVER_CONTROL = /^(?:minecraft:)?(?:stop|restart)$/i;

export function consolePages(server) {
  return {
    console: request => readConsole(server, request),
    command: request => sendCommand(server, request),
  };
}

/** since: the cursor of the last answer. Only what came after it is sent. */
async function readConsole(server, { since }) {
  const running = await server.running();
  const log = await server.host.log();
  if (!log) return { lines: server.host.lines().map(redact), cursor: null, reset: true, running };

  const { from, reset } = startOf(log, since);
  const data = log.data.subarray(from - log.start);
  const shown = reset ? data : wholeLines(data);
  const lines = redact(shown.toString('utf8')).split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();

  return {
    lines: reset ? firstLines(lines, from) : lines,
    cursor: `${log.id}-${from + shown.length}`,
    reset,
    running,
  };
}

/** A cursor that does not fit this log starts the console anew, near the log's end. */
function startOf(log, since) {
  const [id, at] = (since ?? '').split('-');
  const end = log.start + log.data.length;
  const fits = id === log.id && Number(at) >= log.start && Number(at) <= end;
  return fits ? { from: Number(at), reset: false } : { from: Math.max(log.start, end - FIRST_BYTES), reset: true };
}

/** The unfinished line at the end comes next time. */
function wholeLines(data) {
  return data.subarray(0, data.lastIndexOf(NEWLINE) + 1);
}

/** Read from the middle of the log, the first line is only a piece of one. */
function firstLines(lines, from) {
  return lines.slice(from > 0 ? 1 : 0).slice(-FIRST_LINES);
}

async function sendCommand(server, { text }) {
  const command = text.trim().replace(/^\/+/, '').trim();
  if (!command) throw new Refused('INVALID_COMMAND');
  if (SERVER_CONTROL.test(command.split(/\s+/)[0])) throw new Refused('USE_SERVER_CONTROLS');
  if (await server.state() !== 'online') throw new Refused('SERVER_STOPPED');

  const reply = await server.host.command(command);
  const hasReply = typeof reply === 'string' && reply;
  return { sent: true, ...(hasReply ? { reply: redact(reply) } : {}) };
}
