// A made-up server in memory. Nothing leaves this program.

/** starts: how many milliseconds it takes to start or stop. */
export function demo({ starts = 5000 } = {}) {
  let state = 'online';
  const names = ['SampleExplorer', 'SampleMiner'];

  function changeTo(during, after) {
    state = during;
    setTimeout(() => { state = after; }, starts).unref();
  }

  return {
    name: 'Example host',
    every: 2000,
    files: null,
    async status() {
      const players = { online: names.length, max: 20, names };
      return { state, players: state === 'online' ? players : null };
    },
    async power(signal) {
      names.length = 0;
      if (signal === 'stop') changeTo('stopping', 'offline');
      else changeTo('starting', 'online');
    },
    async command() {},
  };
}
