// Gathers what the public pages show about the server, now and then, for the next report.

/** The name of each fact, and the data request it comes from. */
const REQUESTS = { boards: 'leaderboard', mods: 'mods', rules: 'gamerules', settings: 'settings', skins: 'skins' };

export function createFacts({ execute, every, onGathered }) {
  let waiting = {};   // gathered, but not reported yet
  let gatheredAt = 0;
  let isGathering = false;

  return {
    areOld() {
      gatheredAt = 0;
    },
    gatherIfOld() {
      const isOld = Date.now() - gatheredAt > every;
      if (isOld && !isGathering) void gather();
    },
    take() {
      const taken = waiting;
      waiting = {};
      return taken;
    },
    /** After a report that failed. What was gathered since then is newer and stays. */
    giveBack(taken) {
      waiting = { ...taken, ...waiting };
    },
  };

  async function gather() {
    isGathering = true;
    gatheredAt = Date.now();
    for (const [name, op] of Object.entries(REQUESTS)) {
      const answer = await execute({ op }).catch(() => null);
      if (answer?.ok) waiting[name] = name === 'settings' ? answer.properties : answer;
    }
    isGathering = false;
    onGathered();
  }
}
