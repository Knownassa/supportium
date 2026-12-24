import { DatabaseSync } from 'node:sqlite';
import type { Store } from '../core/store.ts';
import type { Table, Tables } from '../core/types.ts';

/** One SQLite file. Each table is an id and a JSON document. */
export class SqliteStore implements Store {
  db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS docs (kind TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS vault (name TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL, person TEXT NOT NULL DEFAULT '');
    `);
    // Before 1.4 only the owner could log in.
    if (!this.db.prepare('PRAGMA table_info(sessions)').all().some((c) => c.name === 'person')) this.db.exec("ALTER TABLE sessions ADD COLUMN person TEXT NOT NULL DEFAULT ''");
  }
  list<T extends Table>(table: T) {
    return this.db.prepare('SELECT json FROM docs WHERE kind = ?').all(table).map((r) => JSON.parse(String(r.json))) as Tables[T][];
  }
  get<T extends Table>(table: T, id: string) {
    const r = this.db.prepare('SELECT json FROM docs WHERE kind = ? AND id = ?').get(table, id);
    return r ? (JSON.parse(String(r.json)) as Tables[T]) : undefined;
  }
  put<T extends Table>(table: T, doc: Tables[T]) {
    this.db
      .prepare('INSERT INTO docs (kind, id, json) VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET json = excluded.json')
      .run(table, doc.id, JSON.stringify(doc));
    return doc;
  }
  remove(table: Table, id: string) {
    this.db.prepare('DELETE FROM docs WHERE kind = ? AND id = ?').run(table, id);
  }
  secret(name: string) {
    const r = this.db.prepare('SELECT value FROM vault WHERE name = ?').get(name);
    return r ? String(r.value) : undefined;
  }
  setSecret(name: string, value: string) {
    if (!value) this.db.prepare('DELETE FROM vault WHERE name = ?').run(name);
    else
      this.db
        .prepare('INSERT INTO vault (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value')
        .run(name, value);
  }
}
