// The console page: the server's log as it grows, and a box to send commands.
import { sprite } from '../pixel.js';
import { createConsoleHelp } from './console-help.js';
import { esc } from './format.js';
import { refusal } from './messages.js';
import { disabledUnless, failure, heading, noticeNote } from './parts.js';
import { errorOf } from './reading.js';
import { isNearTheEnd } from './screen.js';

const LINES_KEPT = 600;
const READ_AGAIN_MS = { owner: { visible: 2500, hidden: 8000 }, friends: { visible: 5000, hidden: 30000 } };
const READ_AFTER_COMMAND_MS = 400;

/** `playerNames`, `onlineNames` and `rules` feed the guesses; `reopen` opens this page from the start. */
export function createConsole({ connection, screen, playerNames, onlineNames, rules, reopen }) {
  const state = { lines: [], cursor: null, running: null, error: null, notice: null };
  const help = createConsoleHelp({ connection, screen, playerNames, onlineNames, rules });
  let timer = null;
  let lastReading = 0;   // a newer reading, or leaving the page, makes the older answer useless

  function view() {
    if (state.error && !state.lines.length) return failure(state.error, 'console-retry');

    const log = state.lines.length ? state.lines.map(lineRow).join('') : '<p>No log lines yet.</p>';
    return `<section class="panel console-panel">${heading('Server console', statusTag())}
      <div class="console-output" id="console-log" role="log" aria-live="polite" aria-label="Server console">${log}</div>
      ${commandForm()}
      <div id="console-hint" class="console-hint" aria-live="polite"></div>
      <div id="console-note">${noticeNote(state.notice)}</div></section>`;
  }

  function commandForm() {
    const canSend = connection.can('console.use');
    const off = disabledUnless(canSend);
    const placeholder = canSend ? 'Minecraft command · Tab takes the grey guess' : connection.readOnlyReason();
    return [
      '<form class="console-input" id="console-form" autocomplete="off"><span>/</span>',
      '<label class="visually-hidden" for="console-command">Minecraft console command</label>',
      '<span class="ghost-wrap">',
      `<input id="console-command" maxlength="256" spellcheck="false" placeholder="${placeholder}"`,
      ` aria-describedby="console-hint" ${off}>`,
      '<span class="console-ghost" id="console-ghost" aria-hidden="true"></span></span>',
      `<button class="mc-button" ${off}>Send ${sprite('arrow')}</button></form>`,
    ].join('');
  }

  function statusTag() {
    return connection.tag(statusText().toUpperCase());
  }

  function statusText() {
    if (state.error && state.lines.length) return 'No answer · last log';
    if (state.running === null) return 'Reading…';
    return state.running ? 'Server on · live' : 'Server off · last log';
  }

  function open() {
    help.reset();
    readNewLines();
  }

  function close() {
    lastReading++;
    clearTimeout(timer);
  }

  // Replaces the reading that waits, and one still on its way: the next one brings those lines too.
  function readLater(delay) {
    lastReading++;
    clearTimeout(timer);
    timer = setTimeout(readNewLines, delay);
  }

  async function readNewLines() {
    const reading = ++lastReading;
    help.refreshCatalogWhenDue();

    const since = state.cursor ? `?since=${encodeURIComponent(state.cursor)}` : '';
    const result = await connection.call(`/console${since}`);
    if (reading !== lastReading) return;

    if (result?.ok) showReading(result);
    else showProblem(errorOf(result));

    const canReadAgain = !connection.example && state.error !== 'OWNER_ONLY';
    if (canReadAgain) readLater(readAgainDelay());
  }

  function readAgainDelay() {
    const delays = connection.isFriendsSite ? READ_AGAIN_MS.friends : READ_AGAIN_MS.owner;
    return document.hidden ? delays.hidden : delays.visible;
  }

  function showProblem(error) {
    state.error = error;
    if (!state.lines.length) return screen.draw();

    const tag = screen.find('.panel-heading .text-muted');
    if (tag) tag.textContent = statusTag();
  }

  function showReading({ cursor, running, reset, lines }) {
    const isFirstReading = state.running === null || state.error;
    state.error = null;
    state.cursor = cursor;
    state.running = running;
    state.lines = [...(reset ? [] : state.lines), ...lines].slice(-LINES_KEPT);

    if (isFirstReading || reset) screen.draw();
    else if (lines.length) addToLog(lines);
  }

  function addToLog(lines) {
    const log = screen.find('#console-log');
    const wasAtTheEnd = isNearTheEnd(log);

    log.querySelector('p')?.remove();
    log.insertAdjacentHTML('beforeend', lines.map(lineRow).join(''));
    while (log.children.length > LINES_KEPT) log.firstElementChild.remove();

    if (wasAtTheEnd) log.scrollTop = log.scrollHeight;
  }

  async function sendCommand(text) {
    if (!text.trim() || !connection.can('console.use')) return;

    const visit = screen.visit();
    const command = text.trim().replace(/^\//, '');
    const result = await connection.call('/console', { text });
    if (result?.ok) help.remember(command);

    state.notice = result?.ok ? { tone: 'ok', text: `Sent /${command}` } : refusal(result);
    const box = screen.find('#console-note');
    if (box) box.innerHTML = noticeNote(state.notice);
    if (!result?.ok || visit !== screen.visit()) return;

    clearCommand(text);
    readLater(READ_AFTER_COMMAND_MS);
  }

  // Text typed while the command was on its way stays.
  function clearCommand(sentText) {
    const input = screen.find('#console-command');
    if (!input || input.value !== sentText) return;

    input.value = '';
    help.updateGuess(input);
  }

  function onClick({ do: action }) {
    if (action !== 'console-retry') return;
    state.error = null;
    reopen();
  }

  function onSubmit() {
    sendCommand(screen.find('#console-command').value);
  }

  return {
    state,
    view,
    open,
    close,
    onClick,
    onSubmit,
    onInput: help.onInput,
    onKey: help.onKey,
  };
}

function lineRow(line) {
  const [, time, text] = /^(\[\d\d:\d\d:\d\d\])\s?(.*)$/.exec(line) || [line, '', line];
  return `<div class="${lineKind(line)}"><span>${esc(time)}</span><code>${esc(text)}</code></div>`;
}

function lineKind(line) {
  if (/\/(WARN)\]/.test(line)) return 'warn';
  if (/\/(ERROR|FATAL)\]/.test(line)) return 'error';
  if (/joined the game|left the game/.test(line)) return 'join';
  if (/\]: <[^>]+>/.test(line)) return 'chat';
  return '';
}
