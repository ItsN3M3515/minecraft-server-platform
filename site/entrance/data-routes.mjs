// Server data over HTTP: reads, writes, uploads and downloads. The caller has already
// decided who is asking; the owner panel and the public site share everything after that.
// GET reads, POST writes.
const DATA_GET = { console: ['console', ['since']], players: ['players', []], files: ['files', ['path']], 'files/content': ['read', ['path']], mods: ['mods', []], backups: ['backups', []], settings: ['settings', []], worlds: ['worlds', []], leaderboard: ['leaderboard', []],
  gamerules: ['gamerules', []], skins: ['skins', []], pets: ['pets', []], 'backups/diff': ['backup-diff', ['id']], updates: ['updates', []], 'updates/plan': ['update-plan', []] };
const DATA_POST = { console: body => ({ op: 'command', text: body.text }), players: body => ({ op: 'player', ...body }), 'files/content': body => ({ op: 'write', ...body }),
  'files/action': body => ({ op: 'file', ...body }), settings: body => ({ op: 'settings-save', ...body }), gamerules: body => ({ op: 'gamerule', ...body }),
  mods: body => 'slug' in body ? { op: 'mod-install', ...body } : { op: 'mod-toggle', ...body }, backups: body => 'id' in body ? { op: 'backup-restore', id: body.id, ...('full' in body ? { full: body.full } : {}) } : 'label' in body ? { op: 'backup-now', label: body.label } : { op: 'backup-now' },
  worlds: body => 'title' in body ? { op: 'world-create', ...body } : { op: 'world-switch', ...body },
  updates: body => 'auto' in body ? { op: 'update-switch', ...body } : { op: 'update-now', ...body } };
