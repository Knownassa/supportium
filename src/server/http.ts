import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { Workspace } from './workspace.ts';

const env = process.env;

export const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

const readRaw = async (req: IncomingMessage) => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 512 * 1024) throw new Error('too big');
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString('utf8');
};
export const readBody = async (req: IncomingMessage) => JSON.parse((await readRaw(req)) || '{}');

const rate = new Map<string, { n: number; until: number }>();
/** True once this name has been used more than max times in ms. */
export const limited = (name: string, max: number, ms: number) => {
  const now = Date.now();
  if (rate.size > 20_000) for (const [k, v] of rate) if (v.until < now) rate.delete(k);
  const r = rate.get(name);
  if (!r || r.until < now) {
    rate.set(name, { n: 1, until: now + ms });
    return false;
  }
  return ++r.n > max;
};
/** Starts counting this name again. */
export const forgive = (name: string) => rate.delete(name);

export const ip = (req: IncomingMessage) =>
  (env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim()) || req.socket.remoteAddress || '';
export const https = (req: IncomingMessage) => env.TRUST_PROXY === '1' && req.headers['x-forwarded-proto'] === 'https';

/** The request comes from this server's own pages, or names no website at all. */
export const sameSite = (req: IncomingMessage) => {
  const origin = req.headers.origin;
  return !origin || (URL.canParse(origin) && new URL(origin).host === req.headers.host);
};

/** Where the dashboard was opened, when that is on this same computer. */
export const nearby = (req: IncomingMessage) => {
  const host = req.headers.host ?? '';
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host) && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'] ? `http://${host}` : undefined;
};

/** The owner, a teammate by their id, or nobody. */
export type Who = 'owner' | { agent: string } | null;

export interface Door {
  workspace: Workspace;
  /** Whose session is this? Only asked for the team's side. */
  who: () => Who | Promise<Who>;
  /** Handles /api/auth/. Without it, that side does not exist. */
  auth?: (what: string, body: Record<string, unknown>) => unknown;
}

/** One request to a workspace, from its owner's dashboard or from a visitor's chat. */
export const serveApi = async (req: IncomingMessage, res: ServerResponse, path: string, { workspace: { app, slackEvent }, who, auth }: Door) => {
  const inside = path.startsWith('/api/owner') || path.startsWith('/api/auth');
  const elsewhere = !sameSite(req);
  if (elsewhere) {
    const origin = req.headers.origin!;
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
  if (path === '/api/slack/events' && req.method === 'POST') {
    // Signed by Slack over these exact bytes, so they are read before anything else is.
    const r = slackEvent(await readRaw(req).catch(() => ''), req.headers);
    return send(res, r.status, r.body);
  }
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
  if (path.startsWith('/api/auth/')) return auth ? auth(path.slice(10), body ?? {}) : send(res, 404, { error: 'Nothing here.' });
  if (!inside && req.method === 'POST' && limited(`chat:${ip(req)}`, 40, 60_000)) return send(res, 429, { error: 'That is a lot of messages. Wait a minute.' });
  const me = inside ? await who() : null;
  const r = await app.handle({ method: req.method ?? 'GET', path, body, owner: me === 'owner', ...(me && me !== 'owner' && me), token: String(req.headers['x-supportium-chat'] ?? ''), home: nearby(req), ...(elsewhere && { origin: req.headers.origin }) });
  return send(res, r.status, r.body);
};

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.map': 'application/json',
};
export const POLICY = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";

/** Serves the built files in a folder. Any other address gets the fallback page. */
export const servePage = (req: IncomingMessage, res: ServerResponse, path: string, dist: string, { fallback = 'index.html', policy = POLICY } = {}) => {
  const wanted = resolve(dist, `.${normalize(decodeURIComponent(path))}`);
  const found = wanted.startsWith(dist + sep) && existsSync(wanted) && statSync(wanted).isFile();
  const file = found ? wanted : join(dist, fallback);
  if (!existsSync(file)) return send(res, 503, { error: 'Run "npm run build" first.' });
  const ext = extname(file);
  res.writeHead(200, {
    'content-type': types[ext] ?? 'application/octet-stream',
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : path === '/widget.js' ? 'public, max-age=300' : 'no-cache',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    ...(ext === '.html' && { 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': policy }),
    ...(path === '/widget.js' && { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }),
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
};
