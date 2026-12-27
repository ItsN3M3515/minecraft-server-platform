// The rules every archive must keep, whatever its kind.
import { statfs } from 'node:fs/promises';
import { Refused } from '../hosts/errors.mjs';
import { isWindowsTrick } from '../hosts/paths.mjs';

/** Unpacking always leaves this much of the disk free. */
const RESERVE = 1 << 30;

export const badArchive = () => new Refused('BAD_ARCHIVE');

/** The parts of a name inside an archive, or a refusal when it points outside. */
export function safeName(name, windows = process.platform === 'win32') {
  const parts = name.replaceAll('\\', '/').split('/').filter(part => part && part !== '.');
  const startsAtTheDisk = /^[/\\]|^[A-Za-z]:/.test(name);
  const goesUp = parts.includes('..');
  const foolsWindows = windows && parts.some(isWindowsTrick);

  if (startsAtTheDisk || name.includes('\0') || goesUp || foolsWindows) throw badArchive();
  return parts;
}

export async function requireSpace(folder, size) {
  const { bavail, bsize } = await statfs(folder);
  if (bavail * bsize < size + RESERVE) throw new Refused('DISK_FULL');
}
