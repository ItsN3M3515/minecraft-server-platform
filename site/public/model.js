// Static layout metadata and explicitly labelled examples. Live readings use status.js.
import { owner, joinAddress, site } from './identity.js';
export const server = Object.freeze({ id: 'survival', name: site.world, host: site.host, version: '26.3', loader: site.loader, address: joinAddress });
export const sections = Object.freeze([
  { id: 'overview', name: 'Overview', icon: 'grid' },
  { id: 'map', name: 'World map', icon: 'grass' },
  { id: 'players', name: 'Players', icon: 'users' },
  { id: 'leaderboard', name: 'Leaderboard', icon: 'cup' },
  { id: 'console', name: 'Console', icon: 'terminal' },
  { id: 'files', name: 'Files', icon: 'folder' },
  { id: 'settings', name: 'Settings', icon: 'sliders' },
  { id: 'mods', name: 'Mods', icon: 'cube' },
  { id: 'backups', name: 'Backups', icon: 'archive' },
  // Public site only, each behind a site permission.
  { id: 'activity', name: 'Activity', icon: 'scroll', site: 'friends' },
  { id: 'ranks', name: 'Ranks', icon: 'crown', site: 'friends' },
  { id: 'accounts', name: 'Create account', icon: 'nametag', site: 'friends' },
].filter(s => s.id !== 'map' || site.map));   // no map address, no map page
export const scenarios = Object.freeze({
  generating: { label: 'Generating world', short: 'Generating', tone: 'amber', online: 0, tps: '20.0', heap: '3.8', tick: '12', progress: 64, description: 'Pre-generating the world.', hint: '' },
  running: { label: 'Running', short: 'Running', tone: 'green', online: 3, tps: '20.0', heap: '2.6', tick: '8', progress: 100, description: 'Online.', hint: '' },
  stopped: { label: 'Stopped', short: 'Stopped', tone: 'muted', online: null, tps: null, heap: null, tick: null, progress: 100, description: 'Stopped.', hint: '' },
  unavailable: { label: 'Status unavailable', short: 'Unavailable', tone: 'muted', online: null, tps: null, heap: null, tick: null, progress: null, description: 'Status unknown.', hint: '' },
});
Object.values(scenarios).forEach(Object.freeze);
export function scenarioFor(id) { return Object.hasOwn(scenarios, id) ? scenarios[id] : scenarios.generating; }
export function parseRoute(hash = '') {
  const parts = hash.replace(/^#\/?/, '').split('/');
  if (['legal', 'login', 'signup', 'account'].includes(parts[0]) && parts.length === 1) return { page: parts[0] };
  if (parts[0] !== 'servers' || parts.length === 1) return { page: 'servers' };
  if (parts[1] !== server.id || parts.length > 4) return { page: 'not-found' };
  const section = parts[2] || 'overview';
  if (section === 'map' && site.map) {
    const dimension = parts[3] || 'overworld';
    return ['overworld', 'nether', 'end'].includes(dimension) ? { page: 'server', section, dimension } : { page: 'not-found' };
  }
  if (parts.length > 3) return { page: 'not-found' };
  return sections.some(item => item.id === section) ? { page: 'server', section } : { page: 'not-found' };
}
export function metric(value, suffix = '') { return value === null ? '?' : `${value}${suffix}`; }
// The owner's name and skin are real; whether they are online in this draft is still an example.
export { owner };
export function mockPlayers(id) {
  return id === 'running' ? [owner.name, 'SampleExplorer', 'SampleMiner'] : [];
}
