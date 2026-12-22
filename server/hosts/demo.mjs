/** A made-up server in memory. Nothing leaves this program. */
export function demo({ starts = 5000 } = {}) {
  let state = 'online';
  const names = ['SampleExplorer', 'SampleMiner'];
  const later = next => setTimeout(() => { state = next; }, starts).unref();
  return {
    name: 'Example host', every: 2000, files: null,
    async status() { return { state, players: state === 'online' ? { online: names.length, max: 20, names } : null }; },
    async power(signal) { names.length = 0; state = signal === 'stop' ? 'stopping' : 'starting'; later(signal === 'stop' ? 'offline' : 'online'); },
    async command() {},
  };
}
