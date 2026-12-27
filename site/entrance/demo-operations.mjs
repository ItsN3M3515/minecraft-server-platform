// What the pages can ask of the made-up server, except its files. Every change is kept in the sample.

const DONE = { ok: true };
const refused = error => ({ ok: false, error });

export function demoOperations(sample, isRunning) {
  const withRunning = async part => ({ ...part, running: await isRunning() });
  return {
    ...consoleOperations(sample, isRunning),
    ...playerOperations(sample, withRunning),
    ...modOperations(sample, withRunning),
    ...updateOperations(sample, isRunning, withRunning),
    ...backupOperations(sample, withRunning),
    ...settingsOperations(sample, isRunning, withRunning),
    ...worldOperations(sample, isRunning, withRunning),
    skins: () => sample.skins,
    pets: () => sample.pets,
    leaderboard: () => sample.leaderboard,
  };
}

function consoleOperations(sample, isRunning) {
  return {
    /** The lines after the cursor "1-<number of lines seen>", or all of them when it does not fit. */
    async console({ since }) {
      const { lines } = sample.console;
      const seen = Number(/^1-(\d+)$/.exec(since ?? '')?.[1] ?? NaN);
      const reset = !(seen <= lines.length);
      return {
        ...sample.console,
        lines: reset ? [...lines] : lines.slice(seen),
        reset,
        running: await isRunning(),
        cursor: `1-${lines.length}`,
      };
    },
    async command({ text }) {
      if (!await isRunning()) return refused('NOT_RUNNING');
      const time = new Date().toISOString().slice(11, 19);
      sample.console.lines.push(`[${time}] [Server thread/INFO]: (example) received: ${text}`);
      return { ok: true, reply: 'Example reply.' };
    },
  };
}

function playerOperations(sample, withRunning) {
  const { players } = sample;
  const remove = (list, name) => { players[list] = players[list].filter(player => player.name !== name); };
  const add = (list, player) => {
    remove(list, player.name);
    players[list].push(player);
  };

  const actions = {
    allow: name => add('allowlist', { name }),
    unallow: name => remove('allowlist', name),
    op: name => add('ops', { name, level: 4 }),
    deop: name => remove('ops', name),
    ban: name => add('banned', { name, reason: 'Example' }),
    pardon: name => remove('banned', name),
    'allowlist-on': () => { players.allowlistOn = true; },
    'allowlist-off': () => { players.allowlistOn = false; },
  };
  return {
    players: () => withRunning(players),
    player({ action, name }) {
      actions[action]?.(name);   // the others, such as a kick, leave nothing to show
      return DONE;
    },
  };
}

function modOperations(sample, withRunning) {
  return {
    mods: () => withRunning(sample.mods),
    'mod-toggle'({ file, enabled }) {
      const mod = sample.mods.mods.find(candidate => candidate.file === file);
      if (!mod) return refused('NOT_FOUND');
      mod.enabled = enabled;
      return DONE;
    },
    'mod-install'({ slug }) {
      sample.mods.mods.push({ file: `${slug}-1.0.jar`, name: slug, version: '1.0', description: 'Example entry.', enabled: true, size: 1000 });
      return DONE;
    },
  };
}

function updateOperations(sample, isRunning, withRunning) {
  return {
    updates: () => withRunning(sample.updates),
    'update-plan': () => withRunning(sample.plan),
    'update-switch'({ auto }) {
      sample.updates.auto = auto;
      return { ok: true, auto };
    },
    async 'update-now'({ set }) {
      if (await isRunning()) return refused('SERVER_RUNNING');
      if (set !== sample.plan.set) return refused('PLAN_CHANGED');
      installPlan(sample);
      return { ok: true, done: true };
    },
  };
}

/** Afterwards the plan is empty and the history has one line more. */
function installPlan(sample) {
  const { game, loader, mods } = sample.plan;
  const time = new Date().toISOString().slice(0, 19) + 'Z';
  sample.updates.history.unshift({ time, event: 'installed', by: 'now', game, loader, mods });
  sample.updates.version = game.to;
  sample.updates.untested = true;
  sample.updates.state.waiting = [];
  sample.mods.version = game.to;
  sample.plan = { ...sample.plan, set: null, game: { from: game.to, to: game.to }, mods: [] };
}

function backupOperations(sample, withRunning) {
  const { backups } = sample;
  return {
    backups: () => withRunning(backups),
    'backup-now'({ label }) {
      const id = 'bbbbbbb' + backups.snapshots.length;
      backups.snapshots.unshift({ ...backups.snapshots[0], id, time: new Date().toISOString(), label: label ?? null });
      return DONE;
    },
    'backup-restore'({ id }) {
      const exists = backups.snapshots.some(snapshot => snapshot.id === id);
      return exists ? DONE : refused('NOT_FOUND');
    },
    'backup-diff': ({ id }) => ({ ...sample.diff, id }),
  };
}

function settingsOperations(sample, isRunning, withRunning) {
  const { settings, gamerules } = sample;
  return {
    settings: () => withRunning(settings),
    async 'settings-save'({ values, mtime }) {
      if (await isRunning()) return refused('SERVER_RUNNING');
      if (mtime !== settings.mtime) return refused('FILE_CHANGED');
      Object.assign(settings.properties, values);
      settings.mtime = String(Number(mtime) + 1);
      return { ok: true, mtime: settings.mtime };
    },
    gamerules: () => withRunning(gamerules),
    gamerule({ name, value }) {
      const rule = gamerules.rules.find(candidate => candidate.name === name);
      if (!rule) return refused('NOT_FOUND');
      rule.value = value;
      return DONE;
    },
  };
}

function worldOperations(sample, isRunning, withRunning) {
  const { worlds } = sample;
  return {
    worlds: () => withRunning(worlds),
    'world-create'({ op, ...choices }) {
      worlds.worlds.push({ ...choices, active: false, generated: false, created: new Date().toISOString(), 'level-seed': choices.seed });
      return DONE;
    },
    async 'world-switch'({ name }) {
      if (await isRunning()) return refused('SERVER_RUNNING');
      const exists = worlds.worlds.some(world => world.name === name);
      if (!exists) return refused('NOT_FOUND');
      for (const world of worlds.worlds) world.active = world.name === name;
      return DONE;
    },
  };
}
