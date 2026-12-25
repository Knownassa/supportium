// Everything of one Supportium in one file, locked with a password: the database, the files of chats, and the
// secret that keys and files are encrypted with. The file is a row of locked pieces, so it never has to fit in memory.

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { newer } from '../core/update.ts';
import type { SqliteStore } from './sqlite.ts';
import type { openVault } from './vault.ts';

const MARK = 'supportium-backup-1\n';
const PIECE = 256 * 1024;
const NAME = /^(supportium\.sqlite|secrets\.json|files\/fil_[a-z0-9]{6,20})$/;

/** Something the owner can act on. */
export class BackupError extends Error {}
const DAMAGED = 'This backup is damaged or not complete. Nothing was changed.';
const lock = (password: string, salt: Buffer) => scryptSync(password.normalize('NFC'), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 2 ** 26 });
/** Each piece has its own number, and the last one says so, so that none can be left out or swapped. */
const nonce = (n: number, last: boolean) => { const b = Buffer.alloc(12); b.writeUInt32BE(n, 4); b[0] = last ? 1 : 0; return b; };

async function* locked(source: AsyncIterable<Buffer>, key: Buffer, head: Buffer) {
  yield head;
  let rest: Buffer = Buffer.alloc(0);
  let n = 0;
  const seal = (piece: Buffer, last: boolean) => {
    const c = createCipheriv('aes-256-gcm', key, nonce(n++, last));
    const body = Buffer.concat([c.update(piece), c.final()]);
    const top = Buffer.alloc(5);
    top.writeUInt32BE(body.length);
    top[4] = last ? 1 : 0;
    return Buffer.concat([top, body, c.getAuthTag()]);
  };
  for await (const chunk of source) {
    rest = Buffer.concat([rest, chunk]);
    while (rest.length > PIECE) {
      yield seal(rest.subarray(0, PIECE), false);
      rest = rest.subarray(PIECE);
    }
  }
  yield seal(rest, true);
}

/** Reads exactly as many bytes as it is asked for. */
const reader = (source: AsyncIterable<Buffer>) => {
  const it = source[Symbol.asyncIterator]();
  let rest: Buffer = Buffer.alloc(0);
  let over = false;
  const more = async () => {
    const { done, value } = await it.next();
    if (done) over = true;
    else rest = rest.length ? Buffer.concat([rest, value]) : value;
    return !done;
  };
  return {
    async take(n: number) {
      while (rest.length < n && !over) await more();
      if (rest.length < n) throw new BackupError(DAMAGED);
      const out = rest.subarray(0, n);
      rest = rest.subarray(n);
      return out;
    },
    /** Hands on n bytes as they come. */
    async *pass(n: number) {
      while (n > 0) {
        if (!rest.length && !(await more())) throw new BackupError(DAMAGED);
        const out = rest.subarray(0, n);
        rest = rest.subarray(out.length);
        n -= out.length;
        if (out.length) yield out;
      }
    },
    async line(most = 2000) {
      let at: number;
      while ((at = rest.indexOf(10)) < 0) {
        if (rest.length > most) throw new BackupError(DAMAGED);
        if (!(await more())) return null;
      }
      const out = rest.subarray(0, at).toString('utf8');
      rest = rest.subarray(at + 1);
      return out;
    },
    async end() {
      while (!rest.length && !over) await more();
      return !rest.length;
    },
  };
};

async function* unlocked(from: ReturnType<typeof reader>, key: Buffer) {
  for (let n = 0; ; n++) {
    const top = await from.take(5);
    const size = top.readUInt32BE();
    const last = top[4] === 1;
    if (size > PIECE) throw new BackupError(DAMAGED);
    const body = await from.take(size);
    const d = createDecipheriv('aes-256-gcm', key, nonce(n, last), { authTagLength: 16 });
    const tag = await from.take(16);
    let plain: Buffer;
    try {
      d.setAuthTag(tag);
      plain = Buffer.concat([d.update(body), d.final()]);
    } catch {
      throw new BackupError(n ? DAMAGED : 'This is not the password that the backup was made with.');
    }
    if (plain.length) yield plain;
    if (last) break;
  }
  if (!(await from.end())) throw new BackupError(DAMAGED);
}

export interface Place { dir: string; store: SqliteStore; vault: ReturnType<typeof openVault>; version: string }

