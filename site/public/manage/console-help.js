// Help while typing a console command: the grey guess, Tab completion, and the commands sent before.
import { complete, commonStart, suggest } from '../complete.js';
import { esc } from './format.js';

const CATALOG_ADDRESS = '/api/console-catalog';
const CATALOG_LIMIT_MS = 8000;
const CATALOG_EVERY_MS = 60000;

const HISTORY_KEY = 'panel:console-history';
const COMMANDS_KEPT = 40;
const LONGEST_COMMAND = 256;

const CHOICES_SHOWN = 14;

export function createConsoleHelp({ connection, screen, playerNames, onlineNames, rules }) {
  let catalog = null;       // the item names of this server, on the friends site only
  let nextCatalogTime = 0;
  let guess = null;
  let steps = null;         // Tab was pressed with several matches: each further Tab shows the next one
  let hasAskedForRules = false;

  function reset() {
    catalog = null;
    refreshCatalog();
  }

  function refreshCatalogWhenDue() {
    const isDue = connection.isFriendsSite && !document.hidden && Date.now() >= nextCatalogTime;
    if (isDue) refreshCatalog();
  }

  async function refreshCatalog() {
    nextCatalogTime = Date.now() + CATALOG_EVERY_MS;
    if (!connection.isFriendsSite || !connection.can('console.use')) return;

    const visit = screen.visit();
    try {
      const response = await fetch(CATALOG_ADDRESS, { cache: 'no-store', signal: AbortSignal.timeout(CATALOG_LIMIT_MS) });
      const answer = response.ok ? await response.json() : null;
      if (screen.visit() !== visit) return;

      catalog = answer?.commands && Array.isArray(answer.items) ? answer : null;
      const input = screen.find('#console-command');
      if (input) updateGuess(input);
    } catch { /* Built-in hints still work offline. */ }
  }

  // Copilot-style guess drawn in grey after the cursor.
  function updateGuess(input) {
    const box = screen.find('#console-ghost');
    if (!box || !input) return;

    const isWaitingForText = isCursorAtEnd(input) && !steps;
    guess = isWaitingForText && input.scrollLeft === 0 ? suggest(input.value, whatIsKnown()) : null;
    readRulesFor(input);
    if (isWaitingForText && isItemCommand(input.value)) showItemChoices(input.value);

    box.innerHTML = guess
      ? `<span class="typed">${esc(input.value)}</span><span class="fill">${esc(guess.fill)}</span>`
        + `<span class="next">${esc(guess.hint)}</span>`
      : '';
  }

  function whatIsKnown() {
    return {
      catalog,
      players: playerNames(),
      online: onlineNames(),
      rules: rules.list(),
      history: sentCommands(),
    };
  }

  // The rules' names are read once, when the first "gamerule" command is typed.
  function readRulesFor(input) {
    if (rules.list() || hasAskedForRules || !/^\/?gamerule\s/i.test(input.value)) return;
    hasAskedForRules = true;
    rules.readQuietly().then(() => updateGuess(input));
  }

  function showItemChoices(text) {
    const { matches } = complete(text, { catalog });
    showChoices(matches.length ? matches : null);
  }

  /** `matches` is null when there is nothing to choose, and empty when nothing fits. */
  function showChoices(matches, chosen) {
    const box = screen.find('#console-hint');
    if (!box) return;

    if (!matches) box.innerHTML = '';
    else if (!matches.length) box.innerHTML = '<span class="text-muted">No suggestions</span>';
    else box.innerHTML = choiceList(matches, chosen);
  }

  function takeGuess(input) {
    const canTake = guess?.accept && guess.accept !== input.value && input.selectionStart === input.value.length;
    if (!canTake) return false;

    input.value = guess.accept;
    input.setSelectionRange(input.value.length, input.value.length);
    steps = null;
    showChoices(null);
    updateGuess(input);
    return true;
  }

  // One match fills it in; several fill their shared start, then each further Tab steps through them
  // (Shift+Tab goes back).
  async function completeCommand(input, isBackwards) {
    if (steps && input.value === steps.shown) return showNextStep(input, isBackwards);

    const typed = input.value;
    let found = complete(typed, whatIsKnownToTab());
    if (found.needsRules && !rules.list()) {
      await rules.readQuietly();
      if (input.value !== typed) return;
      found = complete(typed, whatIsKnownToTab());
    }
    fillIn(input, found, isBackwards);
  }

  function whatIsKnownToTab() {
    return { catalog, players: playerNames(), rules: rules.list() };
  }

  function showNextStep(input, isBackwards) {
    const { before, matches } = steps;
    const move = isBackwards ? matches.length - 1 : 1;
    steps.chosen = (steps.chosen + move) % matches.length;
    steps.shown = before + matches[steps.chosen];
    input.value = steps.shown;
    showChoices(matches, steps.chosen);
  }

  function fillIn(input, { before, current, matches }, isBackwards) {
    steps = null;
    if (matches.length === 1) {
      input.value = `${before}${matches[0]} `;
      return showChoices(null);
    }

    const start = commonStart(matches);
    const addsToTyped = start.length > current.length && start.toLowerCase().startsWith(current.toLowerCase());
    if (addsToTyped) {
      input.value = before + start;
      return showChoices(matches);
    }

    if (matches.length > 1) {
      const chosen = isBackwards ? matches.length - 1 : 0;
      steps = { before, matches, chosen, shown: before + matches[chosen] };
      input.value = steps.shown;
    }
    showChoices(matches, steps?.chosen);
  }

  function onInput(field) {
    if (field.id !== 'console-command') return;

    if (!steps || field.value !== steps.shown) {
      steps = null;
      showChoices(null);
    }
    updateGuess(field);
  }

  function onKey(event) {
    if (event.target.id !== 'console-command') return;

    if (event.key === 'Tab') onTab(event);
    else if (event.key === 'ArrowRight' && takeGuess(event.target)) event.preventDefault();
    else if (event.key === 'Escape') dismiss();
  }

  // Tab takes the grey guess; with no guess (or Shift+Tab) it lists and steps through the choices.
  function onTab(event) {
    // An empty console box lets Tab move focus as usual.
    const input = event.target;
    if (!input.value.trim() || event.altKey || event.ctrlKey) return;

    event.preventDefault();
    if (!event.shiftKey && !steps && takeGuess(input)) return;
    completeCommand(input, event.shiftKey).then(() => updateGuess(input));
  }

  function dismiss() {
    steps = null;
    guess = null;
    const box = screen.find('#console-ghost');
    if (box) box.innerHTML = '';
    showChoices(null);
  }

  return { reset, refreshCatalogWhenDue, updateGuess, remember, onInput, onKey };
}

