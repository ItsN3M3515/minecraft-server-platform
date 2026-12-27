// A made-up Minecraft server in memory, for `npm run demo`, behind the real entrance (site-service.mjs).
// It answers in the shapes of server/data, which checks far more; nothing here proves how that behaves.
import { SAMPLE } from '../public/manage.js';
import { createDemoFiles } from './demo-files.mjs';
import { demoOperations } from './demo-operations.mjs';
import { createDemoStream } from './demo-stream.mjs';

const METRICS_RUNNING = { tps: 20, tick: 8, heap: 2.6, heapMax: 6 };
const METRICS_STOPPED = { tps: null, tick: null, heap: null, heapMax: null };

/** minecraft: async () => 'running' or 'stopped'. */
export function createHostData({ minecraft = async () => 'stopped' } = {}) {
  const sample = structuredClone(SAMPLE);
  sample.backups.snapshots = sample.backups.snapshots.map(withHexId);
  const isRunning = async () => await minecraft() === 'running';
  const files = createDemoFiles();
  const operations = { ...demoOperations(sample, isRunning), ...files.operations };

  return {
    execute: async request => operations[request.op](request),
    stream: createDemoStream(files),
    readStatus: async () => ({
      observedAt: new Date().toISOString(),
      metrics: await isRunning() ? METRICS_RUNNING : METRICS_STOPPED,
    }),
  };
}

/** The entrance only takes hex ids. */
function withHexId(snapshot, index) {
  return { ...snapshot, id: 'aaaaaaa' + index };
}
