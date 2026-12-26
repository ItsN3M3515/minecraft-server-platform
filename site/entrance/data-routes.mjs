// Server data over HTTP: reads, writes, uploads and downloads. The caller has already
// decided who is asking; the owner panel and the public site share everything after that.

const READS = {
  console: { op: 'console', parameters: ['since'] },
  players: { op: 'players', parameters: [] },
  skins: { op: 'skins', parameters: [] },
  pets: { op: 'pets', parameters: [] },
  leaderboard: { op: 'leaderboard', parameters: [] },
  files: { op: 'files', parameters: ['path'] },
  'files/content': { op: 'read', parameters: ['path'] },
  mods: { op: 'mods', parameters: [] },
  updates: { op: 'updates', parameters: [] },
  'updates/plan': { op: 'update-plan', parameters: [] },
  backups: { op: 'backups', parameters: [] },
  'backups/diff': { op: 'backup-diff', parameters: ['id'] },
  settings: { op: 'settings', parameters: [] },
  gamerules: { op: 'gamerules', parameters: [] },
  worlds: { op: 'worlds', parameters: [] },
};

/** What the helper is asked for each JSON body. */
const WRITES = {
  console: body => ({ op: 'command', text: body.text }),
  players: body => ({ op: 'player', ...body }),
  'files/content': body => ({ op: 'write', ...body }),
  'files/action': body => ({ op: 'file', ...body }),
  settings: body => ({ op: 'settings-save', ...body }),
  gamerules: body => ({ op: 'gamerule', ...body }),
  mods: body => ({ op: 'slug' in body ? 'mod-install' : 'mod-toggle', ...body }),
  backups: backupRequest,
  worlds: body => ({ op: 'title' in body ? 'world-create' : 'world-switch', ...body }),
  updates: body => ({ op: 'auto' in body ? 'update-switch' : 'update-now', ...body }),
};

// File and world uploads (raw bytes) and downloads.
const UPLOADS = {
  'files/upload': {
    parameters: ['path', 'name'],
    request: ({ path = '', name }, size) => ({ op: 'upload', path, name, size }),
  },
  'world/upload': {
    parameters: ['name'],
    request: ({ name }, size) => ({ op: 'world-upload', name, size }),
  },
};
const DOWNLOADS = {
  'files/download': { parameters: ['path'], request: ({ path }) => ({ op: 'download', path }) },
  'world/download': { parameters: [], request: () => ({ op: 'world-download' }) },
};

const BODY_BYTES = 1024;
const LARGER_BODY_BYTES = { 'files/content': 1200000, settings: 8192 };
const DOWNLOAD_HEAD_BYTES = 4096;
const UPLOAD_ANSWER_CHARACTERS = 100000;
const STALLED_UPLOAD_MS = 120000;
const NEWLINE = 10;

const COMMAND_FAILED = Object.freeze({ ok: false, error: 'COMMAND_FAILED' });
const INVALID_REQUEST = Object.freeze({ ok: false, error: 'INVALID_REQUEST' });

function backupRequest(body) {
  if ('id' in body) {
    const request = { op: 'backup-restore', id: body.id };
    if ('full' in body) request.full = body.full;
    return request;
  }
  return 'label' in body ? { op: 'backup-now', label: body.label } : { op: 'backup-now' };
}

/**
 * Answers one data request. False means the route is not a data route and nothing was sent.
 * mayWrite, mayDownload and mayBody give null, or the error to refuse with.
 */
export async function dataRoutes({ mayBody = () => null, ...rest }) {
  const exchange = { ...rest, mayBody };
  const { req, route } = exchange;
  const isRoute = (method, routes) => req.method === method && Object.hasOwn(routes, route);
  if (!route) return false;

  if (isRoute('GET', DOWNLOADS)) await answerDownload(exchange);
  else if (isRoute('POST', UPLOADS)) await answerUpload(exchange);
  else if (isRoute('GET', READS) || isRoute('HEAD', READS)) await answerRead(exchange);
  else if (isRoute('POST', WRITES)) await answerWrite(exchange);
  else return false;
  return true;
}

async function answerDownload(exchange) {
  const { url, route, data, send, mayDownload } = exchange;
  const denied = mayDownload();
  if (denied) return send(403, { error: denied });

  const parameters = readParameters(url, DOWNLOADS[route].parameters);
  if (!parameters) return send(400, { error: 'PARAMETERS_DENIED' });

  const helper = data.stream(DOWNLOADS[route].request(parameters));
  if (!helper) return send(400, INVALID_REQUEST);
  await pipeDownload(helper, exchange);
}

/** Null when a parameter is unknown or repeated. */
function readParameters(url, known) {
  const parameters = {};
  for (const [name, value] of url.searchParams) {
    if (!known.includes(name) || name in parameters) return null;
    parameters[name] = value;
  }
  return parameters;
}

