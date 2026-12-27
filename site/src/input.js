// Checks on what a visitor or a device sent, shared by every page of the site.
import { invalidRequest } from './refused.js';

const CONTROL_AND_DIRECTION_CHARACTERS = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isUsername = value => typeof value === 'string' && /^[A-Za-z0-9_]{3,20}$/.test(value);
export const withoutHiddenCharacters = text => text.replace(CONTROL_AND_DIRECTION_CHARACTERS, '');

/** Refuses a missing field and an unknown one alike. */
export function exactly(value, ...fields) {
  const sent = Object.keys(value).sort().join();
  if (sent !== fields.sort().join()) throw invalidRequest();
}

export function cleanName(value, longest) {
  const name = typeof value === 'string' ? withoutHiddenCharacters(value).trim() : '';
  if (!name || name.length > longest) throw invalidRequest();
  return name;
}
