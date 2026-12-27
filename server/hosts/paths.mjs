// Paths inside the server's folder: no name can climb out of it.
import { Refused } from './errors.mjs';

/** The names a path is made of, without empty ones. */
export function parts(path) {
  const names = path.split('/').filter(Boolean);
  if (names.some(name => name === '.' || name === '..')) throw new Refused('PATH_DENIED', 400);
  return names;
}

/** The path for a web address, with every name encoded. */
export function filePath(path) {
  return parts(path).map(encodeURIComponent).join('/');
}

/** On Windows these mean something else than they say: \ is a separator, : another disk or stream,
 *  a last dot or space is dropped, NAME~1 is a second name for a longer one. */
export function isWindowsTrick(name) {
  return /[\\:*?"<>|]|[. ]$|~\d/.test(name);
}
