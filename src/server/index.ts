import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { https, ip, limited, send, serveApi, servePage } from './http.ts';
import { checkPassword, hashPassword, sha } from './vault.ts';
import { openWorkspace } from './workspace.ts';

const env = process.env;
const port = Number(env.PORT || 4100);
const dist = resolve(import.meta.dirname, '../../dist');
const DAY = 864e5;

const workspace = openWorkspace(resolve(env.DATA_DIR || 'data'), { keys: { anthropic: env.ANTHROPIC_API_KEY, openai: env.OPENAI_API_KEY }, plans: true });
const { store, chatgpt } = workspace;

// Whoever opens a fresh install first would own it, so the first sign-in needs the code printed here.
const setupCode = randomBytes(6).toString('hex');

const cookie = (req: IncomingMessage) => /(?:^|;\s*)supportium=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
const signedIn = (req: IncomingMessage) => {
  const c = cookie(req);
  if (!c) return false;
  const r = store.db.prepare('SELECT expires FROM sessions WHERE hash = ?').get(sha(c));
  return !!r && Number(r.expires) > Date.now();
};
const signIn = (req: IncomingMessage, res: ServerResponse) => {
  const token = randomBytes(32).toString('base64url');
  store.db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  store.db.prepare('INSERT INTO sessions (hash, expires) VALUES (?, ?)').run(sha(token), Date.now() + 30 * DAY);
  res.setHeader('set-cookie', `supportium=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${https(req) ? '; Secure' : ''}`);
};

const auth = async (req: IncomingMessage, res: ServerResponse, what: string, body: Record<string, unknown>) => {
  const saved = store.secret('password');
  if (what === 'me') return send(res, 200, { ready: !!saved, signedIn: signedIn(req), kept: !saved && !!store.list('bots').length });
  if (req.method !== 'POST') return send(res, 405, { error: 'Not possible.' });
  if (what === 'logout') {
    const c = cookie(req);
    if (c) store.db.prepare('DELETE FROM sessions WHERE hash = ?').run(sha(c));
    res.setHeader('set-cookie', 'supportium=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    return send(res, 200, {});
  }
  if (limited(`auth:${ip(req)}`, 10, 10 * 60_000)) return send(res, 429, { error: 'Too many tries. Wait ten minutes.' });
  const password = String(body.password ?? '');
  if (what === 'setup') {
    if (saved) return send(res, 409, { error: 'This Supportium already has an owner.' });
    if (body.code !== setupCode) return send(res, 403, { error: 'That setup code is not right. It is printed where you started Supportium.' });
    if (password.length < 10) return send(res, 400, { error: 'Use at least 10 characters.' });
    store.setSecret('password', hashPassword(password));
    // After a password reset the bots are still here, so nothing is added.
    if (!store.list('bots').length) workspace.begin({ example: !!body.example, company: String(body.company ?? '') });
    signIn(req, res);
    return send(res, 200, {});
  }
  if (what === 'password') {
    if (!signedIn(req)) return send(res, 401, { error: 'Sign in first.' });
    if (!saved || !checkPassword(String(body.now ?? ''), saved)) return send(res, 403, { error: 'Your current password is not right.' });
    if (password.length < 10) return send(res, 400, { error: 'Use at least 10 characters.' });
    store.setSecret('password', hashPassword(password));
    // Every other device has to sign in again.
    store.db.exec('DELETE FROM sessions');
    signIn(req, res);
    return send(res, 200, {});
  }
  if (what === 'login') {
    if (!saved || !checkPassword(password, saved)) return send(res, 401, { error: 'That password is not right.' });
    signIn(req, res);
    return send(res, 200, {});
  }
  return send(res, 404, { error: 'Nothing here.' });
};

/** The owner comes back here after signing in to ChatGPT. Their cookie belongs to localhost, so the one-time state in the address is the proof. */
const back = async (res: ServerResponse, query: URLSearchParams) => {
  const done = await chatgpt?.finish(query);
  if (!done) return send(res, 400, { error: 'This sign-in is not known here, or it took too long. Start again in Settings.' });
  if (done.how === 'ok') workspace.app.connectPlan('chatgpt');
  res.writeHead(303, { location: `${done.home}/?chatgpt=${done.how}#setup`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  res.end();
};

export const server = createServer((req, res) => {
  let path = '/';
  try {
    const url = new URL(req.url ?? '/', 'http://x');
    path = url.pathname;
    if (path === '/auth/callback' && req.method === 'GET') {
      back(res, url.searchParams).catch((e) => {
        console.error(e);
        if (!res.headersSent) send(res, 500, { error: 'Something went wrong here.' });
      });
      return;
    }
    if (path.startsWith('/api/')) {
      serveApi(req, res, path, { workspace, owner: () => signedIn(req), auth: (what, body) => auth(req, res, what, body) }).catch((e) => {
        console.error(e);
        if (!res.headersSent) send(res, 500, { error: 'Something went wrong here.' });
      });
    } else servePage(req, res, path, dist, path.startsWith('/example') ? { fallback: 'example.html' } : {});
  } catch {
    if (!res.headersSent) send(res, 400, { error: 'That address is not right.' });
  }
});

server.listen(port, () => {
  const at = `http://localhost:${port}`;
  console.log(store.secret('password') ? `Supportium is running at ${at}` : `Supportium is running. Create your owner account:\n\n  ${at}/?setup=${setupCode}\n`);
});
setInterval(() => workspace.app.tidy(), 6 * 3600e3).unref();
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    server.close();
    store.db.close();
    process.exit(0);
  });
