// How dates, sizes and text from the server are written on the management pages.

const DATE_AND_TIME = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false };
const SHORT_DATE_AND_TIME = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false };

const KIB = 1024;
const MIB = 1024 * KIB;
const GIB = 1024 * MIB;

const HTML_CHARACTERS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => HTML_CHARACTERS[character]);
}

export function when(value) {
  const date = parseTime(value);
  return isUnknown(date) ? '?' : written(date, DATE_AND_TIME);
}

/** Short form for lists: "11 Dec, 01:20" this year, with the year otherwise. */
export function shortWhen(value) {
  const date = parseTime(value);
  if (isUnknown(date)) return '?';

  const isThisYear = yearOf(date) === yearOf(new Date());
  return written(date, isThisYear ? SHORT_DATE_AND_TIME : { ...SHORT_DATE_AND_TIME, year: 'numeric' });
}

export function size(bytes) {
  if (bytes == null) return '';
  if (bytes < KIB) return `${bytes} B`;
  if (bytes < MIB) return `${(bytes / KIB).toFixed(1)} KiB`;
  if (bytes < GIB) return `${(bytes / MIB).toFixed(1)} MiB`;
  return `${(bytes / GIB).toFixed(2)} GiB`;
}

export function number(value) {
  return Number(value).toLocaleString('en-US', { maximumFractionDigits: 1 });
}

// Takes Minecraft's own date format, ISO text or epoch milliseconds.
function parseTime(value) {
  if (typeof value === 'number') return new Date(value);

  const minecraftTime = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d(?::\d\d)?) ?([+-]\d\d):?(\d\d)$/;
  return new Date(String(value || '').replace(minecraftTime, '$1T$2$3:$4'));
}

function isUnknown(date) {
  return Number.isNaN(date.getTime());
}

function yearOf(date) {
  return written(date, { year: 'numeric' });
}

function written(date, parts) {
  return new Intl.DateTimeFormat('en-GB', parts).format(date);
}
