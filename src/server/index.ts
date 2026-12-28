import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { forgive, https, ip, limited, readBody, sameSite, send, serveApi, serveChat, serveHelp, servePage, type Who } from './http.ts';
import { BackupError, makeBackup, restoreBackup, tidyBackups, type Place } from './backup.ts';
import { openTeam } from './team.ts';
import { checkPassword, hashPassword, sha } from './vault.ts';
import { openWorkspace, VERSION } from './workspace.ts';
import { OWNER } from '../core/live.ts';

const env = process.env;
const port = Number(env.PORT || 4100);
const dist = resolve(import.meta.dirname, '../../dist');
const DAY = 864e5;

let team!: ReturnType<typeof openTeam>;
const dataDir = resolve(env.DATA_DIR || 'data');
const workspace = openWorkspace(dataDir, { keys: { anthropic: env.ANTHROPIC_API_KEY, openai: env.OPENAI_API_KEY }, plans: true, updates: true, team: (s) => (team = openTeam(s, (email) => (!owner().email ? 'Add your own email under Your account first, so that everyone can log in with theirs.' : email.toLowerCase() === owner().email.toLowerCase() ? 'That is your own email.' : ''))).host });
const { store, chatgpt } = workspace;

// Whoever opens a fresh install first would own it, so the first sign-in needs the code printed here.
const setupCode = randomBytes(6).toString('hex');

const cookie = (req: IncomingMessage) => /(?:^|;\s*)supportium=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
const signedIn = (req: IncomingMessage): Who => {
  const c = cookie(req);
  if (!c) return null;
  const r = store.db.prepare('SELECT expires, person FROM sessions WHERE hash = ?').get(sha(c));
  if (!r || Number(r.expires) <= Date.now()) return null;
  return r.person ? { agent: String(r.person) } : 'owner';
};
/** person is empty for the owner. */
const signIn = (req: IncomingMessage, res: ServerResponse, person = '') => {
  // Only wrong tries count toward the limit.
  forgive(`auth:${ip(req)}`);
  const token = randomBytes(32).toString('base64url');
  store.db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  store.db.prepare('INSERT INTO sessions (hash, expires, person) VALUES (?, ?, ?)').run(sha(token), Date.now() + 30 * DAY, person);
  res.setHeader('set-cookie', `supportium=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${https(req) ? '; Secure' : ''}`);
};

const SHORT = 'Use at least 10 characters for the password.';
/** The one owner of this Supportium. */
const owner = (): { name: string; email: string } => ({ name: '', email: '', ...JSON.parse(store.secret('account') || '{}') });
const agents = () => store.list('people').filter((p) => p.role === 'agent');
const agent = (email: string) => agents().find((p) => p.email?.toLowerCase() === email.toLowerCase());
// Checked when an email is not known, so that the time it takes gives nothing away.
const NOBODY = hashPassword(randomBytes(12).toString('hex'));

