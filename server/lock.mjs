// One big thing at a time: a start, a restore or a file change never overlap.
import { Refused } from './hosts/errors.mjs';

export function createLock() {
  let holder = null;
  return {
    get busy() {
      return holder !== null;
    },
    async hold(what, work) {
      if (holder) throw new Refused('ACTION_IN_PROGRESS');
      holder = what;
      try {
        return await work();
      } finally {
        holder = null;
      }
    },
  };
}
