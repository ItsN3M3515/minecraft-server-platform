// The pages only friends with a rank have: Activity, Ranks and Create accounts.
import { activityView } from '../friends/activity-view.js';
import { createCreateAccountPage } from '../friends/create-account-page.js';
import { exampleActivity, exampleRanks } from '../friends/example-data.js';
import { failureView, loadingView } from '../friends/page-parts.js';
import { createRanksPage } from '../friends/ranks-page.js';

const ADDRESS = { activity: '/api/activity', ranks: '/api/ranks', accounts: '/api/ranks' };

export function createRankPages({ session, requests, onPlayerChange }) {
  const { get, post } = requests;
  const ranks = createRanksPage({ session, post, draw, onPlayerChange });
  const accounts = createCreateAccountPage({
    session,
    post,
    draw,
    onRanksChange(data) { ranks.page.data = data; },
  });
  const sections = { activity: createActivityPage(session), ranks, accounts };

  let section = null;
  let element = null;
  // Changes with every page opened or left, so an answer that comes too late is recognised.
  let visit = 0;

  function draw() {
    if (!element?.isConnected) return;
    const focused = document.activeElement?.id;
    element.innerHTML = sectionView(sections[section]);
    if (focused) element.querySelector('#' + CSS.escape(focused))?.focus({ preventScroll: true });
  }

  async function load() {
    const startedIn = visit;
    const name = section;
    const { page } = sections[name];
    try {
      page.data = session.example ? exampleAnswer(name, session.exampleRank) : await get(ADDRESS[name]);
      page.error = null;
    } catch (error) {
      page.error = error.code || 'SITE_NETWORK';
    }
    if (startedIn === visit) draw();
  }

  function onClick(event) {
    const button = event.target.closest('button, summary');
    if (!button || button.disabled) return;
    if (button.dataset.do === 'retry') void load();
    else sections[section].onClick?.(button.dataset);
  }

  function onChange(event) {
    sections[section].onChange?.(event.target);
  }

  function onInput(event) {
    sections[section].onInput?.(event.target);
  }

  function onSubmit(event) {
    event.preventDefault();
    sections[section].onSubmit?.(event.target);
  }

  const listeners = { click: onClick, change: onChange, submit: onSubmit, input: onInput };

  function mount(name, container) {
    leave();
    section = name;
    element = container;
    visit++;
    for (const [event, listener] of Object.entries(listeners)) container.addEventListener(event, listener);
    draw();
    void load();
  }

  function leave() {
    visit++;
    for (const [event, listener] of Object.entries(listeners)) element?.removeEventListener(event, listener);
    // Opening the same page again keeps what is typed and a password shown once.
    if (!location.hash.endsWith('/ranks')) ranks.forget();
    if (!location.hash.endsWith('/accounts')) accounts.forget();
    element = null;
    section = null;
  }

  return { mount, leave };
}

function createActivityPage(session) {
  const page = { data: null, error: null };
  return { page, loadingText: 'Reading the activity list…', view: () => activityView(page.data, session) };
}

function sectionView({ page, loadingText, view }) {
  if (page.data) return view();
  return page.error ? failureView(page.error) : loadingView(loadingText);
}

function exampleAnswer(name, rank) {
  return name === 'activity' ? exampleActivity() : exampleRanks(rank);
}
