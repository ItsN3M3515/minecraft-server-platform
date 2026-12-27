// The daily clean-up: what has expired goes, and records are kept for 90 days.
const DAY = 86400000;
const KEPT = 90 * DAY;

export async function purge(env, now) {
  const oldest = now - KEPT;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(now),
    env.DB.prepare('DELETE FROM logins WHERE at < ?').bind(oldest),
    env.DB.prepare('DELETE FROM limits WHERE resets < ?').bind(now),
    env.DB.prepare('DELETE FROM checks WHERE expires < ?').bind(now),
    env.DB.prepare('DELETE FROM player_codes WHERE expires < ?').bind(now),
    env.DB.prepare('DELETE FROM audit WHERE at < ?').bind(oldest),
    env.DB.prepare('DELETE FROM actions WHERE active IS NULL AND created < ?').bind(oldest),
  ]);
}
