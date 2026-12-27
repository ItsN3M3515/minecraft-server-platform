// The commands behind npm start, npm run setup and the others. Each one loads only what it needs.
// They are loaded late, so that a problem while loading is told in one line like any other.

const COMMANDS = {
  start: runWebsite,
  go: () => runWithSetup({ again: false }),
  settings: () => runWithSetup({ again: true }),
  demo: runDemo,
  setup: async () => (await import('./setup.mjs')).setup(),
  password: async () => (await import('./owner-commands.mjs')).password(),
  logins: async () => (await import('./owner-commands.mjs')).logins(),
};
let isStopping = false;

try {
  const [command = 'start'] = process.argv.slice(2);
  if (!Object.hasOwn(COMMANDS, command)) throw new Error('Use: go, settings, start, demo, setup, password or logins');
  await COMMANDS[command]();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

async function runWebsite() {
  const { startReal } = await import('./start.mjs');
  const app = await startReal();
  closeAtTheEnd(app);
  console.log(`Open ${app.address}`);
}

async function runWithSetup({ again }) {
  const { go, openPage } = await import('./go.mjs');
  const app = await go({ again, onApp: closeAtTheEnd });
  if (!app) return;
  console.log(`\nThe website is running: ${app.here}\nKeep this window open. Close it to stop the website.`);
  if (!app.setUp) openPage(app.here);   // after setup, the page that is open continues by itself
}

async function runDemo() {
  const { startDemo } = await import('./demo.mjs');
  const port = process.env.PORT === undefined ? undefined : Number(process.env.PORT);
  const app = await startDemo({ port });
  closeAtTheEnd(app);
  console.log(`A made-up server: http://127.0.0.1:${app.port}/\nUsername: ${app.login.username}\nPassword: ${app.login.password}`);
}

/** SIGHUP: the window was closed. A Minecraft server started here is saved and stopped first. */
function closeAtTheEnd(app) {
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.removeAllListeners(signal);
    process.on(signal, () => stop(app));
  }
}

function stop(app) {
  if (isStopping) return;
  isStopping = true;
  console.log('Stopping…');
  app.close().then(() => process.exit(0), () => process.exit(1));
}
