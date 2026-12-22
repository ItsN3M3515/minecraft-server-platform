// A made-up Minecraft server in memory, for `npm run demo`, behind the real entrance (site-service.mjs).
// It answers in the shapes of server/data, which checks far more; nothing here proves how that behaves.
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { SAMPLE } from '../public/manage.js';

const bad = error => ({ ok: false, error });
export function createHostData({ minecraft = async () => 'stopped' } = {}) {
  const s = structuredClone(SAMPLE), seen = [];
  const day = '2026-12-01T12:00:00Z';
  const files = new Map([['server.properties', Buffer.from('# Example file\nmotd=Survival\nmax-players=20\n')], ['config/example.json', Buffer.from('{\n  "example": true\n}\n')], ['world/level.dat', Buffer.from('example')]]);
  const folders = new Set(['config', 'world', 'mods']), times = new Map();
  s.backups.snapshots = s.backups.snapshots.map((b, i) => ({ ...b, id: 'aaaaaaa' + i }));   // the entrance only takes hex ids
  const running = async () => await minecraft() === 'running';
  const log = text => { s.console.lines.push(`[${new Date().toISOString().slice(11, 19)}] [Server thread/INFO]: ${text}`); };
  const parent = p => p.split('/').slice(0, -1).join('/'), join = (a, b) => a ? `${a}/${b}` : b;
  const put = (p, data) => { files.set(p, data); times.set(p, (times.get(p) ?? 1) + 1); };
  const mtime = p => String(times.get(p) ?? 1);
  const list = path => [...[...folders].filter(f => parent(f) === path).map(f => ({ name: f.split('/').pop(), folder: true, modified: day })),
    ...[...files].filter(([f]) => parent(f) === path).map(([f, data]) => ({ name: f.split('/').pop(), size: data.length, modified: day, viewable: !f.endsWith('.dat'), editable: !f.endsWith('.dat') }))];

  const ops = {
    console: async ({ since }) => {
      const all = s.console.lines, at = Number(/^1-(\d+)$/.exec(since ?? '')?.[1] ?? NaN), reset = !(at <= all.length);
      return { ...s.console, lines: reset ? [...all] : all.slice(at), reset, running: await running(), cursor: `1-${all.length}` };
    },
    command: async ({ text }) => { if (!await running()) return bad('NOT_RUNNING'); log(`(example) received: ${text}`); return { ok: true, reply: 'Example reply.' }; },
    players: async () => ({ ...s.players, running: await running() }),
    player: ({ action, name }) => {
      const put = (key, on, row = { name }) => { s.players[key] = s.players[key].filter(p => p.name !== name); if (on) s.players[key].push(row); };
      if (action === 'allow' || action === 'unallow') put('allowlist', action === 'allow');
      if (action === 'op' || action === 'deop') put('ops', action === 'op', { name, level: 4 });
      if (action === 'ban' || action === 'pardon') put('banned', action === 'ban', { name, reason: 'Example' });
      if (action.startsWith('allowlist-')) s.players.allowlistOn = action === 'allowlist-on';
      return { ok: true };
    },
    files: ({ path }) => path && !folders.has(path) ? bad('NOT_FOUND') : { ok: true, path, level: 'world', entries: list(path) },
    read: ({ path }) => files.has(path) ? { ok: true, path, content: String(files.get(path)), editable: true, mtime: mtime(path) } : bad('NOT_FOUND'),
    write: r => { if (!files.has(r.path)) return bad('NOT_FOUND'); if (r.mtime !== mtime(r.path)) return bad('FILE_CHANGED'); put(r.path, Buffer.from(r.content)); return { ok: true, mtime: mtime(r.path) }; },
    file: ({ action, path, name }) => {
      if (action === 'mkdir') { folders.add(join(path, name)); return { ok: true }; }
      if (!files.has(path) && !folders.has(path)) return bad('NOT_FOUND');
      const to = action === 'rename' ? join(parent(path), name) : null, moved = p => p === path ? to : to + p.slice(path.length);
      for (const f of [...files.keys()].filter(f => f === path || f.startsWith(path + '/'))) { if (to) files.set(moved(f), files.get(f)); files.delete(f); }
      for (const f of [...folders].filter(f => f === path || f.startsWith(path + '/'))) { if (to) folders.add(moved(f)); folders.delete(f); }
      return { ok: true };
    },
    mods: async () => ({ ...s.mods, running: await running() }),
    'mod-toggle': ({ file, enabled }) => { const m = s.mods.mods.find(m => m.file === file); if (!m) return bad('NOT_FOUND'); m.enabled = enabled; return { ok: true }; },
    'mod-install': ({ slug }) => { s.mods.mods.push({ file: slug + '-1.0.jar', name: slug, version: '1.0', description: 'Example entry.', enabled: true, size: 1000 }); return { ok: true }; },
    updates: async () => ({ ...s.updates, running: await running() }),
    'update-plan': async () => ({ ...s.plan, running: await running() }),
    'update-switch': ({ auto }) => { s.updates.auto = auto; return { ok: true, auto }; },
    'update-now': async ({ set }) => {
      if (await running()) return bad('SERVER_RUNNING');
      if (set !== s.plan.set) return bad('PLAN_CHANGED');
      const { game, loader, mods } = s.plan;
      s.updates.history.unshift({ time: new Date().toISOString().slice(0, 19) + 'Z', event: 'installed', by: 'now', game, loader, mods });
      Object.assign(s.updates, { version: game.to, untested: true }); s.updates.state.waiting = []; s.mods.version = game.to;
      s.plan = { ...s.plan, set: null, game: { from: game.to, to: game.to }, mods: [] };
      return { ok: true, done: true };
    },
    backups: async () => ({ ...s.backups, running: await running() }),
    'backup-now': ({ label }) => { s.backups.snapshots.unshift({ ...s.backups.snapshots[0], id: 'bbbbbbb' + s.backups.snapshots.length, time: new Date().toISOString(), label: label ?? null }); return { ok: true }; },
    'backup-restore': ({ id }) => s.backups.snapshots.some(b => b.id === id) ? { ok: true } : bad('NOT_FOUND'),
    'backup-diff': ({ id }) => ({ ...s.diff, id }),
    settings: async () => ({ ...s.settings, running: await running() }),
    'settings-save': async r => { if (await running()) return bad('SERVER_RUNNING'); if (r.mtime !== s.settings.mtime) return bad('FILE_CHANGED'); Object.assign(s.settings.properties, r.values); s.settings.mtime = String(Number(r.mtime) + 1); return { ok: true, mtime: s.settings.mtime }; },
    gamerules: async () => ({ ...s.gamerules, running: await running() }),
    gamerule: ({ name, value }) => { const r = s.gamerules.rules.find(r => r.name === name); if (!r) return bad('NOT_FOUND'); r.value = value; return { ok: true }; },
    worlds: async () => ({ ...s.worlds, running: await running() }),
    'world-create': ({ op, ...w }) => { s.worlds.worlds.push({ ...w, active: false, generated: false, created: new Date().toISOString(), 'level-seed': w.seed }); return { ok: true }; },
    'world-switch': async ({ name }) => { if (await running()) return bad('SERVER_RUNNING'); if (!s.worlds.worlds.some(w => w.name === name)) return bad('NOT_FOUND'); for (const w of s.worlds.worlds) w.active = w.name === name; return { ok: true }; },
    skins: () => s.skins, pets: () => s.pets, leaderboard: () => s.leaderboard,
  };
  // Looks like the helper process: bytes into stdin, or one JSON line and then bytes out of stdout.
  function stream(request) {
    seen.push(request);
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough() });
    let code = 1; child.stdout.once('end', () => { code = 0; }).once('close', () => child.emit('close', code));
    const say = value => child.stdout.end(JSON.stringify(value) + '\n');
    if (request.op.endsWith('download')) {
      const data = request.op === 'world-download' ? Buffer.from('example world') : files.get(request.path);
      if (!data) { say(bad('NOT_FOUND')); return child; }
      child.stdout.write(JSON.stringify({ ok: true, name: request.op === 'world-download' ? 'survival.tar.gz' : request.path.split('/').pop(), size: data.length }) + '\n');
      child.stdout.end(data);
    } else {
      const parts = []; let whole = false;
      child.stdin.on('data', d => parts.push(d)).on('end', () => {
        whole = true; const data = Buffer.concat(parts);
        if (data.length !== request.size) return say(bad('UPLOAD_INCOMPLETE'));
        if (request.op === 'upload') put(join(request.path, request.name), data);
        say({ ok: true, ...(request.op === 'world-upload' ? { kept: 'world-example' } : {}) });
      }).on('close', () => { if (!whole) say(bad('UPLOAD_INCOMPLETE')); });
    }
    return child;
  }
  const readStatus = async () => { const on = await running(); return { observedAt: new Date().toISOString(), metrics: { tps: on ? 20 : null, tick: on ? 8 : null, heap: on ? 2.6 : null, heapMax: on ? 6 : null } }; };
  return { files, seen, stream, readStatus, execute: async request => { seen.push(request); return ops[request.op](request); } };
}