// File and world uploads (raw bytes) and downloads.
const UPLOADS = { 'files/upload': [['path', 'name'], (q, size) => ({ op: 'upload', path: q.path ?? '', name: q.name, size })], 'world/upload': [['name'], (q, size) => ({ op: 'world-upload', name: q.name, size })] };
const DOWNLOADS = { 'files/download': [['path'], q => ({ op: 'download', path: q.path })], 'world/download': [[], () => ({ op: 'world-download' })] };
function query(url, keys) {
  const out = {};
  for (const [key, value] of url.searchParams) { if (!keys.includes(key) || key in out) return null; out[key] = value; }
  return out;
}
// The helper answers one JSON line first; after an ok line the bytes are the file.
function pipeDownload(child, res, send, security) {
  return new Promise(resolve => {
    let head = Buffer.alloc(0), started = false;
    const stop = () => child.stdout.destroy();
    res.on('close', () => { if (!res.writableFinished) stop(); });
    child.stdout.on('data', chunk => {
      if (started) { if (!res.write(chunk)) { child.stdout.pause(); res.once('drain', () => child.stdout.resume()); } return; }
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf(10);
      if (end < 0) { if (head.length > 4096) { stop(); send(502, { ok: false, error: 'COMMAND_FAILED' }); } return; }
      let info; try { info = JSON.parse(head.subarray(0, end).toString('utf8')); } catch { info = { ok: false, error: 'COMMAND_FAILED' }; }
      if (!info?.ok) { stop(); send(409, { ok: false, error: String(info?.error || 'COMMAND_FAILED') }); return; }
      started = true;
      const name = String(info.name || 'download').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120) || 'download';
      res.writeHead(200, { ...security, 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"`, ...(Number.isSafeInteger(info.size) ? { 'Content-Length': info.size } : {}) });
      const rest = head.subarray(end + 1); if (rest.length) res.write(rest);
    });
    child.on('close', code => {
      // A helper that fails mid-file ends the connection, so the browser marks the download failed.
      if (!started) { if (!res.headersSent) send(503, { ok: false, error: 'COMMAND_FAILED' }); } else if (code === 0) res.end(); else res.destroy();
      resolve();
    });
  });
}
function pipeUpload(child, req) {
  return new Promise(resolve => {
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', part => { out += part; if (out.length > 100000) child.stdout.destroy(); });
    child.stdin.on('error', () => {});   // the helper may refuse and exit before the upload ends
    req.pipe(child.stdin);
    req.on('close', () => { if (!req.complete) child.stdin.destroy(); });
    child.on('close', () => { try { resolve(JSON.parse(out)); } catch { resolve({ ok: false, error: 'COMMAND_FAILED' }); } });
  });
}
/** Answers one data request. False means the route is not a data route and nothing was sent. */
export async function dataRoutes(x) { return (await answer(x)) !== false; }
async function answer({ req, res, url, route, data, send, security, mayWrite, mayDownload, mayBody = () => null }) {
  if (route && Object.hasOwn(DOWNLOADS, route) && req.method === 'GET') {
    const denied = mayDownload(); if (denied) return send(403, { error: denied });
    const q = query(url, DOWNLOADS[route][0]); if (!q) return send(400, { error: 'PARAMETERS_DENIED' });
    const child = data.stream(DOWNLOADS[route][1](q));
    if (!child) return send(400, { ok: false, error: 'INVALID_REQUEST' });
    return await pipeDownload(child, res, send, security);
  }
  if (route && Object.hasOwn(UPLOADS, route) && req.method === 'POST') {
    const denied = mayWrite(); if (denied) return send(403, { error: denied });
    if (req.headers['content-type'] !== 'application/octet-stream') return send(415, { error: 'BYTES_REQUIRED' });
    const size = Number(req.headers['content-length']);
    if (!req.headers['content-length'] || !Number.isSafeInteger(size)) return send(411, { error: 'LENGTH_REQUIRED' });
    const q = query(url, UPLOADS[route][0]); if (!q) return send(400, { error: 'PARAMETERS_DENIED' });
    const child = data.stream(UPLOADS[route][1](q, size));
    if (!child) return send(400, { ok: false, error: 'INVALID_REQUEST' });
    req.socket.setTimeout(120000, () => req.socket.destroy());   // stalled uploads only; long ones are fine
    req.once('end', () => req.socket.setTimeout(0));   // unpacking a world can take longer than that
    const result = await pipeUpload(child, req);
    res.setHeader('Connection', 'close');
    return send(result?.ok ? 200 : 409, result);
  }
  const readRoute = route && Object.hasOwn(DATA_GET, route) ? DATA_GET[route] : null;
  if (readRoute && ['GET', 'HEAD'].includes(req.method)) {
    const request = { op: readRoute[0] };
    for (const [key, value] of url.searchParams) {
      if (!readRoute[1].includes(key) || key in request) return send(400, { error: 'PARAMETERS_DENIED' });
      request[key] = value;
    }
    if (readRoute[1].includes('path') && !('path' in request)) request.path = '';
    if (req.method === 'HEAD') return send(200, {});
    const result = await data.call(request);
    return send(result.code, result.value);
  }
  if (req.method === 'POST' && route && Object.hasOwn(DATA_POST, route)) {
    if (url.search) return send(400, { error: 'PARAMETERS_DENIED' });
    const denied = mayWrite(); if (denied) return send(403, { error: denied });
    if (req.headers['content-type'] !== 'application/json') return send(415, { error: 'JSON_REQUIRED' });
    const limit = route === 'files/content' ? 1200000 : route === 'settings' ? 8192 : 1024;
    if (req.headers['content-length'] && Number(req.headers['content-length']) > limit) return send(413, { error: 'BODY_TOO_LARGE' });
    const parts = []; let size = 0;
    for await (const part of req) { size += part.length; if (size > limit) return send(413, { error: 'BODY_TOO_LARGE' }); parts.push(part); }
    const raw = Buffer.concat(parts);
    let body; try { body = JSON.parse(raw.toString('utf8')); } catch { return send(400, { error: 'INVALID_JSON' }); }
    if (!body || typeof body !== 'object' || Array.isArray(body) || 'op' in body) return send(400, { error: 'INVALID_REQUEST' });
    const refused = mayBody(raw, body); if (refused) return send(403, { error: refused });
    const result = await data.call(DATA_POST[route](body));
    return send(result.code, result.value);
  }
  return false;
}
