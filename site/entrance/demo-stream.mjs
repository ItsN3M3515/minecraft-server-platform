// Downloads and uploads of the made-up server. Each one looks like the helper process of the real one:
// bytes into stdin, or one JSON line and then bytes out of stdout.
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { joined, nameOf } from './demo-files.mjs';

const WORLD = { name: 'survival.tar.gz', content: Buffer.from('example world') };

export function createDemoStream(files) {
  return request => {
    const child = createChild();
    if (request.op.endsWith('download')) sendDownload(child, request, files);
    else receiveUpload(child, request, files);
    return child;
  };
}

function createChild() {
  const child = new EventEmitter();
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();

  let exitCode = 1;
  child.stdout.once('end', () => { exitCode = 0; });
  child.stdout.once('close', () => child.emit('close', exitCode));
  return child;
}

function sendDownload(child, { op, path }, files) {
  const content = op === 'world-download' ? WORLD.content : files.get(path);
  if (!content) return finish(child, { ok: false, error: 'NOT_FOUND' });
  const name = op === 'world-download' ? WORLD.name : nameOf(path);
  child.stdout.write(asLine({ ok: true, name, size: content.length }));
  child.stdout.end(content);
}

function receiveUpload(child, request, files) {
  const parts = [];
  let isWhole = false;

  child.stdin.on('data', part => parts.push(part));
  child.stdin.on('end', () => {
    isWhole = true;
    finish(child, store(request, Buffer.concat(parts), files));
  });
  child.stdin.on('close', () => {
    if (!isWhole) finish(child, { ok: false, error: 'UPLOAD_INCOMPLETE' });
  });
}

function store({ op, path, name, size }, content, files) {
  if (content.length !== size) return { ok: false, error: 'UPLOAD_INCOMPLETE' };
  if (op === 'upload') files.put(joined(path, name), content);
  return op === 'world-upload' ? { ok: true, kept: 'world-example' } : { ok: true };
}

function finish(child, answer) {
  child.stdout.end(asLine(answer));
}

const asLine = value => JSON.stringify(value) + '\n';
