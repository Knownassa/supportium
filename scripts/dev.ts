// Runs the server and the dashboard with live reload.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';

if (!existsSync('dist/widget.js')) await (await import('vite')).build({ configFile: 'vite.widget.config.ts', logLevel: 'warn' });
const api = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--watch-path=src/core', '--watch-path=src/server', 'src/server/index.ts'], { stdio: 'inherit' });
const web = await createServer();
await web.listen();
console.log('Dashboard with live reload: http://localhost:4101');
process.on('SIGINT', () => {
  api.kill();
  void web.close().then(() => process.exit(0));
});
