import { randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, openAsBlob } from 'node:fs';
import { mkdir, mkdtemp, open, readFile, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { Refused } from '../hosts/errors.mjs';
import { save } from '../config.mjs';
import { KEEP, readProperties } from './common.mjs';
import { requireSpace } from './archive-rules.mjs';
import { untar } from './tar-read.mjs';
import { tar } from './tar-write.mjs';
import { unpack } from './unpack.mjs';
import { known } from './players.mjs';
import { readRules } from './worlds.mjs';

// Everything that is not made again by itself: the worlds, the mods and the settings.
const LEFT_OUT = [KEEP, 'logs', 'crash-reports', 'libraries', 'versions', 'cache', 'bluemap', 'debug'];
const skip = name => LEFT_OUT.includes(name.split('/')[0]) || name.endsWith('/session.lock') || name.endsWith('.panel-tmp');
const SMALL = 64 << 20;

export function backupPages(x, { folder, keep = 20, patience = 60, mods }) {
  const file = id => path.join(folder, `${id}.tar.gz`), note = id => path.join(folder, `${id}.json`);
  async function notes() {
    const names = await readdir(folder).catch(error => { if (error.code === 'ENOENT') return []; throw new Refused('BACKUPS_UNAVAILABLE'); }), out = [];
    for (const n of names) if (/^[0-9a-f]{16}\.json$/.test(n)) {
      const id = n.slice(0, 16), found = await readFile(note(id), 'utf8').then(JSON.parse).catch(() => null);
      if (found && await stat(file(id)).catch(() => null)) out.push({ ...found, id });
    }
    return out.sort((a, b) => a.time < b.time ? 1 : -1);
  }
  const find = async id => (await notes()).find(n => n.id.startsWith(id)) ?? (() => { throw new Refused('NOT_FOUND'); })();
  /** What the compare page looks at. Written down with every backup. */
  async function side() {
    const props = readProperties(await x.text('server.properties') ?? ''), level = await x.level(), { mods: jars, loader } = await mods.list();
    const data = (await x.nbt(`${level}/level.dat`))?.Data, rules = readRules(await x.nbt(`${level}/data/minecraft/game_rules.dat`));
    return { mods: jars.filter(m => m.enabled).map(m => m.file), disabled: jars.filter(m => !m.enabled).map(m => m.file), properties: props, level, loader, version: data?.Version?.Name ?? null,
      days: Number.isSafeInteger(data?.Time) ? Math.floor(data.Time / 24000) : null, rules: rules && Object.fromEntries(rules.map(r => [r.name, r.value])), players: (await known(x)).map(p => p.name).sort() };
  }
  let paused = false;
  /** While people play, the world is written down first and autosave waits until the copy is done. */
  async function still(work) {
    const state = await x.state();
    if (state === 'offline') { await x.mustBeOff(); return work(); }
    if (state !== 'online') throw new Refused(state === 'unknown' ? 'STATUS_UNKNOWN' : 'ACTION_IN_PROGRESS');
    try {
      paused = true; await x.host.command('save-off');
      if (!await x.confirmed('save-all flush', /^Saved the game$/, patience)) throw new Refused('SAVE_TIMEOUT');
      return await work();
    } finally {
      for (let turn = 1; ; turn++) try { await x.host.command('save-on'); paused = false; break; } catch (error) {
        if (await x.state().catch(() => 'unknown') === 'offline') { paused = false; break; }
        if (turn === 4) { x.log('AUTOSAVE IS STILL OFF. Type save-on in the console.'); throw new Refused('AUTOSAVE_OFF'); }
        await new Promise(ok => setTimeout(ok, 2000 * turn));
      }
    }
  }
  async function* items(list) {
    for (const e of list) {
      const item = { name: e.name, folder: e.folder, time: e.modified ?? undefined, size: e.size };
      if (!e.folder && !(e.size > SMALL)) {
        // Small files are read first, so their size is what was really there.
        const data = await x.files.read(e.name, SMALL * 2);
        if (!data) continue;
        yield { ...item, size: data.length, open: () => Readable.from([data]) };
      } else yield { ...item, open: async () => await x.files.open(e.name) ?? (() => { throw new Refused('BACKUP_FAILED'); })() };
    }
  }
  const collect = async (start = '', leave = skip) => { const list = []; for await (const e of x.walk(start, leave)) list.push(e); return list; };

  async function make({ label = null, kind = null } = {}) {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const id = randomBytes(8).toString('hex'), part = `${file(id)}.part`;
    try {
      const about = await still(async () => {
        const list = await collect(), bytes = list.reduce((n, e) => n + (e.size ?? 0), 0);
        await requireSpace(folder, bytes);
        const now = await side(), files = list.filter(e => !e.folder).length;
        if (!list.some(e => e.name === `${now.level}/level.dat`)) throw new Refused('NOT_A_WORLD');
        await pipeline(Readable.from(tar(items(list))), createGzip({ level: 4 }), createWriteStream(part, { flags: 'wx', mode: 0o600 }));
        return { time: new Date().toISOString(), files, bytes, label, kind, side: now };
      });
      // A backup counts only after it was read back to the end.
      let world = false;
      const raw = createReadStream(part);
      try { for await (const e of untar(raw.on('error', () => {}).pipe(createGunzip()))) if (e.name === `${about.side.level}/level.dat`) world = true; } catch { world = false; } finally { raw.destroy(); }
      if (!world) throw new Refused('BACKUP_FAILED');
      const handle = await open(part, 'r+'); try { await handle.sync(); } finally { await handle.close(); }
      about.added = (await stat(part)).size;
      await rename(part, file(id));
      await save(note(id), about);
      for (const old of (await notes()).filter(n => !n.label && n.id !== id).slice(Math.max(0, keep - 1))) { await rm(note(old.id)); await rm(file(old.id)); }
      return id;
    } catch (error) {
      await rm(part, { force: true });
      if (!(error instanceof Refused)) x.log('Backup failed:', error.message);
      throw error instanceof Refused ? error : new Refused('BACKUP_FAILED');
    }
  }

  async function upload(local, name) {
    if (!(await stat(local)).isDirectory()) return x.files.put(name, await openAsBlob(local));
    await x.files.mkdir(name);
    for (const e of await readdir(local)) await upload(path.join(local, e), `${name}/${e}`);
  }
  /** Puts a file or folder from this computer in the place of the one on the server. A checked backup exists already. */
  async function replace(local, name) {
    const old = await x.exists(name);
    if (x.files.slowMove) {
      try { if (old) await x.files.remove(name); await upload(local, name); } catch (error) { x.log('Replacing failed:', error.message); throw new Refused('ONLY_PARTLY'); }
      return;
    }
    const mark = randomBytes(4).toString('hex'), next = `${KEEP}/next-${mark}`, before = `${KEEP}/before-${mark}`;
    await x.folder(KEEP);
    try {
      await upload(local, next);
      await x.mustBeOff();
      if (old) await x.files.move(name, before);
      try { await x.files.move(next, name); } catch (error) {
        if (old) await x.files.move(before, name).catch(() => { x.log(`The old ${name} is in ${before}`); throw new Refused('ONLY_PARTLY'); });
        throw error;
      }
    } catch (error) { await x.files.remove(next).catch(() => {}); throw error; }
    if (old) await x.files.remove(before).catch(() => x.log(`${before} could not be removed`));
  }
  async function workspace(work) {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const place = await mkdtemp(path.join(folder, 'work-'));
    try { return await work(place); } finally { await rm(place, { recursive: true, force: true }); }
  }

  return {
    make, workspace,
    /** At the start: what a backup or a restore left behind when the website was cut off. */
    async tidy() { for (const n of await readdir(folder).catch(() => [])) if (/^(?:[0-9a-f]{16}\.tar\.gz\.part|work-[A-Za-z0-9]{6})$/.test(n)) await rm(path.join(folder, n), { recursive: true, force: true }); },
    /** The website closes: a backup that is cut off here must not leave autosave off. */
    async close() { if (paused) await x.host.command('save-on').catch(() => x.log('AUTOSAVE IS STILL OFF. Type save-on in the console.')); },
    async backups() {
      return { snapshots: (await notes()).map(({ side: _, ...n }) => ({ ...n, id: n.id.slice(0, 8), keep: Boolean(n.label) })), running: await x.running(), history: [], update: null, damage: [], auto: false };
    },
    async 'backup-now'({ label }) { await make({ label: label ?? null }); return { done: true }; },
    async 'backup-restore'({ id, full = false }) {
      await x.mustBeOff();
      const chosen = await find(id), level = chosen.side.level;
      return workspace(async place => {
        await unpack(file(chosen.id), '.tar.gz', place, name => full || name.split('/')[0] === level);
        if (!await stat(path.join(place, level, 'level.dat')).catch(() => null)) throw new Refused('NOT_IN_BACKUP');
        await make({ kind: 'before-restore' });
        // server.properties last: until then the server still points at the world it had.
        const names = (await readdir(place)).sort((a, b) => (a === 'server.properties') - (b === 'server.properties'));
        for (const name of names) { await x.mustBeOff(); await replace(path.join(place, name), name); }
        return { done: true };
      }).catch(error => { if (error instanceof Refused) throw error; x.log('Restore failed:', error.message); throw new Refused('RESTORE_FAILED'); });
    },
    async 'backup-diff'({ id }) {
      const then = (await find(id)).side, now = await side();
      if (!then) throw new Refused('BACKUP_UNREADABLE');
      const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]).sort().slice(0, 40), pair = k => ({ then: then[k], now: now[k] }), without = (a, b) => a.filter(v => !b.includes(v));
      return { id, version: pair('version'), loader: pair('loader'), world: pair('level'), days: pair('days'), modsAdded: without(now.mods, then.mods), modsRemoved: without(then.mods, now.mods), modsDisabled: without(now.disabled, then.disabled),
        settings: changed(then.properties, now.properties).map(key => ({ key, then: then.properties[key] ?? null, now: now.properties[key] ?? null })),
        rules: then.rules && now.rules ? changed(then.rules, now.rules).map(name => ({ name, then: then.rules[name] ?? null, now: now.rules[name] ?? null })) : null, newPlayers: without(now.players, then.players) };
    },
    async worldUpload(archive, kind, place) {
      const inside = path.join(place, 'world');
      await mkdir(inside);
      await unpack(archive, kind, inside, name => !name.startsWith('__MACOSX/') && !name.endsWith('/session.lock') && name !== 'session.lock');
      let world = inside;
      if (!await stat(path.join(world, 'level.dat')).catch(() => null)) {
        const folders = (await readdir(inside, { withFileTypes: true })).filter(e => e.isDirectory() && !e.name.startsWith('.'));
        world = folders.length === 1 ? path.join(inside, folders[0].name) : inside;
        if (!await stat(path.join(world, 'level.dat')).catch(() => null)) throw new Refused('NOT_A_WORLD');
      }
      const level = await x.level();
      if (await x.exists(`${level}/level.dat`)) {
        const id = await make({ kind: 'before-upload' });
        await replace(world, level);
        return { kept: `backup ${id.slice(0, 8)}` };
      }
      // Without level.dat no backup can be made, so what is there is moved aside.
      const kept = await x.exists(level) ? await x.keep(level, 'replaced') : null;
      try { await replace(world, level); } catch (error) { if (kept && !await x.exists(level).catch(() => true)) await x.files.move(kept, level).catch(() => {}); throw error; }
      return { kept };
    },
    /** The world as one .tar, sent while it is read. ready: called when the first bytes can go. */
    async worldDownload(ready, out) {
      await still(async () => {
        const level = await x.level(), list = await collect(level);
        if (!list.some(e => e.name === `${level}/level.dat`)) throw new Refused('NOT_A_WORLD');
        ready(`${level}-${new Date().toISOString().slice(0, 10)}.tar`);
        await pipeline(Readable.from(tar(items(list))), out);
      });
    },
  };
}
