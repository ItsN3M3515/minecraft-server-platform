import { Refused } from '../hosts/errors.mjs';
import { NAME, UUID, join, setProperties } from './common.mjs';
import { statsFolders, travel } from './boards.mjs';

const COMMANDS = { allow: 'whitelist add', unallow: 'whitelist remove', op: 'op', deop: 'deop', kick: 'kick', ban: 'ban', pardon: 'pardon', 'allowlist-on': 'whitelist on', 'allowlist-off': 'whitelist off' };
const FILES = { allow: 'whitelist.json', unallow: 'whitelist.json', op: 'ops.json', deop: 'ops.json', ban: 'banned-players.json', pardon: 'banned-players.json' };
const whole = v => Number.isSafeInteger(v) && v > 0 ? v : 0;

/** usercache.json holds the last login plus one month. Step back; anything unreadable stays unknown. */
export function lastLogin(expires) {
  const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d:\d\d:\d\d) ([+-]\d{4})$/.exec(expires ?? '');
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return null;
  const year = m[2] === '01' ? +m[1] - 1 : +m[1], month = m[2] === '01' ? 12 : +m[2] - 1, day = Math.min(+m[3], new Date(Date.UTC(year, month, 0)).getUTCDate());
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${m[4]} ${m[5]}`;
}
export const known = async x => (await x.list('usercache.json')).filter(e => NAME.test(e.name) && UUID.test(e.uuid)).slice(0, 200).map(e => ({ name: e.name, uuid: e.uuid, lastSeen: lastLogin(e.expiresOn) }));

/** Statistics are one file per player. Hosts limit how often you may ask, so they are read again after five minutes. */
export function statistics(x, minutes = x.host.every > 5000 ? 5 : 0.25) {
  let kept = null;
  return async level => {
    if (kept?.level === level && Date.now() - kept.at < minutes * 60000) return kept.found;
    const work = (async () => {
      const found = new Map(), waiting = [];
      for (const folder of statsFolders(level)) for (const e of await x.files.entries(folder) ?? []) {
        const uuid = e.name.toLowerCase().replace(/\.json$/, '');
        if (!e.folder && e.name.endsWith('.json') && UUID.test(uuid) && !found.has(uuid) && found.size < 500) { found.set(uuid, null); waiting.push([uuid, join(folder, e.name)]); }
      }
      await Promise.all(Array.from({ length: 4 }, async () => {
        for (let next; (next = waiting.shift());) try { const stats = JSON.parse(await x.text(next[1]))?.stats; if (stats && typeof stats === 'object') found.set(next[0], stats); } catch (error) { if (error instanceof Refused) throw error; /* one damaged file */ }
      }));
      return found;
    })();
    kept = { level, at: Date.now(), found: work };
    work.catch(() => { kept = null; });
    return work;
  };
}

async function lookup(name) {
  let found;
  try { found = await (await fetch(`https://api.minecraftservices.com/minecraft/profile/lookup/name/${name}`, { signal: AbortSignal.timeout(8000), redirect: 'error' })).json(); } catch { throw new Refused('PLAYER_NOT_FOUND'); }
  if (!/^[0-9a-f]{32}$/.test(found?.id) || !NAME.test(found.name)) throw new Refused('PLAYER_NOT_FOUND');
  return { uuid: found.id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'), name: found.name };
}

