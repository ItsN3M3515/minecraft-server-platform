// Reads and changes the text of server.properties.
import { Refused } from '../hosts/errors.mjs';

export const HIDDEN = '(hidden)';
export const SECRET_KEYS = ['rcon.password', 'management-server-secret', 'management-server-tls-keystore-password'];

export function readProperties(text) {
  const properties = {};
  for (const line of text.split(/\r?\n/)) {
    const at = line.indexOf('=');
    const isComment = /^\s*#/.test(line);
    if (at < 0 || isComment) continue;

    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1);
    if (key === '__proto__') continue;
    properties[key] = SECRET_KEYS.includes(key) && value ? HIDDEN : unescape(value);
  }
  return properties;
}

/** Minecraft writes : = # ! and \ behind a backslash. A line break stays the two characters \n, as it is typed in the form. */
function unescape(value) {
  return value.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (whole, code) => {
    const character = code.length > 1 ? String.fromCharCode(parseInt(code.slice(1), 16)) : code;
    const staysWritten = 'nrtf'.includes(code) || character < ' ';
    return staysWritten ? whole : character;
  });
}

/** The same text with these values; every other line stays as it was. */
export function setProperties(text, values) {
  let next = text;
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${escape(value)}`;
    const oldLine = new RegExp(`^${key.replaceAll('.', '\\.')}=.*$`, 'm');
    next = oldLine.test(next) ? next.replace(oldLine, () => line) : `${next.replace(/\n+$/, '')}\n${line}\n`;
  }
  return next;
}

function escape(value) {
  return value.replace(/\\(?![nrtf])/g, '\\\\');
}

/** The folder of the world in use. */
export function levelOf(properties) {
  const name = properties['level-name'] ?? 'world';
  const isPlainName = /^[A-Za-z0-9_.-]{1,64}$/.test(name) && !/^\.+$/.test(name);
  if (!isPlainName) throw new Refused('PATH_DENIED');
  return name;
}
