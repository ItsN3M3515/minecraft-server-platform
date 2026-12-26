// "Is it still you?" for a person without a password: Discord asks in a second window.
// The original page stays open, with its form and any file chosen for upload.

const WINDOW_CHECK_MS = 500;
// The window counts as closed only at the third check, because its message may still be on the way.
const CHECKS_BEFORE_CLOSED = 2;
const EXPIRES_MS = 180000;

/** `question` is the open dialog with its parts; see confirm-identity.js. */
export function confirmWithDiscord(question) {
  const { dialog, button, say } = question;
  const popup = window.open('about:blank', '_blank', 'popup,width=540,height=720');
  if (!popup) return say('Allow pop-ups and try again.');

  const channelName = 'confirm-' + crypto.randomUUID();
  const channel = new BroadcastChannel(channelName);
  let closedChecks = 0;

  const watch = setInterval(() => {
    if (!popup.closed) return;
    closedChecks++;
    if (closedChecks > CHECKS_BEFORE_CLOSED) stopWith('Window closed. Try again.');
  }, WINDOW_CHECK_MS);
  const timer = setTimeout(() => stopWith('Confirmation expired. Try again.'), EXPIRES_MS);

  function stop() {
    channel.close();
    clearTimeout(timer);
    clearInterval(watch);
    button.disabled = false;
  }

  function stopWith(text) {
    stop();
    say(text);
  }

  dialog.addEventListener('close', stop, { once: true });
  button.disabled = true;
  say('Confirm in the other window.');
  channel.onmessage = ({ data }) => {
    stop();
    if (data === 'confirmed') void checkWithSite(question);
    else say('Confirmation failed. Try again.');
  };

  popup.opener = null;
  try {
    popup.sessionStorage.setItem('confirm-window', channelName);
  } catch {
    stop();
    popup.close();
    say('Allow session storage to confirm.');
    return;
  }
  popup.location.replace('/auth/login?for=confirm');
}

// The message of the other window proves nothing: only the server can confirm this session.
async function checkWithSite({ dialog, user, site, button, say, finish }) {
  button.disabled = true;
  try {
    const state = await site.get('/api/state');
    if (!dialog.open || !isConfirmed(state, user)) throw new Error('SESSION_CHANGED');
    await site.refresh();
    if (dialog.open && site.me()?.csrf === user.csrf) finish(true);
  } catch {
    say('Session changed. Check your account.');
  } finally {
    button.disabled = false;
  }
}

function isConfirmed(state, user) {
  const isSameSession = Boolean(user.csrf) && state.me?.csrf === user.csrf;
  return isSameSession && state.me.confirmedUntil > state.now;
}
