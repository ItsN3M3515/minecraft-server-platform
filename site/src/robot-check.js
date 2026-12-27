// Cloudflare Turnstile, when both its keys are configured. Then no answer means no entry.
import { Refused } from './refused.js';

const VERIFY_ADDRESS = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const LONGEST_TOKEN = 2048;
const ANSWER_WITHIN_MS = 8000;

/** `action` is the page the check was made for, so one answer can't be used on another page. */
export async function requireHuman(visit, token, action) {
  const { env, url } = visit;
  const isConfigured = env.TURNSTILE_SECRET || env.TURNSTILE_SITE_KEY;
  if (!isConfigured) return;
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) throw new Error('TURNSTILE_NOT_CONFIGURED');
  if (typeof token !== 'string' || !token || token.length > LONGEST_TOKEN) throw new Refused('CHECK_FAILED', 403);

  const result = await askTurnstile(visit, token);
  const isForThisPage = result?.hostname === url.hostname && result.action === action;
  if (result?.success !== true || !isForThisPage) throw new Refused('CHECK_FAILED', 403);
}

async function askTurnstile({ request, env }, token) {
  const address = request.headers.get('cf-connecting-ip');
  const question = { secret: env.TURNSTILE_SECRET, response: token, ...(address ? { remoteip: address } : {}) };
  try {
    const answer = await fetch(env.TURNSTILE_VERIFY || VERIFY_ADDRESS, {
      method: 'POST',
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(question),
    });
    return await answer.json();
  } catch {
    throw new Refused('CHECK_DOWN', 503);
  }
}
