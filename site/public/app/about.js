// The About window: which server this is, where its data comes from and what this visitor may do.
import { site } from '../identity.js';
import { esc } from './html.js';
import { controls, exampleMode, friends, gameVersion, worldTitle } from './state.js';

const DIALOG = '#about-dialog';

export function aboutDialog() {
  return [
    '<dialog id="about-dialog">',
    '<div class="dialog-heading"><h2>About</h2>',
    '<button id="close-about" class="icon-button" aria-label="Close about dialog">X</button></div>',
    '<dl class="about-facts">',
    fact('Server', `${worldTitle()} · ${esc(site.loader)} ${gameVersion()} · ${esc(site.host)}`),
    fact('Data', dataSource()),
    fact('Access', access()),
    '</dl>',
    '<button class="mc-button primary" id="dismiss-about">Close</button>',
    '</dialog>',
  ].join('');
}

function fact(name, value) {
  return `<div><dt>${name}</dt><dd>${value}</dd></div>`;
}

function dataSource() {
  if (exampleMode) return 'Example: sample readings, nothing is sent';
  return friends ? 'The host' : 'Live from the host';
}

function access() {
  if (friends) return friendsAccess(friends.me());
  if (exampleMode) return 'None';
  return controls.connected() ? 'Owner' : 'Status only';
}

function friendsAccess(me) {
  return me ? `${esc(me.name)} · ${esc(me.rank || 'No rank')} ` : 'Visitor';
}

export function openAbout() {
  document.querySelector(DIALOG)?.showModal();
}

export function isAboutOpen() {
  return document.querySelector(DIALOG)?.open;
}

export function listenToAbout() {
  document.querySelector('#about').addEventListener('click', openAbout);
  for (const id of ['close-about', 'dismiss-about']) {
    document.querySelector(`#${id}`).addEventListener('click', () => document.querySelector(DIALOG).close());
  }
}
