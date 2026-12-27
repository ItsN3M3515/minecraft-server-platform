// The last thing the host reported on each subject, and what the site may claim from it.

/** The host reports every few seconds; older than this, its last word says nothing about now. */
const FRESH = 90000;

export async function readFact(env, key) {
  const row = await env.DB.prepare('SELECT value, observed, received FROM facts WHERE key = ?').bind(key).first();
  return row ? { value: JSON.parse(row.value), observed: row.observed, received: row.received } : null;
}

// Older readings never replace newer ones, and an unchanged one is rewritten only
// every `every` ms, to stay far below the free plan's daily row writes.
export async function writeFact(env, key, value, observed, now, every = 0) {
  await env.DB.prepare(`INSERT INTO facts (key, value, observed, received) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (key) DO UPDATE SET value = ?2, observed = ?3, received = ?4
    WHERE ?3 >= facts.observed AND (facts.value <> ?2 OR ?4 - facts.received >= ?5)`)
    .bind(key, JSON.stringify(value), observed, now, every).run();
}

/** What the site may claim right now. No report and no goodbye means unknown, never "off". */
export async function serverState(env, now) {
  const row = await readFact(env, 'status');
  if (!row) return withoutReport('unknown', null);
  const { value, received } = row;
  if (value.leaving) return withoutReport('asleep', received);
  if (now - received > FRESH) return withoutReport('unknown', received);

  return {
    state: value.state,
    players: value.players && { online: value.players.online, max: value.players.max },
    names: value.players?.names || [],
    heard: received,
    host: 'awake',
  };
}

/** The host is asleep, or nobody knows, and then the same is true of Minecraft. */
const withoutReport = (state, heard) => ({ state, players: null, names: [], heard, host: state });
