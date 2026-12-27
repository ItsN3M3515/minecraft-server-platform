// Counts tries per key, so guessing and hammering stop.
const DEFAULT_TRIES = 10;
const DEFAULT_WINDOW = 10 * 60000;

/** Counts this try. Gives true when there have been more than `max` in the window. */
export async function limited(env, key, now, max = DEFAULT_TRIES, window = DEFAULT_WINDOW) {
  const row = await env.DB.prepare('SELECT count, resets FROM limits WHERE key = ?').bind(key).first();
  const isFull = row && row.resets > now && row.count >= max;
  if (isFull) return true;   // costs no write, so hammering is cheap to refuse

  const after = await env.DB.prepare(`INSERT INTO limits (key, count, resets) VALUES (?1, 1, ?2)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN resets <= ?3 THEN 1 ELSE count + 1 END,
      resets = CASE WHEN resets <= ?3 THEN ?2 ELSE resets END
    RETURNING count`).bind(key, now + window, now).first();
  return after.count > max;
}

export async function forgetTries(env, key) {
  await env.DB.prepare('DELETE FROM limits WHERE key = ?').bind(key).run();
}
