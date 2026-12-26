// The server's address, with a button that copies it.
import { address, exampleMode, friends } from './state.js';
import { esc } from './html.js';

const COPIED_SHOWN_MS = 2000;

export function joinAddress(cls = '') {
  const content = friends && !address() ? hiddenAddress() : addressWithCopy(cls || 'main');
  return `<div class="join-address ${cls}"><span class="join-label">Server address</span>`
    + `<span class="join-row">${content}</span></div>`;
}

function hiddenAddress() {
  const isLoggedIn = Boolean(friends.me());
  const login = isLoggedIn || exampleMode ? '' : '<a class="mc-button join-copy" href="#/login">Log in</a>';
  return `<span class="join-field muted-field">${whyHidden(friends.me())}</span>${login}`;
}

function whyHidden(me) {
  if (!me) return 'Log in to see it';
  return me.permissions?.includes('address.view') ? 'Not set' : 'Hidden for your rank';
}

function addressWithCopy(place) {
  const id = `join-field-${place}`;
  return `<span class="join-field" id="${id}">${esc(address())}</span>`
    + `<button class="mc-button join-copy" type="button" data-copy-address aria-describedby="${id}">Copy</button>`;
}

export async function copyAddress(event) {
  const button = event.target.closest('[data-copy-address]');
  if (!button) return;

  const box = button.closest('.join-address');
  try {
    await navigator.clipboard.writeText(address());
    showCopied(button);
  } catch {
    // Clipboard needs a secure page and permission. Select the text so a normal copy still works.
    selectText(box.querySelector('.join-field'));
  }

  clearTimeout(button.copyTimer);
  button.copyTimer = setTimeout(() => {
    if (button.isConnected) button.textContent = 'Copy';
  }, COPIED_SHOWN_MS);
}

function showCopied(button) {
  button.textContent = 'Copied';
  const orb = document.createElement('i');
  orb.className = 'xp-orb';
  orb.setAttribute('aria-hidden', 'true');
  button.append(orb);
}

function selectText(field) {
  const range = document.createRange();
  range.selectNodeContents(field);
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}
