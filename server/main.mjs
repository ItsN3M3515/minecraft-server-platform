const [command = 'start'] = process.argv.slice(2);
let stopping = false;
/** SIGHUP: the window was closed. A Minecraft server started here is saved and stopped first. */
const stopWith = app => { for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) { process.removeAllListeners(s); process.on(s, () => {
  if (stopping) return;
  stopping = true; console.log('Stopping…');
  app.close().then(() => process.exit(0), () => process.exit(1));
}); } };
try {
  if (command === 'demo') {
    const { startDemo } = await import('./demo.mjs');
    const app = await startDemo({ port: Number(process.env.PORT ?? 8790) });
    stopWith(app);
    console.log(`A made-up server: http://127.0.0.1:${app.port}/\nUsername: ${app.login.username}\nPassword: ${app.login.password}`);
  } else if (command === 'start') {
    const { startReal } = await import('./start.mjs');
    const app = await startReal();
    stopWith(app);
    console.log(`Open ${app.address}`);
  } else if (command === 'go' || command === 'settings') {
    const { go, openPage } = await import('./wizard.mjs');
    const app = await go({ again: command === 'settings', onApp: stopWith });
    if (app) {
      console.log(`\nThe website is running: ${app.here}\nKeep this window open. Close it to stop the website.`);
      if (!app.setUp) openPage(app.here);   // after setup, the page that is open continues by itself
    }
  } else if (['setup', 'password', 'logins'].includes(command)) await (await import('./setup.mjs'))[command]();
  else throw new Error('Use: go, settings, start, demo, setup, password or logins');
} catch (error) { console.error(error.message); process.exitCode = 1; }
