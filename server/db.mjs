import { DatabaseSync } from 'node:sqlite';
import { chmodSync, closeSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** The small database interface the website uses, over Node's own SQLite. Without a file the data is gone at the end. */
export function openDB(file = ':memory:') {
  if (file !== ':memory:') {   // SQLite gives its extra files the same permissions
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    closeSync(openSync(file, 'a', 0o600)); chmodSync(file, 0o600);
  }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(readFileSync(new URL('../site/schema.sql', import.meta.url), 'utf8'));
  const prepare = sql => {
    let args = [];
    const all = () => db.prepare(sql).all(...args).map(r => ({ ...r }));
    return {
      bind(...values) {
        if (values.some(v => v === undefined)) throw new Error('A value is undefined');
        args = values; return this;
      },
      async first() { return all()[0] ?? null; }, async all() { return { results: all() }; }, async run() { all(); return { success: true }; }, now: all,
    };
  };
  return {
    prepare, close() { if (db.isOpen) db.close(); },
    async batch(list) {
      db.exec('BEGIN IMMEDIATE');
      try { const out = list.map(s => ({ results: s.now() })); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}
