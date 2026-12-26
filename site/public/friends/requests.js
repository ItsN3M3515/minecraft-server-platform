// Asking the public site (the Worker) for something. A refusal becomes an error with `code` and `text`.

const TIMEOUT_MS = 10000;

/** `csrf` gives the token of this login; `confirmIdentity` asks "is it still you?" and answers true or false. */
export function createRequests({ csrf, confirmIdentity }) {
  async function get(url) {
    const response = await fetch(url, commonOptions());
    const body = await readJson(response);
    if (!response.ok) throw refusal(body);
    return body;
  }

  async function post(url, value, isSecondTry = false) {
    const response = await fetch(url, {
      ...commonOptions(),
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf': csrf() },
      body: JSON.stringify(value),
    });
    const body = response.status === 204 ? {} : await readJson(response);

    // The site refused before doing anything, so asking again after "is it still you?" is safe.
    const needsProof = body?.error === 'CONFIRM_REQUIRED' && !isSecondTry;
    if (needsProof && await confirmIdentity()) return post(url, value, true);

    if (!response.ok) throw refusal(body);
    return body;
  }

  return { get, post };
}

function commonOptions() {
  return { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(TIMEOUT_MS) };
}

async function readJson(response) {
  try { return await response.json(); } catch { return null; }
}

function refusal(body) {
  const code = body?.error || 'SITE_NETWORK';
  return Object.assign(new Error(code), { code, text: body?.message });
}