const auth = async (req: IncomingMessage, res: ServerResponse, what: string, body: Record<string, unknown>) => {
  const saved = store.secret('password');
  const account = owner();
  if (what === 'me') {
    const me = signedIn(req);
    const mate = me && me !== 'owner' ? store.get('people', me.agent) : undefined;
    const inside = me === 'owner' || !!mate;
    // An owner from before 1.2 has no email yet, so the login page asks for the password alone.
    return send(res, 200, { ready: !!saved, signedIn: inside, kept: !saved && !!store.list('bots').length, byEmail: !!account.email || !!agents().length, forgot: !!workspace.app.settings().mail?.link, ...(inside && (mate ? { name: mate.name, email: mate.email } : account)) });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Not possible.' });
  if (what === 'logout') {
    const c = cookie(req);
    if (c) store.db.prepare('DELETE FROM sessions WHERE hash = ?').run(sha(c));
    res.setHeader('set-cookie', 'supportium=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    return send(res, 200, {});
  }
  if (limited(`auth:${ip(req)}`, 10, 10 * 60_000)) return send(res, 429, { error: 'Too many tries. Wait ten minutes.' });
  const password = String(body.password ?? '');
  const next = { name: String(body.name ?? '').trim().slice(0, 80), email: String(body.email ?? '').trim().slice(0, 200) };
  const bad = /^\S+@\S+\.\S+$/.test(next.email) ? '' : 'That email does not look right.';
  if (what === 'setup') {
    if (saved) return send(res, 409, { error: 'This Supportium already has an owner.' });
    if (body.code !== setupCode) return send(res, 403, { error: 'That setup code is not right. It is printed where you started Supportium.' });
    if (bad) return send(res, 400, { error: bad });
    if (password.length < 10) return send(res, 400, { error: SHORT });
    store.setSecret('password', hashPassword(password));
    store.setSecret('account', JSON.stringify({ name: next.name || account.name, email: next.email }));
    workspace.app.nameOwner(next.name || account.name, next.email);
    // After a password reset the bots are still here, so nothing is added.
    if (!store.list('bots').length) workspace.begin({ example: !!body.example, company: String(body.company ?? '') });
    signIn(req, res);
    return send(res, 200, {});
  }
  if (what === 'invite') {
    const p = team.invited(body.code);
    return p ? send(res, 200, { name: p.name, email: p.email, company: workspace.app.settings().company, again: p.role === 'owner' || !p.invited }) : send(res, 404, { error: 'This link does not work any more. Ask for a new one.' });
  }
  if (what === 'forgot') {
    // The answer is the same for every address, so it tells nobody who works here.
    const email = next.email.toLowerCase();
    const p = email && email === account.email.toLowerCase() ? { id: OWNER, ...account } : agent(next.email);
    if (p?.email && !limited(`forgot:${email}`, 3, 3600e3)) void workspace.app.mail.reset({ name: p.name, email: p.email }, `?join=${team.link(p, 3600e3)}`);
    return send(res, 200, {});
  }
  if (what === 'join') {
    const p = team.invited(body.code);
    if (p?.role === 'owner') {
      if (password.length < 10) return send(res, 400, { error: SHORT });
      store.setSecret('password', hashPassword(password));
      store.setSecret(`invite:${OWNER}`, '');
      store.db.exec("DELETE FROM sessions WHERE person = ''");
      signIn(req, res);
      return send(res, 200, {});
    }
    if (!p) return send(res, 404, { error: 'This link does not work any more. Ask for a new one.' });
    if (password.length < 10) return send(res, 400, { error: SHORT });
    team.setPassword(p.id, password);
    workspace.app.arrived(p.id, next.name);
    signIn(req, res, p.id);
    return send(res, 200, {});
  }
  const me = what === 'account' ? signedIn(req) : null;
  if (me && me !== 'owner') {
    const p = store.get('people', me.agent);
    const own = store.secret(`password:${me.agent}`);
    if (!p || !own) return send(res, 401, { error: 'Log in first.' });
    if (!checkPassword(String(body.now ?? ''), own)) return send(res, 403, { error: 'Your current password is not right.' });
    if (bad) return send(res, 400, { error: bad });
    if (password && password.length < 10) return send(res, 400, { error: SHORT });
    const other = agent(next.email);
    if ((other && other.id !== p.id) || account.email.toLowerCase() === next.email.toLowerCase()) return send(res, 409, { error: 'Someone here has that email already.' });
    store.put('people', { ...p, email: next.email, updatedAt: new Date().toISOString() });
    if (password) {
      team.setPassword(p.id, password);
      signIn(req, res, p.id);
    }
    return send(res, 200, next);
  }
  if (what === 'account') {
    if (!me) return send(res, 401, { error: 'Log in first.' });
    if (!saved || !checkPassword(String(body.now ?? ''), saved)) return send(res, 403, { error: 'Your current password is not right.' });
    if (bad) return send(res, 400, { error: bad });
    if (password && password.length < 10) return send(res, 400, { error: SHORT });
    if (agent(next.email)) return send(res, 409, { error: 'Someone here has that email already.' });
    store.setSecret('account', JSON.stringify(next));
    workspace.app.nameOwner(next.name, next.email);
    if (!password) return send(res, 200, next);
    store.setSecret('password', hashPassword(password));
    // Every other device has to sign in again.
    store.db.exec("DELETE FROM sessions WHERE person = ''");
    signIn(req, res);
    return send(res, 200, next);
  }
  if (what === 'login') {
    if (agents().length && next.email.toLowerCase() !== account.email.toLowerCase()) {
      const p = agent(next.email);
      const own = p && store.secret(`password:${p.id}`);
      if (!checkPassword(password, own || NOBODY) || !p || !own) return send(res, 401, { error: 'That email and password do not match.' });
      signIn(req, res, p.id);
      return send(res, 200, {});
    }
    // The password is checked either way, so the time it takes does not tell whether the email was right.
    const right = !!saved && checkPassword(password, saved);
    if (!right || (account.email && account.email.toLowerCase() !== next.email.toLowerCase())) return send(res, 401, { error: account.email ? 'That email and password do not match.' : 'That password is not right.' });
    signIn(req, res);
    return send(res, 200, {});
  }
  return send(res, 404, { error: 'Nothing here.' });
};

const place: Place = { dir: dataDir, store, vault: workspace.vault, version: VERSION };
tidyBackups(dataDir);
/** Downloads that the owner has just asked for. Each address works once, for a minute. */
const ready = new Map<string, { password: string; until: number }>();
let restoring = false;
/** The whole Supportium in one file, and back. Only for the owner, and never without a password. */
const backup = async (req: IncomingMessage, res: ServerResponse, what: string, once: string) => {
  if (!sameSite(req) || signedIn(req) !== 'owner') return send(res, 401, { error: 'Only the owner can do this.' });
  for (const [k, r] of ready) if (r.until < Date.now()) ready.delete(k);
  if (what === 'backup' && req.method === 'GET') {
    const r = ready.get(once);
    ready.delete(once);
    if (!r) return send(res, 410, { error: 'This download has ended. Start it again in Settings.' });
    const file = makeBackup(place, r.password);
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="supportium-${new Date().toISOString().slice(0, 10)}.backup"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    // A broken download must not look like a whole one.
    file.on('error', (e) => { console.error(e); res.destroy(); });
    res.on('close', () => file.destroy());
    return void file.pipe(res);
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Not possible.' });
  if (limited(`auth:${ip(req)}`, 10, 10 * 60_000)) return send(res, 429, { error: 'Too many tries. Wait ten minutes.' });
  if (what === 'backup') {
    if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'Send JSON.' });
    const password = String((await readBody(req)).password ?? '');
    if (!checkPassword(password, store.secret('password') ?? NOBODY)) return send(res, 403, { error: 'Your password is not right.' });
    forgive(`auth:${ip(req)}`);
    const name = randomBytes(24).toString('base64url');
    ready.set(name, { password, until: Date.now() + 60_000 });
    return send(res, 200, { at: `/api/owner/backup/${name}` });
  }
  if (req.headers['content-type'] !== 'application/octet-stream') return send(res, 415, { error: 'Send the file itself.' });
  if (restoring) return send(res, 409, { error: 'A backup is being put back already.' });
  restoring = true;
  try {
    const done = await restoreBackup(place, req, decodeURIComponent(String(req.headers['x-supportium-password'] ?? '')));
    console.log(`Restored the backup from ${done.at}. What was here before is in ${done.kept}.`);
    return send(res, 200, done);
  } catch (e) {
    // The browser is still sending. Without this it sees a broken line and not the reason.
    if (!req.readableEnded) { res.setHeader('connection', 'close'); req.resume(); }
    if (e instanceof BackupError) return send(res, 400, { error: e.message });
    console.error(e);
    return send(res, 500, { error: (e as { code?: string }).code === 'ENOSPC' ? 'There is not enough room on the server for this. Nothing was changed.' : 'The backup could not be put back. Nothing was changed.' });
  } finally {
    restoring = false;
  }
};

/** The owner comes back here after signing in to ChatGPT. Their cookie belongs to localhost, so the one-time state in the address is the proof. */
const back = async (res: ServerResponse, query: URLSearchParams) => {
  const done = await chatgpt?.finish(query);
  if (!done) return send(res, 400, { error: 'This sign-in is not known here, or it took too long. Start again in Settings.' });
  if (done.how === 'ok') workspace.app.connectPlan('chatgpt');
  res.writeHead(303, { location: `${done.home}/?chatgpt=${done.how}#setup/models`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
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
    const own = /^\/api\/owner\/(backup|restore)(?:\/([\w-]+))?$/.exec(path);
    if (own) {
      backup(req, res, own[1], own[2] ?? '').catch((e) => {
        console.error(e);
        if (!res.headersSent) send(res, 500, { error: 'Something went wrong here.' });
      });
    } else if (path.startsWith('/api/')) {
      serveApi(req, res, path, { workspace, who: () => signedIn(req), auth: (what, body) => auth(req, res, what, body) }).catch((e) => {
        console.error(e);
        if (!res.headersSent) send(res, 500, { error: 'Something went wrong here.' });
      });
    } else if (path === '/help' || path.startsWith('/help/')) {
      serveHelp(req, res, url, workspace, dist).catch((e) => {
        console.error(e);
        if (!res.headersSent) send(res, 500, { error: 'Something went wrong here.' });
      });
    } else if (path === '/chat') serveChat(req, res, url, workspace);
    else if (path === '/' && env.HELP_HOST && req.headers.host === env.HELP_HOST) {
      res.writeHead(302, { location: '/help' });
      res.end();
    } else servePage(req, res, path, dist, path.startsWith('/example') ? { fallback: 'example.html' } : {});
  } catch {
    if (!res.headersSent) send(res, 400, { error: 'That address is not right.' });
  }
});

// An install from before 1.4 knows its owner's name already.
if (owner().name) workspace.app.nameOwner(owner().name, owner().email);
// A large backup may take a while on a slow line.
server.requestTimeout = 3600e3;
server.listen(port, () => {
  const at = `http://localhost:${port}`;
  console.log(store.secret('password') ? `Supportium is running at ${at}` : `Supportium is running. Sign up here:\n\n  ${at}/?setup=${setupCode}\n`);
});
setInterval(() => {
  workspace.app.tidy();
  void workspace.app.refresh();
}, 6 * 3600e3).unref();
setInterval(() => workspace.app.expire(), 10 * 60e3).unref();
// Asks at most once a day. Nobody hears about it when GitHub cannot be reached, because nothing here depends on it.
const lookForUpdate = () => { if (store.secret('password')) void workspace.app.update().catch(() => {}); };
setTimeout(lookForUpdate, 20e3).unref();
setInterval(lookForUpdate, 3600e3).unref();
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    server.close();
    store.db.close();
    process.exit(0);
  });
