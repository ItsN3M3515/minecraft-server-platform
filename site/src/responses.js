// How the site answers: never cached, never framed, and refusals in one shape.
import { ERRORS } from './messages.js';

export const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
};

export const json = (value, { status = 200, cookies = [] } = {}) => Response.json(value, { status, headers: withCookies(cookies) });
export const done = (cookies = []) => new Response(null, { status: 204, headers: withCookies(cookies) });
export const refuse = (code, status) => json({ error: code, message: ERRORS[code] }, { status });

export function redirect(to, cookies) {
  const headers = withCookies(cookies);
  headers.set('location', to);
  return new Response(null, { status: 302, headers });
}

function withCookies(cookies) {
  const headers = new Headers(HEADERS);
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return headers;
}
