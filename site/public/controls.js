// Same-origin owner capability. Preview/example mode can never enable writes.
export function createControls({ onChange, onSettled }) {
  let enabled = false, csrf = '', token = '', busy = false, blocked = false, pending = null, feedback = false, review = false;
  let message = 'Status only. Controls not connected.';
  const update = () => onChange();
  const json = async (url, options = {}) => {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000), ...options });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'REQUEST_FAILED');
    return body;
  };
  function validOperation(value) {
    return value && /^[0-9a-f-]{36}$/.test(value.id) && ['start', 'stop', 'restart'].includes(value.action) && ['pending', 'completed', 'uncertain'].includes(value.status);
  }
  async function follow(operation) {
    if (!validOperation(operation)) throw new Error('INVALID_RESPONSE');
    pending = operation.id; busy = true; message = `Server ${operation.action} requested. Waiting for the command result…`; update();
    while (operation.status === 'pending') {
      await new Promise(resolve => setTimeout(resolve, 1200));
      operation = await json(`/api/servers/survival/actions/${pending}`);
      if (!validOperation(operation) || operation.id !== pending) throw new Error('INVALID_RESPONSE');
    }
    blocked = operation.status !== 'completed';
    message = blocked ? 'Command outcome needs review. Check server status before another action.' : 'Command finished. Reading the actual server state…';
    await onSettled();
    if (!blocked) message = 'Owner controls connected.';
    busy = false; pending = null; update();
  }
  return {
    can: (action, state) => enabled && !busy && !blocked && (action === 'start' ? state.id === 'stopped' : ['running', 'generating'].includes(state.id)),
    message: () => message,
    // One word the page turns into a plain sentence: ready, busy, locked or readonly.
    mode: () => busy ? 'busy' : blocked || review ? 'locked' : enabled ? 'ready' : 'readonly',
    connected: () => enabled && !blocked,
    token: () => token,
    owner: () => Boolean(token),
    showFeedback: () => enabled || feedback,
    async initialize() {
      try {
        const session = await json('/api/session');
        enabled = session.controls === true && typeof session.csrf === 'string' && /^[a-f0-9]{64}$/.test(session.csrf);
        csrf = enabled ? session.csrf : '';
        // Data pages need the token even while power controls wait for a review.
        token = typeof session.csrf === 'string' && /^[a-f0-9]{64}$/.test(session.csrf) ? session.csrf : '';
        feedback = review = session.reason === 'REVIEW_REQUIRED';
        message = enabled ? 'Owner controls connected.' : session.reason === 'REVIEW_REQUIRED' ? 'A previous command needs review. Server controls are locked.' : 'Status only. Controls not connected.';
        if (session.active && enabled) await follow(session.active);
      } catch { enabled = false; feedback = true; message = 'Owner access could not be verified. Server controls are locked.'; }
      update();
    },
    async request(action, state) {
      if (!(enabled && !busy && !blocked && (action === 'start' ? state.id === 'stopped' : ['running', 'generating'].includes(state.id)))) return;
      busy = true; message = 'Sending the server request…'; update();
      const id = crypto.randomUUID();
      try {
        const operation = await json('/api/servers/survival/actions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Panel-CSRF': csrf }, body: JSON.stringify({ id, action }) });
        await follow(operation);
      } catch {
        // A lost POST response is uncertain, not a reason to repeat a power action.
        blocked = true; busy = false;
        message = 'Result unknown. Refresh status first.'; update();
        try { const operation = await json(`/api/servers/survival/actions/${id}`); if (validOperation(operation)) await follow(operation); } catch { /* Keep writes locked. */ }
      }
    },
  };
}
