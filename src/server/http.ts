import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { brandOf, chatColor, letterIcon } from '../core/brand.ts';
import { markOf } from '../core/check.ts';
import { behind, MAIN } from '../core/crew.ts';
import { MAX_FILE } from '../core/files.ts';
import { helpHits, helpPage, helpScript, helpStyle, helpVote } from '../core/help.ts';
import type { Workspace } from './workspace.ts';

const env = process.env;

export const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

const readBytes = async (req: IncomingMessage, most: number) => {
  if (Number(req.headers['content-length']) > most) throw new Error('too big');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > most) throw new Error('too big');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
};
const readRaw = async (req: IncomingMessage) => (await readBytes(req, 512 * 1024)).toString('utf8');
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

/** A file goes in as plain bytes and comes out as something a browser will never run. */
const serveFile = async (req: IncomingMessage, res: ServerResponse, path: string, app: Workspace['app'], me: Who) => {
  const by = { method: req.method ?? 'GET', path, owner: me === 'owner', ...(me && me !== 'owner' && me), token: String(req.headers['x-supportium-chat'] ?? '') };
  if (req.method === 'POST') {
    // No form can send this type, so another website cannot send files in someone's name.
    if (req.headers['content-type'] !== 'application/octet-stream') return send(res, 415, { error: 'Send the file itself.' });
    if (!me && limited(`file:${ip(req)}`, 20, 10 * 60_000)) return send(res, 429, { error: 'That is a lot of files. Wait a few minutes.' });
    let data: Buffer;
    let name: string;
    try {
      name = decodeURIComponent(String(req.headers['x-supportium-name'] ?? ''));
      data = await readBytes(req, MAX_FILE);
    } catch {
      // Read to the end what is only a little too large. Otherwise the browser sees a broken line and not the reason.
      if (Number(req.headers['content-length']) < 4 * MAX_FILE) for await (const _ of req.iterator({ destroyOnReturn: false })) continue;
      else res.setHeader('connection', 'close');
      return send(res, 413, { error: 'This file is too large. The most is 10 MB.' });
    }
    const r = await app.file({ ...by, data, name, secs: Number(req.headers['x-supportium-secs']) || 0 });
    return send(res, r.status, 'body' in r ? r.body : {});
  }
  const r = await app.file(by);
  if ('body' in r) return send(res, r.status, r.body);
  const show = /^(image|audio)\//.test(r.type);
  res.writeHead(200, {
    'content-type': show ? r.type : 'application/octet-stream', 'content-length': r.data.length,
    'content-disposition': `${show ? 'inline' : 'attachment'}; filename="${r.name.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(r.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, max-age=3600', 'referrer-policy': 'no-referrer',
    ...(r.sum && { 'repr-digest': `sha-256=:${Buffer.from(r.sum, 'hex').toString('base64')}:` }),
  });
  return res.end(r.data);
};

/** One request to a workspace, from its owner's dashboard or from a visitor's chat. */
export const serveApi = async (req: IncomingMessage, res: ServerResponse, path: string, { workspace: { app, store, slackEvent }, who, auth }: Door) => {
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
      res.writeHead(204, { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type, x-supportium-chat, x-supportium-name, x-supportium-secs', 'access-control-max-age': '600' });
      return res.end();
    }
  }
  if (path === '/api/health') return send(res, 200, { ok: true });
  if (path.startsWith('/api/media/') && req.method === 'GET') {
    const m = store.get('media', path.slice(11));
    if (!m) return send(res, 404, { error: 'That picture is not here.' });
    res.writeHead(200, { 'content-type': m.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'", 'cross-origin-resource-policy': 'cross-origin' });
    return res.end(Buffer.from(m.data, 'base64'));
  }
  if (path === '/api/slack/events' && req.method === 'POST') {
    // Signed by Slack over these exact bytes, so they are read before anything else is.
    const r = slackEvent(await readRaw(req).catch(() => ''), req.headers);
    return send(res, r.status, r.body);
  }
  if (/^\/api\/(?:chat|owner\/conversations)\/[\w-]+\/file(?:\/[\w-]+)?$/.test(path)) return serveFile(req, res, path, app, inside ? await who() : null);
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
  // An answer goes out while it is being written, when the chat asked for that.
  let sent = '';
  let last = 0;
  const line = (what: unknown) => {
    if (!res.headersSent) res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no', 'x-content-type-options': 'nosniff' });
    if (!res.destroyed) res.write(`${JSON.stringify(what)}\n`);
  };
  const wrote = (text: string, bot: string) => {
    if (text && Date.now() - last < 50) return;
    let same = 0;
    while (same < sent.length && sent[same] === text[same]) same++;
    line({ from: same, add: text.slice(same), bot });
    sent = text;
    last = Date.now();
  };
  const live = !inside && req.method === 'POST' && String(req.headers.accept ?? '').includes('application/x-ndjson');
  const r = await app.handle({ ...(live && { wrote }), method: req.method ?? 'GET', path, body, owner: me === 'owner', ...(me && me !== 'owner' && me), token: String(req.headers['x-supportium-chat'] ?? ''), home: nearby(req), ...(elsewhere && { origin: req.headers.origin }) });
  if (res.headersSent) {
    line({ status: r.status, body: r.body });
    return res.end();
  }
  return send(res, r.status, r.body);
};

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.map': 'application/json',
};
export const POLICY = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";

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

/** The chat as a page of its own, for a mobile app or a link. The words in it follow the visitor's language. */
export const serveChat = (req: IncomingMessage, res: ServerResponse, url: URL, { app, store, at }: Workspace) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Not possible.' });
  const s = app.settings();
  const { icon } = brandOf(s);
  // The colour of the chat's own top, so that nothing flashes before it is there.
  const color = attr(chatColor(s, behind(store, MAIN).bots[0] ?? brandOf(s)));
  const lang = (url.searchParams.get('lang') ?? req.headers['accept-language'] ?? '').toLowerCase().startsWith('bn') ? 'bn' : 'en';
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', vary: 'accept-language', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'SAMEORIGIN', 'content-security-policy': POLICY,
  });
  if (req.method === 'HEAD') return res.end();
  res.end(`<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<title>${attr(s.company || 'Support')}</title><meta name="robots" content="noindex"><meta name="theme-color" content="${color}"><link rel="icon" href="${attr(icon || `data:image/svg+xml,${encodeURIComponent(letterIcon(s.company || 'S', color))}`)}">
<style>html{background:${color};--supportium-top:env(safe-area-inset-top);--supportium-bottom:env(safe-area-inset-bottom)}body{margin:0;height:100dvh;overflow:hidden}</style></head>
<body><script src="${at}/widget.js" data-page${url.searchParams.has('back') ? ' data-back' : ''} defer></script></body></html>`);
};

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
let font: string | undefined;

/** The public help center of a workspace. dist holds the font that the dashboard uses. */
export const serveHelp = async (req: IncomingMessage, res: ServerResponse, url: URL, { app, store, at }: Workspace, dist: string) => {
  const root = `${at}/help`;
  const path = url.pathname.slice(root.length);
  const s = app.settings();
  if (!s.help?.on) return send(res, 404, { error: 'There is no help center here.' });
  const text = (type: string, body: string, status = 200, also: Record<string, string> = {}) => {
    res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'x-content-type-options': 'nosniff', ...also });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  if (path === '/vote' && req.method === 'POST') {
    if (!sameSite(req) || !/^application\/json/.test(req.headers['content-type'] ?? '')) return send(res, 403, { error: 'Not from here.' });
    if (limited(`vote:${ip(req)}`, 20, 3600e3)) return send(res, 429, { error: 'That is a lot of votes.' });
    const body = await readBody(req).catch(() => ({}));
    return send(res, helpVote(store, s, String(body?.id ?? ''), body?.yes === true) ? 200 : 404, {});
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Not possible.' });
  if (path === '/find') return limited(`find:${ip(req)}`, 120, 60_000) ? send(res, 429, { error: 'Wait a moment.' }) : send(res, 200, { hits: helpHits(store, s, url.searchParams.get('q') ?? '', root) });
  if (path === '/help.js')
    return text('text/javascript', `(${helpScript})(document, async (q) => (await (await fetch('${root}/find?q=' + encodeURIComponent(q))).json()).hits, (id, yes) => void fetch('${root}/vote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, yes }) }));`, 200, { 'cache-control': 'public, max-age=3600' });
  const look = brandOf(s);
  const icon = /^data:(image\/\w+);base64,(.+)$/.exec(look.icon);
  // At an address of its own, so that search engines can show it too.
  if (path === '/icon') {
    const data = icon ? Buffer.from(icon[2], 'base64') : Buffer.from(letterIcon(s.company || s.help.title, look.color));
    res.writeHead(200, { 'content-type': icon?.[1] ?? 'image/svg+xml', 'content-length': data.length, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" });
    return res.end(req.method === 'HEAD' ? undefined : data);
  }
  if (path === '/font.woff2') {
    font ??= existsSync(join(dist, 'assets')) ? readdirSync(join(dist, 'assets')).find((f) => /latin-wght-normal.*\.woff2$/.test(f) && !/ext/.test(f)) ?? '' : '';
    if (!font) return send(res, 404, { error: 'Nothing here.' });
    res.writeHead(200, { 'content-type': 'font/woff2', 'cache-control': 'public, max-age=31536000' });
    return createReadStream(join(dist, 'assets', font)).pipe(res);
  }
  const base = s.help.base || `${https(req) ? 'https' : 'http'}://${req.headers.host ?? ''}${at}`;
  if (path === '/sitemap.xml') {
    const pages = [helpPage(store, s, '')!, ...store.list('articles').flatMap((a) => helpPage(store, s, `a/${a.id.slice(4)}`) ?? []).filter((p) => p.status === 200)];
    return text('application/xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map((p) => `<url><loc>${attr(`${base}/help${p.path && `/${p.path}`}`)}</loc></url>`).join('')}</urlset>`);
  }
  let place: string;
  try {
    place = decodeURIComponent(path);
  } catch {
    return send(res, 400, { error: 'That address is not right.' });
  }
  const q = url.searchParams.get('q') ?? '';
  const p = helpPage(store, s, place, q, root)!;
  const here = attr(`${base}/help${p.path && `/${p.path}`}`);
  return text('text/html', `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${attr(p.title)}</title>${p.about ? `<meta name="description" content="${attr(p.about)}"><meta property="og:description" content="${attr(p.about)}">` : ''}<meta property="og:title" content="${attr(p.title)}"><meta property="og:type" content="${p.data ? 'article' : 'website'}">
${p.status === 200 && !q ? `<link rel="canonical" href="${here}">` : '<meta name="robots" content="noindex">'}<link rel="icon" type="${icon?.[1] ?? 'image/svg+xml'}" href="${root}/icon?${markOf(look.icon || look.color)}">${icon ? `<link rel="apple-touch-icon" href="${root}/icon?${markOf(look.icon)}">` : ''}<meta name="theme-color" content="${look.color}">
<style>@font-face{font-family:"Plus Jakarta Sans";src:url("${root}/font.woff2") format("woff2");font-weight:200 800;font-display:swap;unicode-range:U+0-24F,U+2000-206F,U+20A0-20BF}body{margin:0}${helpStyle}</style>
${p.data ? `<script type="application/ld+json">${JSON.stringify(p.data).replace(/</g, '\\u003c')}</script>` : ''}</head>
<body>${p.html}<script src="${root}/help.js" defer></script>${s.help.door ? `<script src="${at}/widget.js" ${s.help.door === 'main' ? '' : `data-bot="${attr(s.help.door)}" `}defer></script>` : ''}</body></html>`, p.status, {
    'cache-control': 'no-cache', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
  });
};
