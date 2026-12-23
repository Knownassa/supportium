import type { Table, Tables } from './types.ts';

/** The whole storage contract: named tables of JSON documents. */
export interface Store {
  list<T extends Table>(table: T): Tables[T][];
  get<T extends Table>(table: T, id: string): Tables[T] | undefined;
  put<T extends Table>(table: T, doc: Tables[T]): Tables[T];
  remove(table: Table, id: string): void;
}

/** Keeps everything in memory. Used by the tests and by the in-browser demo. */
export class MemoryStore implements Store {
  data = new Map<Table, Map<string, unknown>>();

  private table(name: Table) {
    let t = this.data.get(name);
    if (!t) this.data.set(name, (t = new Map()));
    return t;
  }
  list<T extends Table>(table: T) {
    return [...this.table(table).values()].map((d) => structuredClone(d)) as Tables[T][];
  }
  get<T extends Table>(table: T, id: string) {
    const d = this.table(table).get(id);
    return d ? (structuredClone(d) as Tables[T]) : undefined;
  }
  put<T extends Table>(table: T, doc: Tables[T]) {
    this.table(table).set(doc.id, structuredClone(doc));
    return doc;
  }
  remove(table: Table, id: string) {
    this.table(table).delete(id);
  }
}

export const newId = (prefix: string) => {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return `${prefix}_${[...bytes].map((b) => (b % 36).toString(36)).join('')}`;
};

export const newToken = () =>
  [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
