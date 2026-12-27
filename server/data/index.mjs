// Everything the website's pages ask about the server. site/entrance checked the request;
// here it is carried out through the host's connection.
import { EventEmitter } from 'node:events';
import { createWriteStream, openAsBlob } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Refused } from '../hosts/errors.mjs';
import { requireSpace } from './archive-rules.mjs';
import { backupPages } from './backups.mjs';
import { boardPage } from './boards.mjs';
import { redact, tools } from './common.mjs';
import { downloadable, filePages } from './files.mjs';
import { modPages, software } from './mods.mjs';
import { playerPages, skinReader, statistics } from './players.mjs';
import { worldPages } from './worlds.mjs';

const NEEDS_FILES = ['players.manage', 'files.read', 'files.write', 'settings.edit', 'mods.edit', 'backups.view', 'backups.create', 'backups.restore', 'worlds.manage'];
// These change files, so nothing else may happen to the server meanwhile.
const ALONE = new Set(['write', 'file', 'settings-save', 'world-create', 'world-switch', 'mod-toggle', 'mod-install', 'backup-now', 'backup-restore', 'upload', 'world-upload', 'world-download']);

export function createData({ host, lock, folder, keep, patience, log = console.error, skins = skinReader() }) {
  const x = tools({ host, lock, log }), withFiles = Boolean(host.files);
  const stats = withFiles && statistics(x);
  const pages = {
    async console({ since }) {
      const running = await x.running(), now = await host.log();
      if (!now) return { lines: host.lines().map(redact), cursor: null, reset: true, running };
      const [id, at] = (since ?? '').split('-'), end = now.start + now.data.length;
      const reset = !(id === now.id && Number(at) >= now.start && Number(at) <= end);
      let from = reset ? Math.max(now.start, end - 98304) : Number(at), data = now.data.subarray(from - now.start);
      if (!reset) data = data.subarray(0, data.lastIndexOf(10) + 1);   // only whole lines; the rest comes next time
      let lines = redact(data.toString('utf8')).split(/\r?\n/);
      if (lines.at(-1) === '') lines.pop();
      if (reset) lines = lines.slice(from > 0 ? 1 : 0).slice(-400);
      return { lines, cursor: `${now.id}-${from + data.length}`, reset, running };
    },
    async command({ text }) {
      text = text.trim().replace(/^\/+/, '').trim();
      if (!text) throw new Refused('INVALID_COMMAND');
      if (/^(?:minecraft:)?(?:stop|restart)$/i.test(text.split(/\s+/)[0])) throw new Refused('USE_SERVER_CONTROLS');
      if (await x.state() !== 'online') throw new Refused('SERVER_STOPPED');
      const reply = await host.command(text);
      return { sent: true, ...(typeof reply === 'string' && reply ? { reply: redact(reply) } : {}) };
    },
    pets: async () => ({ partial: false, pets: [] }),
    updates: async () => ({ auto: false, busy: false, untested: false, version: null, state: null, history: [], running: await x.running() }),
  };
  let files, backups, worlds, about = {};
  if (withFiles) {
    let mods = null;
    backups = backupPages(x, { folder, keep, patience, mods: { list: () => mods.list() } });
    mods = modPages(x, () => backups.make({ kind: 'before-mods' }));
    files = filePages(x); worlds = worldPages(x);
    const { mods: modList, 'mod-toggle': toggle, 'mod-install': install } = mods;
    const { title, ...worldOps } = worlds, { files: list, read, write, file } = files;
    Object.assign(pages, playerPages(x, stats, skins), worldOps, { leaderboard: boardPage(x, stats), files: list, read, write, file, mods: modList, 'mod-toggle': toggle, 'mod-install': install,
      backups: backups.backups, 'backup-now': backups['backup-now'], 'backup-restore': backups['backup-restore'], 'backup-diff': backups['backup-diff'] });
  }
  /** The names shown on every page. Read at the start and after a world change. */
  async function learn() { if (withFiles) about = { world: await worlds.title().catch(() => null), loader: (await software(x).catch(() => null))?.loader }; }
  const failed = error => {
    if (error instanceof Refused) return { ok: false, error: error.code };
    log('A page failed:', error?.stack ?? error);
    return { ok: false, error: 'HOST_REFUSED' };
  };
  async function execute(request) {
    const page = pages[request.op];
    if (!page) return { ok: false, error: request.op.startsWith('update') ? 'UPDATER_MISSING' : 'FILES_UNAVAILABLE' };
    try {
      const answer = await (ALONE.has(request.op) ? lock.hold(request.op, () => page(request)) : page(request));
      if (['world-switch', 'mod-install', 'backup-restore'].includes(request.op)) await learn();
      return { ok: true, ...answer };
    } catch (error) { return failed(error); }
  }

  /** One JSON line, then bytes: uploads come in through stdin, downloads go out through stdout. */
  function stream(request) {
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough() });
    let told = false;
    const tell = value => { told = true; child.stdout.write(JSON.stringify(value) + '\n'); };
    const receive = (place, size) => new Promise((ok, no) => {
      let got = 0; const name = path.join(place, 'upload');
      child.stdin.on('data', part => { if ((got += part.length) > size) child.stdin.destroy(); });
      pipeline(child.stdin, createWriteStream(name, { flags: 'wx', mode: 0o600 })).then(() => got === size ? ok(name) : no(new Refused('UPLOAD_INCOMPLETE')), error => no(new Refused(error.code === 'ENOSPC' ? 'DISK_FULL' : 'UPLOAD_INCOMPLETE')));
    });
    const work = {
      upload: () => backups.workspace(async place => {
        await requireSpace(place, request.size);
        tell({ ok: true, ...await files.upload(request, await openAsBlob(await receive(place, request.size))) });
      }),
      'world-upload': () => backups.workspace(async place => {
        await x.mustBeOff(); await requireSpace(place, request.size * 2.2);
        const kind = /\.(zip|tar|tar\.gz|tgz)$/i.exec(request.name)[0].toLowerCase(), file = await receive(place, request.size);
        tell({ ok: true, ...await backups.worldUpload(file, kind, place) });
      }),
      async download() {
        const name = files.clean(request.path);
        if (!downloadable(name)) throw new Refused('DOWNLOAD_DENIED');
        const entry = await x.exists(name);
        if (!entry || entry.folder) throw new Refused('NOT_A_FILE');
        const from = await x.files.open(name);
        if (!from) throw new Refused('NOT_FOUND');
        tell({ ok: true, name: entry.name, ...(Number.isSafeInteger(entry.size) ? { size: entry.size } : {}) });
        await pipeline(from, child.stdout);
      },
      'world-download': () => backups.worldDownload(name => tell({ ok: true, name }), child.stdout),
    }[request.op];
    child.stdout.on('error', () => {});
    (async () => {
      let code = 0;
      try {
        await null;   // the caller starts to listen only after it has the child
        if (!withFiles) throw new Refused('FILES_UNAVAILABLE');
        await (ALONE.has(request.op) ? lock.hold(request.op, work) : work());
        if (!child.stdout.writableEnded) child.stdout.end();
      } catch (error) {
        code = 1; const answer = failed(error);
        if (told) child.stdout.destroy(); else child.stdout.end(JSON.stringify(answer) + '\n');
        child.stdin.resume();
      }
      child.emit('close', code);
    })();
    return child;
  }

  let measured = null;
  async function measure() {
    const none = { tps: null, tick: null, heap: null, heapMax: null };
    if (await x.state(false) !== 'online') return none;
    const [tick, memory] = await Promise.all([host.quiet?.('tick query').catch(() => null), host.memory?.().catch(() => null)]);
    const ms = Number(/Average time per tick: ([\d.]+) ?ms/.exec(tick ?? '')?.[1]);
    if (ms > 0) Object.assign(none, { tick: ms, tps: Math.round(Math.min(20, 1000 / ms) * 10) / 10 });
    if (memory?.used > 0) Object.assign(none, { heap: Math.round(memory.used * 10) / 10, heapMax: memory.max && Math.round(memory.max * 10) / 10 });
    return none;
  }
  return {
    execute, stream, cannot: [...new Set([...(host.cannot ?? []), ...(withFiles ? [] : NEEDS_FILES)])], about: () => about,
    learn, tidy: () => lock.hold('tidy', async () => { await backups?.tidy(); }), close: async () => { await backups?.close(); },
    async readStatus() {
      if (!measured || Date.now() - measured.at > 10000) { const at = Date.now(); measured = { at, value: measure() }; measured.value.catch(() => { measured = null; }); }
      return { observedAt: new Date(measured.at).toISOString(), metrics: await measured.value };
    },
  };
}
