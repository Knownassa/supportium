// npm run reset-password: for an owner who is locked out. It needs the server's own
// files, so only someone who runs this Supportium can use it. Nothing else is touched.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SqliteStore } from './sqlite.ts';

const file = join(resolve(process.env.DATA_DIR || 'data'), 'supportium.sqlite');
if (!existsSync(file)) {
  console.error(`There is no Supportium in ${file}. Set DATA_DIR to its data folder.`);
  process.exit(1);
}
const store = new SqliteStore(file);
store.setSecret('password', '');
store.db.exec('DELETE FROM sessions');
store.db.close();
console.log('The password is gone, and every device is signed out. Start Supportium again: it prints a setup code for a new password.');
