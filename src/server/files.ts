import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Host } from '../core/api.ts';

/** Files of chats, each encrypted under a name that says nothing. Never served as they lie here. */
export const openFiles = (dataDir: string, vault: { sealBytes(b: Uint8Array): Buffer; openBytes(b: Buffer): Buffer | null }): NonNullable<Host['files']> => {
  const dir = join(dataDir, 'files');
  const at = (id: string) => {
    if (!/^fil_[a-z0-9]{6,20}$/.test(id)) throw new Error('Not a file of ours.');
    return join(dir, id);
  };
  return {
    write(id, data) {
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      writeFileSync(at(id), vault.sealBytes(data), { mode: 0o600 });
    },
    read: (id) => (existsSync(at(id)) ? vault.openBytes(readFileSync(at(id))) : null),
    remove: (id) => rmSync(at(id), { force: true }),
  };
};
