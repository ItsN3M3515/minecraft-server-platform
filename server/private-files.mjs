// The files in the private folder: they hold keys, so only this user may read them.
import { randomBytes } from 'node:crypto';
import { mkdir, open, readFile, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';

/** A new file beside the old one, then swapped in: a crash never leaves half a file. */
export async function save(file, content) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomBytes(6).toString('hex')}`;
  const output = await open(temporary, 'wx', 0o600);

  try {
    await writeAndClose(output, typeof content === 'string' ? content : asJson(content));
    await rename(temporary, file);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}

async function writeAndClose(output, text) {
  try {
    await output.writeFile(text);
    await output.sync();
  } finally {
    await output.close();
  }
}

const asJson = value => JSON.stringify(value, null, 2) + '\n';

export async function readPrivate(file) {
  if (await canOthersRead(file)) throw new Error(`${file} holds keys and others can read it. Run: chmod 600 ${file}`);
  const content = await readFile(file, 'utf8');

  // The parser's own message would quote a key.
  try { return JSON.parse(content); } catch { throw new Error(`${file} is not valid JSON`); }
}

async function canOthersRead(file) {
  if (process.platform === 'win32') return false;
  const { mode } = await stat(file);
  return (mode & 0o077) !== 0;
}
