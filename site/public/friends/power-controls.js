// Start, stop and restart on the public site: the Worker decides.
// A countdown warns players first.

const FAILURE_SHOWN_MS = 15000;
const ON_OR_COMING = ['running', 'starting', 'generating'];

export function createPowerControls({ session, post, onChange }) {
  let sending = false;
  // Why the last press did nothing.
  let notice = null;

  function lastAction() {
    return session.example ? null : session.state?.action || null;
  }

  function can(kind, serverState) {
    if (session.example || sending || lastAction()?.active || !session.me()) return false;
    if (kind === 'start') return session.has('server.start') && !ON_OR_COMING.includes(serverState.id);
    if (serverState.id !== 'running') return false;
    if (kind === 'restart') return session.has('server.restart');
    return session.has('server.stop.players') || (session.has('server.stop.empty') && serverState.online === 0);
  }

  async function request(kind, serverState) {
    if (!can(kind, serverState)) return;

    sending = true;
    notice = 'Sending…';
    onChange();
    try {
      const countdown = kind !== 'start' && serverState.online !== 0;
      session.state = await post('/api/action', { id: crypto.randomUUID(), kind, countdown });
      notice = null;
    } catch (error) {
      notice = error.text || 'The site did not answer. Result unknown.';
    } finally {
      sending = false;
      onChange();
      if (notice) forgetLater(notice);
    }
  }

  function forgetLater(shown) {
    setTimeout(() => {
      if (notice !== shown || sending) return;
      notice = null;
      onChange();
    }, FAILURE_SHOWN_MS);
  }

  function mode() {
    if (sending || lastAction()?.active) return 'busy';
    return session.me() ? 'ready' : 'readonly';
  }

  const controls = {
    can,
    request,
    mode,
    message: () => notice || lastAction()?.text || '',
    failure: () => sending ? null : notice,
    connected: () => Boolean(session.me()),
    token: session.csrf,
    owner: () => session.has('ranks.manage'),
    showFeedback: () => true,
    async initialize() { onChange(); },
  };

  /** The last action when it is over, or null. */
  function finishedAction() {
    const action = lastAction();
    return action && !action.active ? action : null;
  }

  return { controls, finishedAction };
}
