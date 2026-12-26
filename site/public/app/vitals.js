// The cards with the server's vital signs: players, tick rate, memory and tick time.
// The public site adds the world's age, deaths and time played.
import { metric } from '../model.js';
import { gauge } from '../pixel.js';
import { head } from '../skins.js';
import { count, esc, routeLink, slot } from './html.js';
import { currentNames, exampleMode, friends, readings } from './state.js';

const FACES_SHOWN = 5;
const NAMES_SHOWN = 3;
const HEARTS = 10;
const GEMS = 6;
const SLOW_TICK_MS = 50;

const NO_READING = 'No current reading';
const UNKNOWN_FACE = '<b>?</b>';

export function vitals(state) {
  return friends ? friendsVitals(state) : ownerVitals(state);
}

function ownerVitals(state) {
  return `<section class="hud" aria-label="Server vitals">
    ${playersCard(state, '')}
    ${performanceCards(state)}
  </section>`;
}

// Friends' vitals: players and world facts for everybody, performance for accounts.
// Who is online is public: a public server shows your name anyway.
function friendsVitals(state) {
  return `<section class="hud" aria-label="Server vitals">
    ${playersCard(state, UNKNOWN_FACE)}
    ${worldAgeCard(readings.facts)}
    ${deathsCard(readings.facts)}
    ${timePlayedCard(readings.facts)}
  </section>${friends.me() ? performanceSection(state) : ''}`;
}

function performanceSection(state) {
  return `<section class="hud hud-performance" aria-label="Server performance">${performanceCards(state)}</section>`;
}

// namelessFace: drawn for a player who is online but whose name is not known.
function playersCard(state, namelessFace) {
  const names = currentNames();
  const faces = Array.from({ length: FACES_SHOWN }, (_, i) => {
    if (state.online === null) return slot(UNKNOWN_FACE);
    if (names[i]) return slot(head(names[i]));
    return slot(i < state.online ? namelessFace : '');
  });
  return card({
    name: 'Players online',
    value: metric(state.online),
    unit: `/ ${state.maxPlayers ?? '?'}`,
    subtitle: whoIsOnline(state, names),
    gauge: faces.join(''),
    cls: 'players',
    href: routeLink('players'),
  });
}

function whoIsOnline(state, names) {
  if (state.online === null) return 'No current player count';
  if (!state.online) return 'Nobody online';
  const more = names.length > NAMES_SHOWN ? ` +${names.length - NAMES_SHOWN}` : '';
  return esc(names.slice(0, NAMES_SHOWN).join(', ') + more);
}

function performanceCards(state) {
  return `${tickRateCard(state)}
    ${memoryCard(state)}
    ${tickTimeCard(state)}`;
}

function tickRateCard({ tps }) {
  return card({
    name: 'Tick rate',
    value: metric(tps),
    unit: 'TPS',
    subtitle: explain(tps, 'Average over 5 seconds', 'Reported by the server'),
    gauge: gauge('heart', HEARTS, tps === null ? null : Math.round(Number(tps)) / 2),
  });
}

function memoryCard({ heap, heapMax }) {
  return card({
    name: 'Memory',
    value: metric(heap),
    unit: ` / ${heapMax ?? '?'} GiB`,
    subtitle: explain(heap, 'One gem per GiB of Java heap', 'Reported by the host'),
    gauge: gauge('gem', GEMS, heap === null ? null : Math.round(Number(heap) * 2) / 2),
  });
}

function tickTimeCard({ tick }) {
  return card({
    name: 'Tick time',
    value: metric(tick),
    unit: 'ms',
    subtitle: explain(tick, 'Under 50 ms keeps up with play', 'Median tick · last 10 seconds'),
    gauge: tickBar(tick),
    cls: tickLook(tick),
  });
}

function tickBar(tick) {
  if (tick === null) return '<div class="xp unknown"></div>';
  const label = `${exampleMode ? 'Example' : 'Reported median'} tick time out of 50 milliseconds`;
  return `<progress class="xp" value="${tick}" max="${SLOW_TICK_MS}" aria-label="${label}">${tick} ms</progress>`;
}

function tickLook(tick) {
  if (tick === null) return '';
  return Number(tick) > SLOW_TICK_MS ? 'xp-card slow' : 'xp-card';
}

function explain(reading, exampleText, liveText) {
  if (reading === null) return NO_READING;
  return exampleMode ? exampleText : liveText;
}

function worldAgeCard(facts) {
  const days = facts?.worldDays;
  return card({
    name: 'World age',
    value: count(days),
    unit: 'days',
    subtitle: facts ? '' : 'No reading',
    gauge: gauge('heart', HEARTS, days == null ? null : Math.min(HEARTS, days / 10)),
  });
}

// The hearts empty with the deaths, but only once the hearts lost are known.
function deathsCard(facts) {
  const heartsLost = facts?.heartsLost;
  const heartsLeft = heartsLost == null ? null : Math.max(0, HEARTS - Math.min(HEARTS, (facts.deaths || 0) / 5));
  return card({
    name: 'Deaths',
    value: count(facts?.deaths),
    unit: '',
    subtitle: facts ? `${count(heartsLost)} hearts lost in total` : 'No reading',
    gauge: gauge('heart', HEARTS, heartsLeft),
  });
}

function timePlayedCard(facts) {
  const hours = facts?.playHours;
  return card({
    name: 'Time played',
    value: count(hours),
    unit: 'h',
    subtitle: facts ? `${count(facts.players)} players · ${count(facts.travelKm)} km travelled` : 'No reading',
    gauge: gauge('gem', GEMS, hours == null ? null : Math.min(GEMS, hours / 20)),
  });
}

// With an address the whole card is a link.
function card({ name, value, unit, subtitle, gauge: drawing, cls = '', href = '' }) {
  const content = [
    `<div class="metric-label">${name}</div>`,
    `<div class="metric-value">${value}<small>${unit}</small></div>`,
    `<div class="gauge">${drawing}</div>`,
    subtitle ? `<p>${subtitle}</p>` : '',
  ].join('');
  if (!href) return `<article class="metric-card ${cls}">${content}</article>`;
  return `<a class="metric-card metric-link ${cls}" href="${href}" aria-label="View players online">${content}</a>`;
}
