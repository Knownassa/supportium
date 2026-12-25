import { createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Encrypts the provider key, so a copied database file alone does not reveal it. */
export const openVault = (dataDir: string) => {
  const file = join(dataDir, 'secret.key');
  let raw = process.env.SUPPORTIUM_SECRET;
  if (!raw) {
    if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 });
    raw = readFileSync(file, 'utf8').trim();
  }
  const keyOf = (r: string) => createHash('sha256').update(r).digest();
  const key = keyOf(raw);
  // The keys of a Supportium whose backup was brought here. What it had encrypted stays as it is.
  const older = join(dataDir, 'older.keys');
  let others: string[] = [];
  const sealBytes = (plain: Uint8Array) => {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([c.update(plain), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), body]);
  };
  const openWith = (k: Buffer, b: Buffer) => {
    try {
      const d = createDecipheriv('aes-256-gcm', k, b.subarray(0, 12), { authTagLength: 16 });
      d.setAuthTag(b.subarray(12, 28));
      return Buffer.concat([d.update(b.subarray(28)), d.final()]);
    } catch {
      return null;
    }
  };
  if (existsSync(older)) others = JSON.parse(openWith(key, readFileSync(older))?.toString('utf8') || '[]');
  const openBytes = (b: Buffer) => {
    for (const k of [key, ...others.map(keyOf)]) {
      const plain = openWith(k, b);
      if (plain) return plain;
    }
    return null;
  };
  return {
    /** Every secret that something here may be encrypted with. Only a backup needs them. */
    secrets: () => [raw, ...others],
    /** Lets this vault open what was encrypted elsewhere too. */
    learn(more: string[]) {
      others = [...new Set([...others, ...more])].filter((s) => s !== raw);
      if (others.length) writeFileSync(older, sealBytes(Buffer.from(JSON.stringify(others))), { mode: 0o600 });
    },
    sealBytes,
    openBytes,
    seal: (plain: string) => sealBytes(Buffer.from(plain, 'utf8')).toString('base64'),
    open: (sealed: string) => openBytes(Buffer.from(sealed, 'base64'))?.toString('utf8') ?? '',
  };
};

export const hashPassword = (password: string, salt = randomBytes(16).toString('hex')) =>
  `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;

export const checkPassword = (password: string, saved: string) => {
  const [salt] = saved.split(':');
  const a = Buffer.from(hashPassword(password, salt));
  const b = Buffer.from(saved);
  return a.length === b.length && timingSafeEqual(a, b);
};

export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
