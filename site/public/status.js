// Public read-only contract. No command, hostname override, credentials or writes.
const statuses = ['running', 'generating', 'starting', 'stopped', 'unavailable'];
export function validateStatus(value, now = Date.now()) {
  if (!value || value.schemaVersion !== 1 || value.readOnly !== true || value.serverId !== 'survival' || !statuses.includes(value.status)) throw new Error('Invalid status response');
  if (!Array.isArray(value.errors) || !value.errors.every(c => typeof c === 'string' && /^[A-Z_]{1,40}$/.test(c))) throw new Error('Invalid reading errors');
  for (const key of ['observedAt', 'lastSuccessAt']) if (value[key] != null && (!Number.isFinite(Date.parse(value[key])) || Date.parse(value[key]) > now + 5000)) throw new Error('Invalid status time');
  for (const key of ['online', 'maxPlayers', 'tps', 'tick', 'heap', 'heapMax']) {
    const n = value.metrics?.[key];
    if (n !== null && (!Number.isFinite(n) || n < 0)) throw new Error('Invalid reading');
  }
  if (value.metrics.online !== null && (!Number.isInteger(value.metrics.online) || value.metrics.online > 10000)) throw new Error('Invalid player count');
  if (value.metrics.maxPlayers !== null && (!Number.isInteger(value.metrics.maxPlayers) || value.metrics.maxPlayers > 10000 || value.metrics.online > value.metrics.maxPlayers)) throw new Error('Invalid player limit');
  if (['stopped', 'starting', 'unavailable'].includes(value.status) && (Object.values(value.metrics).some(n => n !== null) || value.players !== null || value.generation !== null)) throw new Error('Inactive state contains live readings');
  if (value.status === 'unavailable' && (value.observedAt !== null || value.expiresAt !== null)) throw new Error('Unavailable state claims a current read');
  if (value.status !== 'unavailable') {
    const at = Date.parse(value.observedAt), expiry = Date.parse(value.expiresAt);
    if (!Number.isFinite(at) || !Number.isFinite(expiry) || at > now + 5000 || expiry <= at || expiry - at > 45000) throw new Error('Invalid reading time');
  }
  if (value.players !== null && (!Array.isArray(value.players) || value.players.length !== value.metrics.online || !value.players.every(n => typeof n === 'string' && /^[A-Za-z0-9_]{1,16}$/.test(n)))) throw new Error('Invalid player list');
  for (const key of ['overworld', 'nether', 'end']) {
    const n = value.generation?.[key]?.percent;
    if (n != null && (!Number.isFinite(n) || n < 0 || n > 100)) throw new Error('Invalid generation progress');
  }
  if (value.version != null && !/^[0-9A-Za-z.+-]{1,20}$/.test(value.version)) throw new Error('Invalid version');
  return value;
}
export function statusView(snapshot, now = Date.now()) {
  const stale = snapshot?.status !== 'unavailable' && snapshot?.expiresAt && now >= Date.parse(snapshot.expiresAt);
  const status = !snapshot || stale ? 'unavailable' : snapshot.status;
  const m = ['running', 'generating'].includes(status) ? snapshot.metrics : {};
  const generation = status === 'unavailable' ? null : snapshot.generation;
  const labels = { running: ['Running', 'green', 'Online.'], generating: ['Generating', 'amber', 'Pre-generating the world.'], starting: ['Starting', 'amber', 'Starting.'], stopped: ['Stopped', 'muted', 'Stopped.'], unavailable: [stale ? 'Stale readings' : 'Unavailable', 'muted', stale ? 'Last reading expired.' : 'Status unknown.'] };
  const [short, tone, description] = labels[status];
  return { id: status, label: short, short, tone, description, stale: Boolean(stale),
    online: m.online ?? null, maxPlayers: m.maxPlayers ?? null,
    tps: m.tps == null ? null : m.tps.toFixed(1), tick: m.tick == null ? null : String(m.tick),
    heap: m.heap == null ? null : m.heap.toFixed(1), heapMax: m.heapMax == null ? null : m.heapMax.toFixed(1),
    version: status === 'unavailable' ? null : snapshot.version ?? null,
    progress: generation?.overworld?.percent ?? null, generation,
    players: status === 'unavailable' ? null : snapshot.players,
    hint: '' };
}

// Compare consecutive complete observations only. Lost permission or a stale
// reading cannot tell us that somebody left.
export function worldEvents(before, after) {
  if (!before || !after || [before.id, after.id].includes('unavailable')) return [];
  if (before.id !== after.id) {
    const label = { running: 'Server online', starting: 'Server starting', stopped: 'Server stopped', generating: 'World generating' };
    return label[after.id] ? [label[after.id]] : [];
  }
  const complete = s => Array.isArray(s.players) && s.online === s.players.length;
  if (!complete(before) || !complete(after)) return [];
  const names = s => new Map(s.players.map(name => [name.toLowerCase(), name]));
  const old = names(before), next = names(after), events = [];
  for (const [key, name] of old) if (!next.has(key)) events.push(name + ' left');
  for (const [key, name] of next) if (!old.has(key)) events.push(name + ' joined');
  return events;
}
