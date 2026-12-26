// Which page an address opens for this visitor: the page itself, a gate that asks for a login or rank, or "not found".
import { parseRoute, sections } from '../model.js';
import { friends } from './state.js';

// Public site only: these pages keep what you type, so a status reading never redraws them.
export const ACCOUNT_PAGES = { login: 'Log in', signup: 'Create an account', account: 'Account' };

/** A gated route is { page: 'gate', section, gate }, with gate 'wait', 'login' or 'rank'. */
export function currentRoute() {
  const route = parseRoute(location.hash);
  if (!friends && ACCOUNT_PAGES[route.page]) return { page: 'not-found' };
  if (route.page !== 'server' || isVisible(route.section)) return route;

  if (!friends) return { page: 'not-found' };
  return { page: 'gate', section: route.section, gate: missingFor() };
}

// A page that exists but needs a login or a higher rank says so; it is not "not found".
function missingFor() {
  if (!friends.ready()) return 'wait';
  return friends.me() ? 'rank' : 'login';
}

function isVisible(sectionId) {
  return friends ? friends.visible(sectionId) : !sectionOf(sectionId)?.site;
}

export function visibleSections() {
  return sections.filter(section => isVisible(section.id));
}

export function sectionOf(sectionId) {
  return sections.find(section => section.id === sectionId);
}

// Pages only the public site has (activity, ranks, account creation); the rest are the shared panel's.
export function isFriendsPage(route) {
  return Boolean(friends) && route.page === 'server' && sectionOf(route.section)?.site === 'friends';
}
