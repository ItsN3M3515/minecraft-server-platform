// The time limit of a world upload: it covers the sending, not the unpacking after it.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { dataRoutes } from '../site/entrance/data-routes.mjs';
import { close, listen } from './fake-game.mjs';

const STALL_LIMIT = 120000;
const WORLD = '123456789';

test('the stall limit covers the upload, not the unpacking after it', async t => {
  const child = pretendUnpacker();
  let socket;
  const server = http.createServer((request, response) => {
    socket = request.socket;
    answerUpload(request, response, child);
  });
  const port = await listen(server);
  t.after(() => close(server));

  const limits = [];
  child.stdin.on('data', () => limits.push(socket.timeout));
  const received = new Promise(resolve => child.stdin.on('end', resolve));
  const answer = sendWorld(port);

  await received;
  assert.deepEqual(limits, [STALL_LIMIT], 'a stalled upload still ends');
  assert.equal(socket.timeout, 0, 'a large world may take minutes to unpack');
  child.stdout.end('{"ok":true}\n');
  assert.equal(await answer, 200);
});

/** Stands for the program that unpacks: it answers only when the test says so. */
function pretendUnpacker() {
  const child = new EventEmitter();
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();
  child.stdout.on('end', () => setImmediate(() => child.emit('close', 0)));
  return child;
}

function answerUpload(req, res, child) {
  dataRoutes({
    req,
    res,
    url: new URL(req.url, 'http://localhost'),
    route: 'world/upload',
    data: { stream: () => child },
    security: {},
    mayWrite: () => null,
    mayDownload: () => null,
    send(code, value) {
      res.writeHead(code);
      res.end(JSON.stringify(value));
    },
  });
}

function sendWorld(port) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: '127.0.0.1',
      port,
      path: '/x?name=w.zip',
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': WORLD.length },
    }, response => {
      response.resume();
      resolve(response.statusCode);
    });
    request.on('error', reject);
    request.end(WORLD);
  });
}
