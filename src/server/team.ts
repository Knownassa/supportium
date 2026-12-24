import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Host } from '../core/api.ts';
import type { SqliteStore } from './sqlite.ts';
import { hashPassword, sha } from './vault.ts';

const WEEK = 7 * 864e5;

/** Logins for teammates: a link that works once, then a password of their own. */
export const openTeam = (store: SqliteStore, ready: (email: string) => string) => {
  const drop = (id: string) => store.db.prepare('DELETE FROM sessions WHERE person = ?').run(id);
  const link = (p: { id: string; email?: string }, ms: number) => {
    const why = p.id === 'per_owner' ? '' : ready(p.email ?? '');
    if (why) throw new Error(why);
    const code = `${p.id}.${randomBytes(24).toString('base64url')}`;
    store.setSecret(`invite:${p.id}`, JSON.stringify({ hash: sha(code), until: Date.now() + ms }));
    return code;
  };
  const host: NonNullable<Host['team']> = {
    invite: (p) => link(p, WEEK),
    remove(id) {
      store.setSecret(`invite:${id}`, '');
      store.setSecret(`password:${id}`, '');
      drop(id);
    },
  };
  /** Whose link this is, while it works. */
  const invited = (code: unknown) => {
    const id = String(code ?? '').split('.')[0];
    const kept = /^per_\w+$/.test(id) ? JSON.parse(store.secret(`invite:${id}`) || 'null') : null;
    if (!kept || kept.until < Date.now() || !timingSafeEqual(Buffer.from(kept.hash), Buffer.from(sha(String(code))))) return undefined;
    return store.get('people', id);
  };
  const setPassword = (id: string, password: string) => {
    store.setSecret(`password:${id}`, hashPassword(password));
    store.setSecret(`invite:${id}`, '');
    drop(id);
  };
  return { host, link, invited, setPassword };
};