export function playerPages(x, stats, skins) {
  return {
    async players() {
      const [props, seen, allowed, ops, banned, ips] = await Promise.all([x.properties(), known(x), x.list('whitelist.json'), x.list('ops.json'), x.list('banned-players.json'), x.list('banned-ips.json')]);
      const all = await stats(await x.level()), people = new Map();
      for (const e of [...allowed, ...ops, ...banned, ...seen]) if (NAME.test(e.name) && !people.has(e.name.toLowerCase())) people.set(e.name.toLowerCase(), { name: e.name, uuid: e.uuid });
      const pick = (list, ...keys) => list.map(e => Object.fromEntries(['name', 'uuid', ...keys].map(k => [k, e[k]])));
      return { allowlist: pick(allowed), ops: pick(ops, 'level'), banned: pick(banned, 'reason', 'created', 'source'), bannedIps: ips.length,
        allowlistOn: props['white-list'] === 'true', enforceAllowlist: props['enforce-whitelist'] === 'true', running: await x.running(),
        people: [...people.values()].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())).map(p => {
          const s = all.get(String(p.uuid).toLowerCase()), c = s?.['minecraft:custom'] ?? {}, n = k => whole(c['minecraft:' + k]);
          return { ...p, lastSeen: seen.find(e => e.uuid === p.uuid)?.lastSeen ?? null,
            stats: s ? { playHours: Math.round((n('play_time') || n('play_one_minute')) / 7200) / 10, deaths: n('deaths'), mobKills: n('mob_kills'), playerKills: n('player_kills'), distanceKm: Math.round(travel(n) / 10000) / 10, jumps: n('jump') } : null };
        }) };
    },
    async player({ action, name }) {
      const state = await x.state();
      if (state === 'online') {
        await x.host.command(`${COMMANDS[action]}${name ? ' ' + name : ''}`);
        if (action.startsWith('allowlist-')) await x.host.command('whitelist reload');
        return { done: true, via: 'console' };
      }
      if (action === 'kick') throw new Refused('SERVER_STOPPED');
      // Off: edit the files the server reads at its next start.
      return x.lock.hold('player', async () => {
        await x.mustBeOff();
        if (action.startsWith('allowlist-')) {
          const text = await x.text('server.properties');
          if (text === null) throw new Refused('SETTINGS_UNAVAILABLE');
          await x.files.put('server.properties', Buffer.from(setProperties(text, { 'white-list': String(action === 'allowlist-on') })));
          return { done: true, via: 'file' };
        }
        const found = ['allow', 'op', 'ban'].includes(action) ? await lookup(name) : null, file = FILES[action];
        const rest = (await x.list(file, true)).filter(e => String(e.name).toLowerCase() !== name.toLowerCase());
        if (found) rest.push({ ...found, ...(action === 'op' ? { level: 4, bypassesPlayerLimit: false } : {}),
          ...(action === 'ban' ? { created: new Date().toISOString().slice(0, 19).replace('T', ' ') + ' +0000', source: 'Website', expires: 'forever', reason: 'Banned by the owner' } : {}) });
        await x.files.put(file, Buffer.from(JSON.stringify(rest, null, 2) + '\n'));
        return { done: true, via: 'file' };
      });
    },
    async skins() { return { players: await skins(await known(x)) }; },
  };
}

/** Each player's own skin, from Mojang's public profile service. Players without one keep the drawn face. */
export function skinReader() {
  const kept = new Map();
  const get = async (url, limit = 65536) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' }), data = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
    if (!data || data.length > limit) throw new Error('no answer');
    return data;
  };
  async function skin(uuid) {
    const profile = JSON.parse(await get(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid.replaceAll('-', '')}`));
    const value = profile.properties?.find(p => p?.name === 'textures')?.value, found = JSON.parse(Buffer.from(value, 'base64').toString()).textures?.SKIN;
    if (!found) return { skin: null, slim: false };
    const id = /^https?:\/\/textures\.minecraft\.net\/texture\/([0-9a-f]{32,80})$/.exec(found.url)?.[1];
    const png = await get(`https://textures.minecraft.net/texture/${id}`);
    if (png.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n' || png.readUInt32BE(16) !== 64 || ![32, 64].includes(png.readUInt32BE(20))) throw new Error('not a skin');
    return { skin: 'data:image/png;base64,' + png.toString('base64'), slim: found.metadata?.model === 'slim' };
  }
  return async people => {
    const until = Date.now() + 12000;
    for (const p of people) {
      let have = kept.get(p.uuid);
      if ((!have || Date.now() > have.again) && Date.now() < until) {
        have = await skin(p.uuid).then(s => ({ ...s, again: Date.now() + 6 * 3600000 }), () => ({ skin: null, slim: false, ...have, again: Date.now() + 1800000 }));
        kept.set(p.uuid, have);
      }
      Object.assign(p, { skin: have?.skin ?? null, slim: have?.slim ?? false });
    }
    return people;
  };
}
