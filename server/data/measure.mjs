// How well the server runs: its speed and its memory.
const MEASURE_AGAIN = 10000;
const FULL_SPEED = 20;
const TICK_TIME = /Average time per tick: ([\d.]+) ?ms/;

/** Many visitors at once share one measurement. */
export function statusReader(server) {
  let last = null;

  return async () => {
    if (!last || Date.now() - last.at > MEASURE_AGAIN) {
      last = { at: Date.now(), metrics: measure(server) };
      last.metrics.catch(() => { last = null; });
    }
    const { at, metrics } = last;
    return { observedAt: new Date(at).toISOString(), metrics: await metrics };
  };
}

async function measure(server) {
  const metrics = { tps: null, tick: null, heap: null, heapMax: null };
  if (await server.state(false) !== 'online') return metrics;

  const [answer, memory] = await Promise.all([
    server.host.quiet?.('tick query').catch(() => null),
    server.host.memory?.().catch(() => null),
  ]);
  const tick = Number(TICK_TIME.exec(answer ?? '')?.[1]);
  if (tick > 0) {
    metrics.tick = tick;
    metrics.tps = tenth(Math.min(FULL_SPEED, 1000 / tick));
  }
  if (memory?.used > 0) {
    metrics.heap = tenth(memory.used);
    metrics.heapMax = memory.max && tenth(memory.max);
  }
  return metrics;
}

function tenth(value) {
  return Math.round(value * 10) / 10;
}
