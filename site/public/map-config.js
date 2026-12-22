// Your own BlueMap page, or no map at all. An unavailable map is never replaced with example terrain.
import { site as settings } from './identity.js';
const maps = settings.map || {};
export const dimensions = Object.freeze([
  Object.freeze({ id: 'overworld', name: 'Overworld', map: maps.overworld }),
  Object.freeze({ id: 'nether', name: 'Nether', map: maps.nether }),
  Object.freeze({ id: 'end', name: 'The End', map: maps.end }),
]);
export function mapViewerURL(dimension, site = null) {
  const selected = dimensions.find(item => item.id === dimension);
  return selected && /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/.test(site?.origin || '') ? `${site.origin}/#${selected.map}` : null;
}