function choiceList(matches, chosen) {
  const first = Math.max(0, (chosen ?? 0) - (CHOICES_SHOWN - 1));
  const shown = matches.slice(first, first + CHOICES_SHOWN);
  const choices = shown.map((match, place) => {
    const mark = first + place === chosen ? 'on' : '';
    return `<span class="${mark}">${esc(match)}</span>`;
  });

  const hidden = matches.length - shown.length;
  if (hidden > 0) choices.push(`<span class="text-muted">+${hidden} more</span>`);
  return choices.join('');
}

function isCursorAtEnd(input) {
  return input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
}

function isItemCommand(text) {
  return /^\/?(give|clear) +\S+ +\S+$/i.test(text);
}

// Sent commands are remembered in this browser only, newest last, so they are guessed first.
function sentCommands() {
  try {
    const kept = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    if (!Array.isArray(kept)) return [];

    const isCommand = entry => typeof entry === 'string' && entry.length <= LONGEST_COMMAND;
    return kept.filter(isCommand).slice(-COMMANDS_KEPT);
  } catch {
    return [];
  }
}

function remember(command) {
  if (!command) return;

  const others = sentCommands().filter(sent => sent !== command);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([...others, command].slice(-COMMANDS_KEPT)));
  } catch { /* A browser that keeps nothing only loses the guesses. */ }
}
