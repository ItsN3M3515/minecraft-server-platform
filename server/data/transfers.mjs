// Uploads and downloads. Each looks like a program: one JSON line, then bytes.
import { EventEmitter } from 'node:events';
import { createWriteStream, openAsBlob } from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Refused } from '../hosts/errors.mjs';
import { requireSpace } from './archive-rules.mjs';
import { clean, isDownloadable, uploadFile } from './files.mjs';
import { giveWorld, takeWorld } from './world-transfer.mjs';

/** An uploaded world needs room for the archive and for what is in it. */
const WORLD_SPACE = 2.2;

/** Each operation's work: it reads the upload from child.stdin and calls tell once, when the answer is known. */
export function transferWork(server, backups, whileStill) {
  return {
    upload: (request, child, tell) => backups.workspace(async place => {
      await requireSpace(place, request.size);
      const received = await receive(child.stdin, place, request.size);
      tell(await uploadFile(server, request, await openAsBlob(received)));
    }),

    'world-upload': (request, child, tell) => backups.workspace(async place => {
      await server.mustBeOff();
      await requireSpace(place, request.size * WORLD_SPACE);
      const kind = /\.(zip|tar|tar\.gz|tgz)$/i.exec(request.name)[0].toLowerCase();
      const archive = await receive(child.stdin, place, request.size);
      tell(await takeWorld(server, backups.make, { archive, kind, place }));
    }),

    download: (request, child, tell) => sendFile(server, request, child, tell),

    'world-download': (request, child, tell) =>
      giveWorld(server, whileStill, name => tell({ name }), child.stdout),
  };
}

/** Writes the upload into the work folder. It must be exactly as long as was said. */
async function receive(input, place, size) {
  const name = path.join(place, 'upload');
  let received = 0;
  input.on('data', part => {
    received += part.length;
    if (received > size) input.destroy();
  });

  try {
    await pipeline(input, createWriteStream(name, { flags: 'wx', mode: 0o600 }));
  } catch (error) {
    throw new Refused(error.code === 'ENOSPC' ? 'DISK_FULL' : 'UPLOAD_INCOMPLETE');
  }
  if (received !== size) throw new Refused('UPLOAD_INCOMPLETE');
  return name;
}

async function sendFile(server, request, child, tell) {
  const file = clean(request.path);
  if (!isDownloadable(file)) throw new Refused('DOWNLOAD_DENIED');
  const entry = await server.exists(file);
  if (!entry || entry.folder) throw new Refused('NOT_A_FILE');
  const content = await server.files.open(file);
  if (!content) throw new Refused('NOT_FOUND');

  const hasSize = Number.isSafeInteger(entry.size);
  tell({ name: entry.name, ...(hasSize ? { size: entry.size } : {}) });
  await pipeline(content, child.stdout);
}

/** Runs work(child, tell) and closes with code 0, or with 1 and the answer that failure(error) gives. */
export function startTransfer(work, failure) {
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough() });
  child.stdout.on('error', () => {});
  run(child, work, failure);
  return child;
}

async function run(child, work, failure) {
  let isTold = false;
  function tell(answer) {
    isTold = true;
    child.stdout.write(JSON.stringify({ ok: true, ...answer }) + '\n');
  }

  let code = 0;
  try {
    await null;   // the caller starts to listen only after it has the child
    await work(child, tell);
    if (!child.stdout.writableEnded) child.stdout.end();
  } catch (error) {
    code = 1;
    const answer = failure(error);
    // After the first line, only a cut connection can still say that something went wrong.
    if (isTold) child.stdout.destroy();
    else child.stdout.end(JSON.stringify(answer) + '\n');
    child.stdin.resume();
  }
  child.emit('close', code);
}
