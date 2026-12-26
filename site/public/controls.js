// The owner's start, stop and restart buttons: which are allowed, sending a command, following it to its end.

const ACTIONS_ADDRESS = '/api/servers/survival/actions';
const REQUEST_LIMIT_MS = 10000;
const FOLLOW_EVERY_MS = 1200;

const POWER_ACTIONS = ['start', 'stop', 'restart'];
const OPERATION_STATUSES = ['pending', 'completed', 'uncertain'];

const NOT_CONNECTED = 'Status only. Controls not connected.';
const CONNECTED = 'Owner controls connected.';

/** Example mode never calls initialize, so it can never send a command. */
export function createControls({ onChange, onSettled }) {
  let enabled = false;
  let busy = false;
  let blocked = false;       // the last command has no certain outcome
  let needsReview = false;   // the server still holds an older command without a certain outcome
  let sessionFailed = false;
  let token = '';
  let message = NOT_CONNECTED;

  function show(newMessage) {
    message = newMessage;
    onChange();
  }

  async function initialize() {
    let running = null;
    try {
      const session = await requestJson('/api/session');
      readSession(session);
      running = session.active;
    } catch {
      enabled = false;
      sessionFailed = true;
      message = 'Owner access could not be verified. Server controls are locked.';
    }
    if (running && enabled) await followOrRecover(running.id, () => running);
    onChange();
  }

  function readSession(session) {
    // Data pages need the token even while the buttons wait for a review.
    token = isToken(session.csrf) ? session.csrf : '';
    enabled = session.controls === true && token !== '';
    needsReview = session.reason === 'REVIEW_REQUIRED';
    sessionFailed = false;

    if (enabled) message = CONNECTED;
    else if (needsReview) message = 'A previous command needs review. Server controls are locked.';
    else message = NOT_CONNECTED;
  }

  function canRun(action, serverState) {
    if (!enabled || busy || blocked) return false;
    if (action === 'start') return serverState.id === 'stopped';
    return ['running', 'generating'].includes(serverState.id);
  }

  async function request(action, serverState) {
    if (!canRun(action, serverState)) return;

    busy = true;
    show('Sending the server request…');

    const id = crypto.randomUUID();
    await followOrRecover(id, () => sendCommand(id, action, token));
  }

  async function followOrRecover(id, readOperation) {
    try {
      await follow(await readOperation());
    } catch {
      await recoverLostAnswer(id);
    }
  }

  // The command may have run although its answer was lost, so it is looked up and never sent again.
  async function recoverLostAnswer(id) {
    lockAsUnknown();
    try {
      const operation = await requestJson(`${ACTIONS_ADDRESS}/${id}`);
      if (isOperation(operation)) await follow(operation);
    } catch {
      lockAsUnknown();
    }
  }

  function lockAsUnknown() {
    blocked = true;
    busy = false;
    show('Result unknown. Refresh status first.');
  }

  async function follow(operation) {
    if (!isOperation(operation)) throw new Error('INVALID_RESPONSE');

    busy = true;
    show(`Server ${operation.action} requested. Waiting for the command result…`);

    const finished = await waitUntilFinished(operation);
    blocked = finished.status !== 'completed';
    message = blocked
      ? 'Command outcome needs review. Check server status before another action.'
      : 'Command finished. Reading the actual server state…';
    await onSettled();

    busy = false;
    show(blocked ? message : CONNECTED);
  }

  // One word the page turns into a plain sentence.
  function mode() {
    if (busy) return 'busy';
    if (blocked || needsReview) return 'locked';
    return enabled ? 'ready' : 'readonly';
  }

  return {
    initialize,
    request,
    can: canRun,
    mode,
    message: () => message,
    connected: () => enabled && !blocked,
    token: () => token,
    owner: () => token !== '',
    showFeedback: () => enabled || needsReview || sessionFailed,
  };
}

function sendCommand(id, action, token) {
  return requestJson(ACTIONS_ADDRESS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Panel-CSRF': token },
    body: JSON.stringify({ id, action }),
  });
}

async function waitUntilFinished(operation) {
  let latest = operation;
  while (latest.status === 'pending') {
    await new Promise(resolve => setTimeout(resolve, FOLLOW_EVERY_MS));
    latest = await requestJson(`${ACTIONS_ADDRESS}/${operation.id}`);
    if (!isOperation(latest) || latest.id !== operation.id) throw new Error('INVALID_RESPONSE');
  }
  return latest;
}

async function requestJson(address, options = {}) {
  const response = await fetch(address, { cache: 'no-store', signal: AbortSignal.timeout(REQUEST_LIMIT_MS), ...options });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'REQUEST_FAILED');
  return body;
}

function isToken(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

function isOperation(value) {
  return value
    && /^[0-9a-f-]{36}$/.test(value.id)
    && POWER_ACTIONS.includes(value.action)
    && OPERATION_STATUSES.includes(value.status);
}
