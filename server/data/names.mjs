// The names and small texts that several pages share.
import { createHash } from 'node:crypto';

/** Where the website keeps what it replaces or deletes, inside the server's folder. */
export const KEEP = '.panel-backups';

export const NAME = /^[A-Za-z0-9_]{3,16}$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const JAR = /^[A-Za-z0-9._+-]{1,120}\.jar$/;

const COLOURS = /\x1b\[[0-9;]*[A-Za-z]/g;
const IPV4_ADDRESS = /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g;
const IPV6_ADDRESS = /\[\/[0-9a-fA-F:%.]+\]/g;

export function join(...parts) {
  return parts.filter(Boolean).join('/');
}

/** The time as part of a file name, like 20260131-235959-123. */
export function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').replace('.', '-').slice(0, 19);
}

/** Not every host tells when a file changed, so its content is its version. */
export function version(data) {
  const start = createHash('sha256').update(data).digest('hex').slice(0, 16);
  return BigInt('0x' + start).toString();
}

export function withoutColours(text) {
  return text.replace(COLOURS, '');
}

/** A log as visitors may see it. */
export function redact(text) {
  return withoutColours(text).replace(IPV4_ADDRESS, '(address hidden)').replace(IPV6_ADDRESS, '[/hidden]');
}
