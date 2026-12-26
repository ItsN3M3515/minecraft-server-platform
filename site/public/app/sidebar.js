// The menu beside the server's pages, with who is looking at the bottom.
import { owner } from '../model.js';
import { site } from '../identity.js';
import { featuredName, head } from '../skins.js';
import { aboutButton, esc, icon, slot, cube, routeLink } from './html.js';
import { exampleMode, friends, worldTitle } from './state.js';
import { visibleSections } from './routes.js';

export function sidebar(route, isEntering) {
  if (route.page !== 'server') return '';
  const items = visibleSections().map(section => menuItem(section, section.id === route.section)).join('');
  return `<aside class="sidebar ${isEntering ? 'sidebar-enter' : ''}">
    <a class="brand" href="#/servers">${cube('brand-mark')}<span>${esc(site.name)}<small>MINECRAFT</small></span></a>
    ${allServersItem()}
    <div class="nav-label">${worldTitle().toUpperCase()}</div>
    <nav aria-label="Server navigation">${items}</nav>
    ${friends ? friendsBottom() : ownerBottom()}
  </aside>`;
}

function allServersItem() {
  return `<a class="nav-item all-servers" href="#/servers">${slot(icon('grass'))}<span>All servers</span></a>`;
}

function menuItem(section, isCurrent) {
  const isPlayers = section.id === 'players';
  const picture = slot(isPlayers ? playersIcon() : icon(section.icon), isPlayers ? 'player-slot' : '');
  const look = `class="nav-item ${isCurrent ? 'active' : ''}" ${isCurrent ? 'aria-current="page"' : ''}`;
  const name = `<span>${section.name}</span>${waitingCount(section)}`;
  return `<a href="${routeLink(section.id)}" ${look}>${picture}${name}</a>`;
}

// The Players menu icon: one random player who has been on the server.
// The face is decoration: the link's name stays "Players", not the player's name.
export function playersIcon() {
  return `<span aria-hidden="true">${head(featuredName(owner.name))}</span>`;
}

// People who asked for a rank.
function waitingCount(section) {
  const waiting = friends?.me()?.waiting;
  if (section.id !== 'ranks' || !waiting) return '';
  return `<span class="nav-count" aria-label="${waiting} waiting">${waiting}</span>`;
}

function ownerBottom() {
  const who = `${slot(head(owner.name))}<div>${owner.name}<small>Owner</small></div>`;
  return `<div class="sidebar-bottom">${who}${aboutButton()}</div>`;
}

// Who is looking, and their site rank. Discord only says who; the rank lives on the site.
export function friendsBottom() {
  const me = friends.me();
  const who = me ? personWithRank(me) : `${slot('<b>?</b>')}<div>Visitor<small>Not logged in</small></div>`;
  const button = me ? accountButtons() : '<a class="mc-button small primary" href="#/login">Log in</a>';
  const login = `<div class="friends-login">${button}</div>`;
  return `<div class="sidebar-bottom friends-bottom">${who}${aboutButton()}${login}</div>`;
}

function personWithRank(me) {
  return `${slot(head(me.player || ''))}<div>${esc(me.name)}<small>${esc(me.rank || 'No rank yet')}</small></div>`;
}

function accountButtons() {
  const logout = exampleMode ? '' : '<button class="mc-button small" id="logout">Log out</button>';
  return `<a class="mc-button small" href="#/account">Account</a>${logout}`;
}