// The helper answers one JSON line first; after an ok line the bytes are the file.
function pipeDownload(helper, { res, send, security }) {
  return new Promise(resolve => {
    let head = Buffer.alloc(0);
    let started = false;
    const stop = () => helper.stdout.destroy();

    const refuse = (code, answer) => {
      stop();
      send(code, answer);
    };

    res.on('close', () => { if (!res.writableFinished) stop(); });
    helper.stdout.on('data', chunk => {
      if (started) return passOn(chunk, helper, res);

      head = Buffer.concat([head, chunk]);
      const lineEnd = head.indexOf(NEWLINE);
      if (lineEnd < 0) {
        if (head.length > DOWNLOAD_HEAD_BYTES) refuse(502, COMMAND_FAILED);
        return;
      }
      const file = parseJson(head.subarray(0, lineEnd).toString('utf8'), COMMAND_FAILED);
      if (!file?.ok) return refuse(409, { ok: false, error: String(file?.error || 'COMMAND_FAILED') });

      started = true;
      res.writeHead(200, { ...security, ...downloadHeaders(file) });
      const firstBytes = head.subarray(lineEnd + 1);
      if (firstBytes.length) res.write(firstBytes);
    });

    helper.on('close', code => {
      if (!started && !res.headersSent) send(503, COMMAND_FAILED);
      if (started) finishDownload(res, code);
      resolve();
    });
  });
}

/** Waits for a slow visitor instead of keeping the file in memory. */
function passOn(chunk, helper, res) {
  if (res.write(chunk)) return;
  helper.stdout.pause();
  res.once('drain', () => helper.stdout.resume());
}

function parseJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function downloadHeaders(file) {
  const name = String(file.name || 'download').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120) || 'download';
  const headers = { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"` };
  if (Number.isSafeInteger(file.size)) headers['Content-Length'] = file.size;
  return headers;
}

// A helper that fails mid-file ends the connection, so the browser marks the download failed.
function finishDownload(res, exitCode) {
  if (exitCode === 0) res.end();
  else res.destroy();
}

async function answerUpload({ req, res, url, route, data, send, mayWrite }) {
  const denied = mayWrite();
  if (denied) return send(403, { error: denied });
  if (req.headers['content-type'] !== 'application/octet-stream') return send(415, { error: 'BYTES_REQUIRED' });

  const length = req.headers['content-length'];
  const size = Number(length);
  if (!length || !Number.isSafeInteger(size)) return send(411, { error: 'LENGTH_REQUIRED' });

  const parameters = readParameters(url, UPLOADS[route].parameters);
  if (!parameters) return send(400, { error: 'PARAMETERS_DENIED' });

  const helper = data.stream(UPLOADS[route].request(parameters, size));
  if (!helper) return send(400, INVALID_REQUEST);

  req.socket.setTimeout(STALLED_UPLOAD_MS, () => req.socket.destroy());   // stalled uploads only; long ones are fine
  req.once('end', () => req.socket.setTimeout(0));   // unpacking a world can take longer than that
  const result = await pipeUpload(helper, req);
  res.setHeader('Connection', 'close');
  return send(result?.ok ? 200 : 409, result);
}

function pipeUpload(helper, req) {
  return new Promise(resolve => {
    let output = '';
    helper.stdout.setEncoding('utf8');
    helper.stdout.on('data', part => {
      output += part;
      if (output.length > UPLOAD_ANSWER_CHARACTERS) helper.stdout.destroy();
    });

    helper.stdin.on('error', () => {});   // the helper may refuse and exit before the upload ends
    req.pipe(helper.stdin);
    req.on('close', () => { if (!req.complete) helper.stdin.destroy(); });
    helper.on('close', () => resolve(parseJson(output, COMMAND_FAILED)));
  });
}

async function answerRead({ req, url, route, data, send }) {
  const { op, parameters: known } = READS[route];
  const parameters = readParameters(url, known);
  if (!parameters) return send(400, { error: 'PARAMETERS_DENIED' });
  if (req.method === 'HEAD') return send(200, {});

  const request = { op, ...parameters };
  if (known.includes('path')) request.path ??= '';
  const result = await data.call(request);
  return send(result.code, result.value);
}

async function answerWrite({ req, url, route, data, send, mayWrite, mayBody }) {
  if (url.search) return send(400, { error: 'PARAMETERS_DENIED' });
  const denied = mayWrite();
  if (denied) return send(403, { error: denied });
  if (req.headers['content-type'] !== 'application/json') return send(415, { error: 'JSON_REQUIRED' });

  const raw = await readBody(req, LARGER_BODY_BYTES[route] ?? BODY_BYTES, send);
  if (!raw) return;   // too large, already answered

  const body = parseJson(raw.toString('utf8'), undefined);
  if (body === undefined) return send(400, { error: 'INVALID_JSON' });
  const isObject = body && typeof body === 'object' && !Array.isArray(body);
  if (!isObject || 'op' in body) return send(400, { error: 'INVALID_REQUEST' });

  const refused = mayBody(raw, body);
  if (refused) return send(403, { error: refused });
  const result = await data.call(WRITES[route](body));
  return send(result.code, result.value);
}

/** Null when the body is too large; the refusal has then been sent. */
async function readBody(req, limit, send) {
  const refuse = () => {
    send(413, { error: 'BODY_TOO_LARGE' });
    return null;
  };
  if (Number(req.headers['content-length'] || 0) > limit) return refuse();

  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    // Answered inside the loop, because leaving the loop closes the connection.
    if (size > limit) return refuse();
    parts.push(part);
  }
  return Buffer.concat(parts);
}
