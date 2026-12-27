// The small database interface the website uses, over Node's own SQLite.
import { DatabaseSync } from 'node:sqlite';
import { chmodSync, closeSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import path from 'node:path';

const IN_MEMORY = ':memory:';
const SCHEMA = new URL('../site/schema.sql', import.meta.url);

/** Without a file the data is gone at the end. */
export function openDB(file = IN_MEMORY) {
  if (file !== IN_MEMORY) makePrivateFile(file);
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(readFileSync(SCHEMA, 'utf8'));

  return {
    prepare: sql => prepare(db, sql),
    batch: async statements => runTogether(db, statements),
    close() {
      if (db.isOpen) db.close();
    },
  };
}

/** The database of the website whose settings are in this folder. */
export function openSiteDB(home) {
  return openDB(path.join(home, 'site.db'));
}

/** SQLite gives its extra files the same permissions as this one. */
function makePrivateFile(file) {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  closeSync(openSync(file, 'a', 0o600));
  chmodSync(file, 0o600);
}

function prepare(db, sql) {
  let values = [];
  const rows = () => db.prepare(sql).all(...values).map(row => ({ ...row }));

  return {
    bind(...given) {
      if (given.some(value => value === undefined)) throw new Error('A value is undefined');
      values = given;
      return this;
    },
    async first() {
      return rows()[0] ?? null;
    },
    async all() {
      return { results: rows() };
    },
    async run() {
      rows();
      return { success: true };
    },
    now: rows,
  };
}

/** All of them, or none when one fails. */
function runTogether(db, statements) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const results = statements.map(statement => ({ results: statement.now() }));
    db.exec('COMMIT');
    return results;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
