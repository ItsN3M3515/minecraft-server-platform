// Your own BlueMap page, or no map at all. An unavailable map is never replaced with example terrain.
import { site as settings } from './identity.js';

const SAFE_ORIGIN = /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/;

// The settings name BlueMap's own map for each dimension.
const maps = settings.map || {};

export const dimensions = Object.freeze([
  Object.freeze({ id: 'overworld', name: 'Overworld', map: maps.overworld }),
  Object.freeze({ id: 'nether', name: 'Nether', map: maps.nether }),
  Object.freeze({ id: 'end', name: 'The End', map: maps.end }),
]);

/** `site` is what the server says about the map: its origin. Without a usable one there is no address. */
export function mapViewerURL(dimension, site = null) {
  const selected = dimensions.find(item => item.id === dimension);
  if (!selected || !SAFE_ORIGIN.test(site?.origin || '')) return null;
  return `${site.origin}/#${selected.map}`;
}