/** The whole Supportium as a stream. Chats go on while it is read. */
export const makeBackup = ({ dir, store, vault, version }: Place, password: string, at = new Date()): Readable => {
  const temp = mkdtempSync(join(dir, '.backup-'));
  const copy = join(temp, 'supportium.sqlite');
  const parts = async function* () {
    const file = async function* (name: string, path: string) {
      const size = statSync(path).size;
      yield Buffer.from(`${JSON.stringify({ name, size })}\n`);
      let sent = 0;
      for await (const b of createReadStream(path, { end: size - 1 })) { sent += b.length; yield b as Buffer; }
      if (sent !== size) throw new Error(`${name} changed while it was read.`);
    };
    // A copy from one moment, while everyone goes on.
    store.db.prepare('VACUUM INTO ?').run(copy);
    const own = new DatabaseSync(copy);
    const files = new Set(own.prepare("SELECT id FROM docs WHERE kind = 'files'").all().map((r) => String(r.id)));
    own.exec('DELETE FROM sessions');
    own.close();
    const secrets = Buffer.from(JSON.stringify(vault.secrets()));
    yield Buffer.from(`${JSON.stringify({ name: 'secrets.json', size: secrets.length })}\n`);
    yield secrets;
    yield* file('supportium.sqlite', copy);
    const kept = join(dir, 'files');
    for (const id of existsSync(kept) ? readdirSync(kept) : []) {
      // A chat may be deleted meanwhile. Its file is then not in the backup either.
      if (NAME.test(`files/${id}`) && files.has(id) && existsSync(join(kept, id)) && statSync(join(kept, id)).size) yield* file(`files/${id}`, join(kept, id));
    }
  };
  const salt = randomBytes(16);
  const head = Buffer.from(`${MARK}${JSON.stringify({ version, at: at.toISOString(), salt: salt.toString('hex') })}\n`);
  const source = Readable.from(parts(), { objectMode: false });
  const zip = createGzip({ level: 6 });
  source.on('error', (e) => zip.destroy(e));
  const out = Readable.from(locked(source.pipe(zip), lock(password, salt), head), { objectMode: false });
  out.on('close', () => { source.destroy(); zip.destroy(); rmSync(temp, { recursive: true, force: true }); });
  return out;
};

/** Puts a backup in the place of what is here. Nothing changes before all of it has been read and checked. */
export const restoreBackup = async (place: Place, source: AsyncIterable<Buffer>, password: string) => {
  const { dir, store, vault, version } = place;
  const temp = mkdtempSync(join(dir, '.restore-'));
  try {
    const from = reader(source);
    let head: { version: string; at: string; salt: string };
    try {
      if ((await from.line()) !== MARK.trim()) throw 0;
      head = JSON.parse((await from.line())!);
      if (!/^[0-9a-f]{32}$/.test(head.salt)) throw 0;
    } catch {
      throw new BackupError('This is not a backup of Supportium.');
    }
    if (newer(head.version, version)) throw new BackupError(`This backup was made with Supportium ${head.version}, and this is ${version}. Update this one first.`);
    const zip = createGunzip();
    const locked = Readable.from(unlocked(from, lock(password, Buffer.from(head.salt, 'hex'))), { objectMode: false });
    locked.on('error', (e) => zip.destroy(e));
    const inside = reader(locked.pipe(zip) as AsyncIterable<Buffer>);
    mkdirSync(join(temp, 'files'), { mode: 0o700 });
    try {
      for (let line = await inside.line(); line !== null; line = await inside.line()) {
        const { name, size } = JSON.parse(line) as { name: string; size: number };
        if (!NAME.test(name) || !Number.isSafeInteger(size) || size < 0) throw new BackupError(DAMAGED);
        await pipeline(Readable.from(inside.pass(size), { objectMode: false }), createWriteStream(join(temp, name), { mode: 0o600, flags: 'wx' }));
      }
    } catch (e) {
      throw e instanceof BackupError || (e as { code?: string }).code === 'ENOSPC' ? e : new BackupError(DAMAGED);
    }
    const file = join(temp, 'supportium.sqlite');
    if (!existsSync(file) || !existsSync(join(temp, 'secrets.json'))) throw new BackupError(DAMAGED);
    const db = new DatabaseSync(file);
    try {
      if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' || !db.prepare("SELECT 1 FROM vault WHERE name = 'password'").get()) throw 0;
    } catch {
      throw new BackupError(DAMAGED);
    } finally {
      db.close();
    }

    // What was here stays in a backup of its own, with the same password.
    for (const old of readdirSync(dir).filter((f) => /^before-restore-[\d-]+\.backup$/.test(f))) rmSync(join(dir, old), { force: true });
    const now = new Date();
    const kept = `before-restore-${now.toISOString().slice(0, 16).replace(/[T:]/g, '-')}.backup`;
    await pipeline(makeBackup(place, password, now), createWriteStream(join(dir, kept), { mode: 0o600 }));

    // From here on nothing waits, so nobody can write in between.
    vault.learn(JSON.parse(readFileSync(join(temp, 'secrets.json'), 'utf8')) as string[]);
    const files = join(dir, 'files');
    const aside = join(temp, 'was');
    if (existsSync(files)) renameSync(files, aside);
    renameSync(join(temp, 'files'), files);
    store.db.prepare('ATTACH DATABASE ? AS backup').run(file);
    try {
      store.db.exec(`BEGIN IMMEDIATE;
        DELETE FROM docs; DELETE FROM vault; DELETE FROM sessions;
        INSERT INTO docs (kind, id, json) SELECT kind, id, json FROM backup.docs;
        INSERT INTO vault (name, value) SELECT name, value FROM backup.vault;
        COMMIT;`);
    } catch (e) {
      if (store.db.isTransaction) store.db.exec('ROLLBACK');
      rmSync(files, { recursive: true, force: true });
      if (existsSync(aside)) renameSync(aside, files);
      throw e;
    } finally {
      store.db.exec('DETACH DATABASE backup');
    }
    return { at: head.at, version: head.version, kept };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
};

/** Takes away what a backup left behind when the server stopped in the middle. */
export const tidyBackups = (dir: string) => { for (const f of readdirSync(dir)) if (/^\.(backup|restore)-\w{6}$/.test(f)) rmSync(join(dir, f), { recursive: true, force: true }); };
