// The game rules on the settings page. They are read from the world's saved game_rules.dat and changed live with
// /gamerule, which the host confirms from the server's log before reporting success.
import { ruleGroup, ruleLabel, RULE_GROUPS, RULES } from '../gamerules.js';
import { sprite } from '../pixel.js';
import { esc } from './format.js';
import { message, refusal } from './messages.js';
import { disabledUnless, heading, noticeNote } from './parts.js';
import { keepReading } from './reading.js';
import { rememberFocus, restoreFocus } from './screen.js';

const SMALLEST_NUMBER = -(2 ** 31);
const LARGEST_NUMBER = 2 ** 31 - 1;
const LONGEST_FILTER = 40;
const WIDE_GROUP = 'Most used';

export function createRules({ connection, screen }) {
  const state = {
    data: null,
    error: null,
    notice: null,
    changing: null,   // the rule that is on its way to the server
    filter: '',
    drafts: {},       // numbers typed but not applied, by rule
  };

  function view() {
    if (state.error && !state.data) return panel(problem());
    if (!state.data) return panel('<p class="text-muted">Reading the game rules…</p>');

    const { rules, running } = state.data;
    const title = connection.tag(running ? 'LIVE · SERVER ON' : 'SAVED · SERVER OFF', state);
    return panel(`${noticeNote(state.notice)}
      ${filterField(rules.length)}
      <div class="set-grid">${groupList() || '<p class="text-muted">No rule matches that filter.</p>'}</div>
      ${footnote()}`, title);
  }

  function problem() {
    return `<p class="text-muted">${esc(message(state.error))}</p>`
      + `<button class="mc-button small" data-do="rules-retry">${sprite('refresh')} Try again</button>`;
  }

  function filterField(count) {
    return '<label class="rules-filter"><span class="visually-hidden">Filter game rules</span>'
      + `<input id="rules-filter" type="search" placeholder="Filter ${count} rules" value="${esc(state.filter)}"`
      + ' spellcheck="false" autocomplete="off"></label>';
  }

  function isReadOnly() {
    return connection.isReadOnly('settings.edit', state.data);
  }

  function groupList() {
    const matching = state.data.rules.filter(matchesFilter);
    return RULE_GROUPS.map(group => {
      const rules = matching.filter(rule => ruleGroup(rule.name) === group);
      if (!rules.length) return '';
      return `<fieldset class="set-group ${group === WIDE_GROUP ? 'wide' : ''}"><legend>${group}</legend>`
        + `${rules.map(ruleRow).join('')}</fieldset>`;
    }).join('');
  }

  function matchesFilter({ name }) {
    const words = state.filter.trim().toLowerCase();
    return !words || ruleLabel(name).toLowerCase().includes(words) || name.includes(words.replaceAll(' ', '_'));
  }

  function ruleRow(rule) {
    const name = esc(rule.name);
    const text = `${esc(ruleLabel(rule.name))}<small>${helpText(rule.name)}<code>${name}</code></small>`;
    const label = isReadOnly()
      ? `<span class="set-label">${text}</span>`
      : `<label for="rule-${name}">${text}</label>`;
    return `<div class="set-row rule-row" data-rule-row="${name}">${label}${ruleValue(rule)}</div>`;
  }

  function ruleValue(rule) {
    if (isReadOnly()) return readOnlyValue(rule);

    const isChanging = state.changing === rule.name;
    const canChange = state.data.running && connection.can('settings.edit') && !isChanging;
    const off = disabledUnless(canChange);
    return rule.type === 'bool' ? switchControl(rule, isChanging, off) : numberControl(rule, isChanging, off);
  }

  function switchControl({ name, value }, isChanging, off) {
    return `<button type="button" id="rule-${name}" class="mc-button small toggle ${value ? 'on' : ''}"`
      + ` data-rule="${esc(name)}" aria-pressed="${value}" ${off}>${isChanging ? '…' : onOrOff(value)}</button>`;
  }

  function numberControl({ name, value }, isChanging, off) {
    const draft = state.drafts[name] ?? String(value);
    return `<span class="rule-number"><input id="rule-${name}" class="set-number" type="number" inputmode="numeric"`
      + ` step="1" data-rule-input="${esc(name)}" value="${esc(draft)}" ${off}>`
      + `<button type="button" class="mc-button small" data-rule-apply="${esc(name)}" ${off}`
      + ` ${draft === String(value) ? 'hidden' : ''}>${isChanging ? '…' : 'Apply'}</button></span>`;
  }

  function footnote() {
    if (isReadOnly()) return '';
    if (!state.data.running) return '<p class="panel-footnote">Locked: server off</p>';
    return connection.can('settings.edit') ? '' : `<p class="panel-footnote">${connection.readOnlyReason()}</p>`;
  }

  // Only this panel is drawn again, so a reading never disturbs the settings form above it.
  function draw() {
    const box = screen.find('#rules-panel');
    if (!box) return;

    const focus = rememberFocus();
    box.outerHTML = view();
    restoreFocus(screen.element(), focus);
  }

  async function read() {
    keepReading(state, await connection.call('/gamerules'));
  }

  async function readAndDraw() {
    await read();
    if (screen.isShowing('settings')) draw();
  }

  async function change(name, value) {
    const rule = findRule(name);
    if (!rule || state.changing) return;

    if (rule.type === 'int' && !isWholeNumber(value)) {
      state.notice = { tone: 'warn', text: `${ruleLabel(name)} needs a whole number.` };
      return draw();
    }

    state.changing = name;
    state.notice = null;
    draw();
    const result = await connection.call('/gamerules', { name, value });
    state.changing = null;
    if (result?.ok) {
      rule.value = value;
      delete state.drafts[name];
      const shown = rule.type === 'bool' ? onOrOff(value) : value;
      state.notice = { tone: 'ok', text: `${ruleLabel(name)} is now ${shown}.` };
    } else {
      state.notice = refusal(result);
    }
    if (screen.isShowing('settings')) draw();
  }

  function findRule(name) {
    return state.data?.rules.find(rule => rule.name === name);
  }

  function toggle(name) {
    const rule = findRule(name);
    if (rule) change(name, !rule.value);
  }

  function applyDraft(name) {
    change(name, Number(state.drafts[name] ?? NaN));
  }

  function retry() {
    state.error = null;
    draw();
    readAndDraw();
  }

  function onInput(field) {
    const name = field.dataset?.ruleInput;
    if (field.id === 'rules-filter') {
      state.filter = field.value.slice(0, LONGEST_FILTER);
      draw();
    } else if (name) {
      state.drafts[name] = field.value;
      const apply = screen.find(`[data-rule-apply="${name}"]`);
      if (apply) apply.hidden = field.value === String(findRule(name)?.value);
    }
  }

  function onKey(event) {
    const name = event.target.dataset?.ruleInput;
    if (event.key !== 'Enter' || !name) return;
    event.preventDefault();
    change(name, Number(event.target.value));
  }

  return {
    state,
    view,
    read: readAndDraw,
    readQuietly: read,
    list: () => state.data?.rules,
    toggle,
    applyDraft,
    onInput,
    onKey,
    actions: { 'rules-retry': retry },
  };
}

function panel(body, title = '') {
  return `<section class="panel rules-panel" id="rules-panel">${heading('Game rules', title)}${body}</section>`;
}

function readOnlyValue({ type, value }) {
  const text = type === 'bool' ? onOrOff(value) : esc(value);
  return `<span class="set-value ${value === true ? 'on' : ''}">${text}</span>`;
}

function helpText(name) {
  const [, , sentence, unit] = RULES[name] || [];
  return `${sentence ? `${esc(sentence)} ` : ''}${unit ? `(${esc(unit)}) ` : ''}`;
}

function onOrOff(value) {
  return value ? 'ON' : 'OFF';
}

function isWholeNumber(value) {
  return Number.isInteger(value) && value >= SMALLEST_NUMBER && value <= LARGEST_NUMBER;
}
