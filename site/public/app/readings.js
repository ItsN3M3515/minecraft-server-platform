// Asks for the server's status and the world's totals, and tells the visitor what changed.
import { validateStatus, worldEvents } from '../status.js';
import { currentState, exampleMode, friends, readings, updatePage } from './state.js';
import { currentRoute } from './routes.js';
import { readingStatus } from './top-bar.js';

const STATUS_ADDRESS = '/api/servers/survival/status';
const STATUS_LIMIT_MS = 16000;
const AFTER_EXPIRY_MS = 20;
const ASK_EVERY_MS = 15000;
const CHECK_IF_FREE_MS = 100;

const EVENTS_SHOWN = 3;
const EVENT_SHOWN_MS = 5500;

let expiryTimer;

// Poll only while visible; cache/coalescing on the local server bounds queries.
export function keepStatusFresh() {
  setInterval(() => {
    if (!document.hidden) refreshStatus();
  }, ASK_EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    updatePage();
    refreshStatus();
  });
}

export async function refreshStatus() {
  if (exampleMode || readings.isAsking) return;
  const before = currentState();
  readings.isAsking = true;
  showReadingStatus();
  try {
    readings.snapshot = friends ? await friends.refresh() : await askHost();
  } catch {
    readings.snapshot = failedSnapshot(readings.snapshot);
  } finally {
    readings.isAsking = false;
    clearTimeout(expiryTimer);
    updatePage();
    announceChanges(before, currentState());
    updateWhenExpired(readings.snapshot);
  }
}

/** After a command, so the page shows what the server really does now. */
export async function refreshStatusWhenFree() {
  while (readings.isAsking) await new Promise(resolve => setTimeout(resolve, CHECK_IF_FREE_MS));
  await refreshStatus();
}

export function showReadingStatus() {
  const line = document.querySelector('.reading-status');
  if (line) line.outerHTML = readingStatus();
  listenToRefresh();
}

export function listenToRefresh() {
  document.querySelector('#refresh-status')?.addEventListener('click', refreshStatus);
}

async function askHost() {
  const response = await fetch(STATUS_ADDRESS, { cache: 'no-store', signal: AbortSignal.timeout(STATUS_LIMIT_MS) });
  if (!response.ok) throw new Error('Status request failed');
  return validateStatus(await response.json());
}

function failedSnapshot(before) {
  return {
    status: 'unavailable',
    observedAt: null,
    expiresAt: null,
    lastSuccessAt: before?.lastSuccessAt || before?.observedAt || null,
    errors: ['NETWORK_FAILED'],
  };
}

function updateWhenExpired({ expiresAt }) {
  if (!expiresAt) return;
  const remaining = Math.max(0, Date.parse(expiresAt) - Date.now());
  expiryTimer = setTimeout(updatePage, remaining + AFTER_EXPIRY_MS);
}

function announceChanges(before, after) {
  const feed = document.querySelector('#world-events');
  if (document.hidden || after.players == null) feed.replaceChildren();
  if (document.hidden) return;
  for (const text of worldEvents(before, after).slice(-EVENTS_SHOWN)) announce(feed, text);
}

function announce(feed, text) {
  const line = document.createElement('div');
  line.textContent = text;
  if (feed.childElementCount >= EVENTS_SHOWN) feed.firstElementChild.remove();
  feed.append(line);
  setTimeout(() => line.remove(), EVENT_SHOWN_MS);
}

/** Friends' site only: the totals and performance that Overview shows. */
export function loadOverviewReadings() {
  if (!readings.facts) loadFacts();
  loadPerformance();
}

async function loadFacts() {
  const boards = await friends.boards();
  if (!boards?.facts) return;
  readings.facts = boards.facts;
  if (currentRoute().section === 'overview') updatePage();
}

async function loadPerformance() {
  if (!await friends.readPerformance() || !readings.snapshot) return;
  readings.snapshot = { ...readings.snapshot, metrics: friends.snapshot().metrics };
  updatePage();
}
