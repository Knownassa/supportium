import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { createApp } from '../core/api.ts';
import { seed } from '../core/seed.ts';
import type { Settings } from '../core/types.ts';
import { anthropicModel, anthropicModels, openaiModel, openaiModels } from './models.ts';
import { SqliteStore } from './sqlite.ts';
import { checkPassword, hashPassword, openVault, sha } from './vault.ts';
import { callAction, readPage } from './web.ts';

const env = process.env;
const port = Number(env.PORT || 4100);
const dataDir = resolve(env.DATA_DIR || 'data');
const dist = resolve(import.meta.dirname, '../../dist');
const DAY = 864e5;
mkdirSync(dataDir, { recursive: true });

const store = new SqliteStore(join(dataDir, 'supportium.sqlite'));
const vault = openVault(dataDir);
const key = (s: Settings) => {
  const own = store.secret('provider-key');
  if (own) return vault.open(own);
  return (s.provider.kind === 'anthropic' ? env.ANTHROPIC_API_KEY : env.OPENAI_API_KEY) ?? '';
};
const base = (s: Settings) => s.provider.baseUrl || 'https://api.openai.com/v1';

const app = createApp({
  store,
  model(s) {
    const { kind, model } = s.provider;
    if (kind === 'none' || !model) return null;
    if (kind === 'anthropic') return key(s) ? anthropicModel(key(s), model, s.provider.baseUrl || undefined) : null;
    return openaiModel(key(s), model, base(s));
  },
  listModels: (s) => (s.provider.kind === 'anthropic' ? anthropicModels(key(s), s.provider.baseUrl || undefined) : openaiModels(key(s), base(s))),
  saveKey: (k) => store.setSecret('provider-key', k && vault.seal(k)),
  readPage,
  callAction,
  log: (m) => console.error(m),
});

// Whoever opens a fresh install first would own it, so the first sign-in needs the code printed here.
const setupCode = randomBytes(6).toString('hex');

const rate = new Map<string, { n: number; until: number }>();
const limited = (name: string, max: number, ms: number) => {
  const now = Date.now();
  if (rate.size > 20_000) for (const [k, v] of rate) if (v.until < now) rate.delete(k);
  const r = rate.get(name);
  if (!r || r.until < now) {
    rate.set(name, { n: 1, until: now + ms });
    return false;
  }
  return ++r.n > max;
};
const ip = (req: IncomingMessage) =>
  (env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim()) || req.socket.remoteAddress || '';

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};
const readBody = async (req: IncomingMessage) => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 512 * 1024) throw new Error('too big');
    chunks.push(c);
  }
  return size ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
};
const cookie = (req: IncomingMessage) => /(?:^|;\s*)supportium=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
const signedIn = (req: IncomingMessage) => {
  const c = cookie(req);
  if (!c) return false;
  const r = store.db.prepare('SELECT expires FROM sessions WHERE hash = ?').get(sha(c));
  return !!r && Number(r.expires) > Date.now();
};
const https = (req: IncomingMessage) => env.TRUST_PROXY === '1' && req.headers['x-forwarded-proto'] === 'https';
const signIn = (req: IncomingMessage, res: ServerResponse) => {
  const token = randomBytes(32).toString('base64url');
  store.db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  store.db.prepare('INSERT INTO sessions (hash, expires) VALUES (?, ?)').run(sha(token), Date.now() + 30 * DAY);
  res.setHeader('set-cookie', `supportium=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${https(req) ? '; Secure' : ''}`);
};

const auth = async (req: IncomingMessage, res: ServerResponse, what: string, body: Record<string, unknown>) => {
  const saved = store.secret('password');
  if (what === 'me') return send(res, 200, { ready: !!saved, signedIn: signedIn(req) });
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
    if (body.example) seed(store, new Date().toISOString());
    else {
      const now = new Date().toISOString();
      store.put('bots', {
        id: 'bot_first', name: 'Sunny', role: 'Answers questions about our business.', instructions: '', color: '#c6de41',
        welcome: 'Hi! What can I help you with?', quickReplies: [], beyond: 'careful', guide: true, skillIds: [], createdAt: now, updatedAt: now,
      });
      store.put('settings', { ...app.settings(), company: String(body.company ?? '').slice(0, 80) });
    }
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

const api = async (req: IncomingMessage, res: ServerResponse, path: string) => {
  const origin = req.headers.origin;
  const own = !origin || (URL.canParse(origin) && new URL(origin).host === req.headers.host);
  const inside = path.startsWith('/api/owner') || path.startsWith('/api/auth');
  if (!own) {
    if (inside || !app.settings().origins.includes(origin)) {
      return send(res, 403, { error: 'This website is not on the allowed list. Add it in Supportium under Settings.' });
    }
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('vary', 'origin');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type, x-supportium-chat', 'access-control-max-age': '600' });
      return res.end();
    }
  }
  if (path === '/api/health') return send(res, 200, { ok: true });
  // A form on another site cannot send JSON, so this stops forged requests.
  if (req.method !== 'GET' && !/^application\/json/.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'Send JSON.' });
  let body: Record<string, unknown> = {};
  if (req.method !== 'GET') {
    try {
      body = await readBody(req);
    } catch {
      return send(res, 400, { error: 'That request could not be read.' });
    }
  }
  if (path.startsWith('/api/auth/')) return auth(req, res, path.slice(10), body ?? {});
  if (!inside && req.method === 'POST' && limited(`chat:${ip(req)}`, 40, 60_000)) return send(res, 429, { error: 'That is a lot of messages. Wait a minute.' });
  const r = await app.handle({ method: req.method ?? 'GET', path, body, owner: inside && signedIn(req), token: String(req.headers['x-supportium-chat'] ?? '') });
  return send(res, r.status, r.body);
};

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.map': 'application/json',
};
const page = (req: IncomingMessage, res: ServerResponse, path: string) => {
  const wanted = resolve(dist, `.${normalize(decodeURIComponent(path))}`);
  let file = wanted === dist || !wanted.startsWith(dist + sep) || !existsSync(wanted) || !statSync(wanted).isFile() ? join(dist, path.startsWith('/example') ? 'example.html' : 'index.html') : wanted;
  if (!existsSync(file)) return send(res, 503, { error: 'Run "npm run build" first.' });
  const ext = extname(file);
  res.writeHead(200, {
    'content-type': types[ext] ?? 'application/octet-stream',
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : path === '/widget.js' ? 'public, max-age=300' : 'no-cache',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    ...(ext === '.html' && {
      'x-frame-options': 'SAMEORIGIN',
      'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
    }),
    ...(path === '/widget.js' && { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }),
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
};

export const server = createServer((req, res) => {
  let path = '/';
  try {
    path = new URL(req.url ?? '/', 'http://x').pathname;
    if (path.startsWith('/api/')) {
      api(req, res, path).catch((e) => {
        console.error(e);
        if (!res.headersSent) send(res, 500, { error: 'Something went wrong here.' });
      });
    } else page(req, res, path);
  } catch {
    if (!res.headersSent) send(res, 400, { error: 'That address is not right.' });
  }
});

server.listen(port, () => {
  const at = `http://localhost:${port}`;
  console.log(store.secret('password') ? `Supportium is running at ${at}` : `Supportium is running. Create your owner account:\n\n  ${at}/?setup=${setupCode}\n`);
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    server.close();
    store.db.close();
    process.exit(0);
  });
