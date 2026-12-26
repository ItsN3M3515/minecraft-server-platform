// After Discord sent the visitor back: which page to open again, and one short piece of news.

const NEWS = {
  failed: ['Discord login did not finish', 'Nothing was changed.'],
  other: ['That was a different account', 'Use the Discord account connected to this login.'],
  confirmed: ['Confirmed', 'Do the action again.'],
  connected: ['Discord connected', ''],
  expired: ['Login expired', 'Log in again.'],
  taken: ['Not connected', 'That Discord account belongs to another account.'],
};
const CONFIRM_WINDOW = /^confirm-[a-f0-9-]{36}$/;

/** `parameters` are the ones after the ? in the address. */
export function comeBackFromDiscord(parameters) {
  if (!parameters.has('login') && !location.hash) openPageBeforeLogin();

  const result = parameters.get('login');
  if (!Object.hasOwn(NEWS, result ?? '')) return;
  if (tellOriginalWindow(result)) return;
  cleanAddress();
  showNews(...NEWS[result]);
}

// Back to the page that asked for the login.
function openPageBeforeLogin() {
  const page = takePage('after-login');
  if (page) history.replaceState(null, '', location.pathname + page);
}

/** "Is it still you?" runs in a second window, which only passes the result on. */
function tellOriginalWindow(result) {
  let channelName;
  try { channelName = sessionStorage.getItem('confirm-window'); } catch { /* Then this is an ordinary window. */ }
  if (!channelName || !CONFIRM_WINDOW.test(channelName)) return false;

  sessionStorage.removeItem('confirm-window');
  const channel = new BroadcastChannel(channelName);
  channel.postMessage(result);
  channel.close();
  window.close();
  return true;
}

// The news is said once, so a reload must not find it in the address.
function cleanAddress() {
  const page = takePage('return-to');
  history.replaceState(null, '', location.pathname + (page || location.hash));
}

/** Reads a remembered page once. Anything that is not a page of this site counts as none. */
function takePage(key) {
  let page = '';
  try {
    page = sessionStorage.getItem(key) || '';
    sessionStorage.removeItem(key);
  } catch { /* Without storage nothing was remembered. */ }
  return page.startsWith('#/') ? page : '';
}

function showNews(title, text) {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = [
    `<h2>${title}</h2>`,
    text ? `<p>${text}</p>` : '',
    '<form method="dialog"><button class="mc-button primary">Close</button></form>',
  ].join('');
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
