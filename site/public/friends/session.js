// Who is logged in, what their rank allows, and the site's last answer about the server.
// Hiding something here is only good manners: the Worker checks every permission, and the host checks it again.
import { EXAMPLE_RANKS } from '../friends/example-data.js';

// Any of these shows the progress of long jobs.
const JOB_PERMISSIONS = ['mods.edit', 'backups.view', 'backups.create', 'backups.restore'];
const AWAKE_STATES = ['online', 'starting', 'stopped'];

export function createSession(example) {
  const session = {
    example,
    exampleRank: 'player',
    // The last answer of /api/state, or null before the first one.
    state: null,
    // The site's clock minus this computer's clock.
    clockSkew: 0,
    me,
    has,
    may,
    can: permission => !example && may(permission) && isAwake(),
    isAwake,
    isReady: () => example || Boolean(session.state),
    csrf: () => session.state?.me?.csrf || '',
  };

  function me() {
    if (example) return EXAMPLE_RANKS[session.exampleRank].me;
    return session.state?.me || null;
  }

  function has(permission) {
    return Boolean(me()?.permissions.includes(permission));
  }

  function may(permission) {
    return permission === 'jobs.view' ? JOB_PERMISSIONS.some(has) : has(permission);
  }

  function isAwake() {
    return AWAKE_STATES.includes(session.state?.server?.state);
  }

  return session;
}
