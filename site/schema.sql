-- SQLite. Times are Unix milliseconds. Safe to run again.
CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, builtin INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE, permission TEXT NOT NULL, PRIMARY KEY (role_id, permission)
);
-- The site makes the id. How someone logs in is separate, so a person can have several ways.
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, role_id TEXT REFERENCES roles(id), created INTEGER NOT NULL, last_login INTEGER,
  username TEXT COLLATE NOCASE UNIQUE, password_salt TEXT, password_hash TEXT, password_at INTEGER
);
-- Only 'discord'. Passkeys have their own table.
CREATE TABLE IF NOT EXISTS identities (
  provider TEXT NOT NULL, subject TEXT NOT NULL, person TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, PRIMARY KEY (provider, subject)
);
CREATE INDEX IF NOT EXISTS identities_person ON identities(person);
CREATE TABLE IF NOT EXISTS overrides (
  person TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, permission TEXT NOT NULL,
  effect TEXT NOT NULL CHECK (effect IN ('allow', 'deny')), PRIMARY KEY (person, permission)
);
-- Only a hash of the session token is stored, so a copy of the database cannot log anyone in.
-- "id" is the public name of a device on the account page; "verified" is the last time the person proved who they are.
CREATE TABLE IF NOT EXISTS sessions (
  hash TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, person TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  created INTEGER NOT NULL, seen INTEGER NOT NULL, verified INTEGER NOT NULL, expires INTEGER NOT NULL,
  device TEXT NOT NULL, country TEXT
);
CREATE INDEX IF NOT EXISTS sessions_person ON sessions(person);
-- Kept 90 days. No IP addresses.
CREATE TABLE IF NOT EXISTS logins (
  id INTEGER PRIMARY KEY AUTOINCREMENT, person TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  at INTEGER NOT NULL, how TEXT NOT NULL, device TEXT NOT NULL, country TEXT,
  session TEXT   -- the sessions.id it opened, so a login still signed in can be ended from the list
);
-- Browsers each person has logged in from. Only a hash of the browser's own cookie is stored.
-- "session" is the last sessions.id it opened: signing that one out from elsewhere also forgets the browser.
CREATE TABLE IF NOT EXISTS devices (
  hash TEXT NOT NULL, person TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  created INTEGER NOT NULL, seen INTEGER NOT NULL, session TEXT, PRIMARY KEY (person, hash)
);
-- Only the public half of each passkey, so a copy of the database cannot log anyone in.
CREATE TABLE IF NOT EXISTS passkeys (
  id TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, key TEXT NOT NULL, alg INTEGER NOT NULL,
  count INTEGER NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, used INTEGER
);
CREATE INDEX IF NOT EXISTS passkeys_person ON passkeys(person);
-- "secret" is encrypted with a key made from PASSWORD_PEPPER. "used" is the last code's time step: each code works once.
CREATE TABLE IF NOT EXISTS authenticators (
  person TEXT PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE, secret TEXT NOT NULL, created INTEGER NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0
);
-- Right password, but suspicious: waits here for another proof, or for the owner or a co-owner.
CREATE TABLE IF NOT EXISTS checks (
  id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, person TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  created INTEGER NOT NULL, expires INTEGER NOT NULL, device TEXT NOT NULL, country TEXT, why TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS checks_person ON checks(person);
-- The Minecraft player an account belongs to: only its face, never a permission.
CREATE TABLE IF NOT EXISTS players (
  person TEXT PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  how TEXT NOT NULL CHECK (how IN ('picked', 'proved')), at INTEGER NOT NULL
);
-- Codes on their way to a player. The code itself is not here: src/players.js works it out from the id.
CREATE TABLE IF NOT EXISTS player_codes (
  person TEXT PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE, id TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  created INTEGER NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'sent', 'failed'))
);
-- The owner: the first account to log in with the configured Discord account. One row, set once;
-- it does not move if that Discord is later disconnected.
CREATE TABLE IF NOT EXISTS owner (one INTEGER PRIMARY KEY CHECK (one = 1), person TEXT NOT NULL REFERENCES people(id));
CREATE INDEX IF NOT EXISTS logins_person ON logins(person, at);
CREATE TABLE IF NOT EXISTS actions (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('start', 'stop', 'restart')), op TEXT NOT NULL,
  actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, via TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'done', 'failed')), error TEXT,
  created INTEGER NOT NULL, deadline INTEGER NOT NULL, finished INTEGER,
  reply_token TEXT, reply_text TEXT,
  active INTEGER CHECK (active = 1)
);
-- The database itself allows one unfinished action. Two simultaneous clicks cannot both win.
CREATE UNIQUE INDEX IF NOT EXISTS one_active_action ON actions(active) WHERE active = 1;
CREATE INDEX IF NOT EXISTS actions_created ON actions(created);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor_id TEXT, actor_name TEXT NOT NULL,
  via TEXT NOT NULL, event TEXT NOT NULL, detail TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS facts (
  key TEXT PRIMARY KEY, value TEXT NOT NULL, observed INTEGER NOT NULL, received INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS limits (
  key TEXT PRIMARY KEY, count INTEGER NOT NULL, resets INTEGER NOT NULL
);
INSERT OR IGNORE INTO roles (id, name, builtin, position) VALUES ('player', 'Player', 1, 1), ('admin', 'Admin', 1, 2), ('coowner', 'Co-owner', 1, 3);
-- Defaults are inserted once. The marker keeps a re-run from undoing the owner's later changes.
INSERT OR IGNORE INTO role_permissions (role_id, permission)
  SELECT d.column1, d.column2 FROM (VALUES
    ('player', 'address.view'), ('player', 'server.start'), ('player', 'server.stop.empty'),
    ('admin', 'address.view'), ('admin', 'server.start'), ('admin', 'server.stop.empty'),
    ('admin', 'server.stop.players'), ('admin', 'server.restart'),
    ('coowner', 'address.view'), ('coowner', 'server.start'), ('coowner', 'server.stop.empty'),
    ('coowner', 'server.stop.players'), ('coowner', 'server.restart'), ('coowner', 'activity.view'),
    ('coowner', 'players.manage'), ('coowner', 'console.view'), ('coowner', 'console.use'),
    ('coowner', 'files.read'), ('coowner', 'files.write'), ('coowner', 'settings.edit'), ('coowner', 'mods.edit'),
    ('coowner', 'backups.view'), ('coowner', 'backups.create'), ('coowner', 'backups.restore'), ('coowner', 'worlds.manage'),
    ('coowner', 'ranks.manage')
  ) AS d WHERE NOT EXISTS (SELECT 1 FROM facts WHERE key = 'defaults');
INSERT OR IGNORE INTO facts (key, value, observed, received) VALUES ('defaults', '1', 0, 0);
-- The Config files page is gone. Only its own rows go.
DELETE FROM role_permissions WHERE permission = 'configs.read';
DELETE FROM overrides WHERE permission = 'configs.read';
DELETE FROM facts WHERE key = 'configs';
