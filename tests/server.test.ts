import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { assertPublic, findPages, htmlToText, noticeBody, privateIp } from '../src/server/web.ts';

const dir = mkdtempSync(join(tmpdir(), 'supportium-'));
const port = 20000 + Math.floor(Math.random() * 20000);
const at = `http://localhost:${port}`;
let child: ChildProcess;
let ai: Server;
let aiAt = '';
let code = '';
let cookie = '';
const heard: { path: string; auth: string; body: any }[] = [];

before(async () => {
  // Stands in for an AI provider, in both formats: first a search, then the answer.
  ai = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const body = JSON.parse(raw || '{}');
    heard.push({ path: req.url!, auth: String(req.headers.authorization ?? req.headers['x-api-key'] ?? ''), body });
    const first = !JSON.stringify(body.messages ?? []).includes('tool_result') && !(body.messages ?? []).some((m: any) => m.role === 'tool');
    const name = first ? 'search_knowledge' : 'answer';
    const input = first ? { query: 'paper' } : { text: 'Matte hides fingerprints.', based_on: 'knowledge', article_ids: ['art_paper'], sure: true };
    res.setHeader('content-type', 'application/json');
    if (req.url!.includes('/v1/messages'))
      return res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'tool_use', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'tool_use', id: `t${heard.length}`, name, input }] }));
    res.end(JSON.stringify({ choices: [{ message: { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(input) } }] } }] }));
  }).listen(0);
  await new Promise((ok) => ai.once('listening', ok));
  aiAt = `http://localhost:${(ai.address() as AddressInfo).port}`;
  await start({ PATH: process.env.PATH, PORT: String(port), DATA_DIR: dir });
});
const start = async (env: Record<string, string | undefined>) => {
  child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server/index.ts'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  code = await new Promise<string>((ok, no) => {
    let out = '';
    child.stdout!.on('data', (d) => {
      out += d;
      const m = out.match(/setup=(\w+)/);
      if (m) ok(m[1]);
    });
    child.once('exit', () => no(new Error(`server stopped: ${out}`)));
  });
};
after(() => {
  child.kill();
  ai.close();
  rmSync(dir, { recursive: true, force: true });
});

const send = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(at + path, { method, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), cookie, ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) });
  return { status: res.status, headers: res.headers, body: (await res.json().catch(() => ({}))) as any };
};

const rupa = { name: 'Rupa', email: 'rupa@nouka.example' };

test('only the person with the setup code can sign up, once', async () => {
  assert.equal((await send('GET', '/api/owner/state')).status, 401);
  assert.equal((await send('POST', '/api/auth/setup', { ...rupa, code: 'guess', password: 'long enough 1' })).status, 403);
  assert.equal((await send('POST', '/api/auth/setup', { ...rupa, code, password: 'short' })).status, 400);
  assert.equal((await send('POST', '/api/auth/setup', { name: 'Rupa', code, password: 'long enough 1' })).status, 400);
  const ok = await send('POST', '/api/auth/setup', { ...rupa, code, password: 'long enough 1', example: true });
  assert.equal(ok.status, 200);
  cookie = ok.headers.get('set-cookie')!.split(';')[0];
  assert.match(ok.headers.get('set-cookie')!, /HttpOnly; SameSite=Lax/);
  assert.equal((await send('POST', '/api/auth/setup', { ...rupa, code, password: 'long enough 2' })).status, 409);
  assert.equal((await send('GET', '/api/owner/state')).body.bots.length, 3);
});

test('login needs the right email and the right password, and says nothing about which was wrong', async () => {
  const log = (body: unknown) => send('POST', '/api/auth/login', body, { cookie: '' });
  const wrong = [await log({ email: rupa.email, password: 'not this one' }), await log({ email: 'else@nouka.example', password: 'long enough 1' }), await log({ password: 'long enough 1' })];
  for (const r of wrong) assert.deepEqual([r.status, r.body.error], [401, 'That email and password do not match.']);
  assert.equal((await log({ email: ' Rupa@Nouka.example ', password: 'long enough 1' })).status, 200);
  // A stranger learns that an email is needed, and not which one.
  assert.deepEqual((await send('GET', '/api/auth/me', undefined, { cookie: '' })).body, { ready: true, signedIn: false, kept: false, byEmail: true, forgot: false });
  assert.equal((await send('GET', '/api/auth/me')).body.email, rupa.email);
});

test('a teammate opens their link once, picks a password, and logs in with their own email', async () => {
  const mate = { name: 'Tanim', email: 'Tanim@nouka.example' };
  assert.equal((await send('POST', '/api/owner/team', { ...mate, email: rupa.email })).status, 409);
  const { person, code } = (await send('POST', '/api/owner/team', mate)).body;
  assert.equal(person.invited, true);
  const out = { cookie: '' };
  const auth = (what: string, body: unknown, as: Record<string, string> = out) => send('POST', `/api/auth/${what}`, body, as);
  assert.equal((await auth('invite', { code: `${code}x` })).status, 404);
  assert.deepEqual((await auth('invite', { code })).body, { name: 'Tanim', email: mate.email, company: 'Nouka Prints', again: false });
  assert.equal((await auth('join', { code, name: 'Tanim Das', password: 'short' })).status, 400);
  const joined = await auth('join', { code, name: 'Tanim Das', password: 'tanims password' });
  const tanim = { cookie: joined.headers.get('set-cookie')!.split(';')[0] };
  assert.equal((await auth('join', { code, name: 'x', password: 'another password' })).status, 404, 'the link is used up');
  assert.equal((await send('GET', '/api/owner/state', undefined, tanim)).body.me.name, 'Tanim Das');
  assert.equal((await send('PUT', '/api/owner/settings', {}, tanim)).status, 403);
  assert.equal((await send('GET', '/api/auth/me', undefined, tanim)).body.email, mate.email);
  assert.equal((await auth('login', { email: 'tanim@nouka.example', password: 'long enough 1' })).status, 401);
  assert.equal((await auth('login', { email: 'tanim@nouka.example', password: 'tanims password' })).status, 200);
  // Their account is theirs, and the owner's stays out of reach.
  assert.equal((await auth('account', { ...mate, email: rupa.email, now: 'tanims password' }, tanim)).status, 409);
  assert.equal((await auth('account', { ...mate, now: 'tanims password', password: 'a newer password' }, tanim)).status, 200);
  assert.equal((await send('GET', '/api/owner/state', undefined, tanim)).status, 401, 'a new password logs out every other device');
  assert.equal((await send('GET', '/api/owner/state')).status, 200, 'and not the owner');
  const again = await auth('login', { email: mate.email, password: 'a newer password' });
  const now = { cookie: again.headers.get('set-cookie')!.split(';')[0] };
  assert.equal((await send('DELETE', `/api/owner/team/${person.id}`, {})).status, 200);
  assert.equal((await send('GET', '/api/owner/state', undefined, now)).status, 401);
  assert.equal((await auth('login', { email: mate.email, password: 'a newer password' })).status, 401);
});

test('Slack reaches its own address without a login, and only with a signature', async () => {
  const post = async (body: unknown) => (await fetch(`${at}/api/slack/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).status;
  assert.equal(await post({ type: 'url_verification', challenge: 'abc' }), 200);
  assert.equal(await post({ type: 'event_callback', event: { type: 'message' } }), 401);
});

test('other websites are turned away until the owner allows them, and never reach the owner side', async () => {
  const origin = 'https://nouka.example';
  assert.equal((await send('GET', '/api/door/main', undefined, { origin })).status, 403);
  const { settings } = (await send('GET', '/api/owner/state')).body;
  assert.equal((await send('PUT', '/api/owner/settings', { ...settings, origins: ['nouka.example/shop'] })).status, 200);
  const ok = await send('GET', '/api/door/main', undefined, { origin });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), origin);
  assert.equal((await send('GET', '/api/owner/state')).body.settings.seen.origin, origin, 'the owner sees where the chat was opened');
  assert.equal((await send('GET', '/api/owner/state', undefined, { origin })).status, 403);
  const form = await fetch(`${at}/api/owner/bots`, { method: 'POST', headers: { cookie, 'content-type': 'text/plain' }, body: '{}' });
  assert.equal(form.status, 415);
});

test('a file goes over the wire as plain bytes, and comes back as something a browser never runs', async () => {
  const origin = 'https://nouka.example';
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const chat = (await send('POST', '/api/chat', { door: 'main' }, { cookie: '' })).body;
  const to = `${at}/api/chat/${chat.conversation.id}/file`;
  const put = async (body: Uint8Array, headers: Record<string, string> = {}, where = to) => { const r = await fetch(where, { method: 'POST', body: body as BodyInit, headers: { 'content-type': 'application/octet-stream', 'x-supportium-chat': chat.token, 'x-supportium-name': encodeURIComponent('ছবি "1".png'), ...headers } }); return { status: r.status, body: (await r.json()) as any }; };
  const ahead = await fetch(to, { method: 'OPTIONS', headers: { origin } });
  assert.match(ahead.headers.get('access-control-allow-headers')!, /x-supportium-name/);
  assert.equal((await put(PNG, { 'content-type': 'multipart/form-data' })).status, 415);
  assert.equal((await put(PNG, { 'x-supportium-chat': 'guess' })).status, 404);
  assert.equal((await put(new Uint8Array(10 * 1024 * 1024 + 1))).status, 413);
  assert.equal((await put(Buffer.from('<script>alert(1)</script>'))).status, 422);
  const up = await put(PNG, { origin });
  assert.equal(up.status, 200);
  assert.ok(!readFileSync(join(dir, 'files', up.body.id)).includes('PNG'), 'encrypted on the disk');
  const down = await fetch(`${to}/${up.body.id}`, { headers: { 'x-supportium-chat': chat.token } });
  assert.deepEqual([down.status, down.headers.get('content-type'), down.headers.get('x-content-type-options')], [200, 'image/png', 'nosniff']);
  assert.match(down.headers.get('content-security-policy')!, /sandbox/);
  assert.match(down.headers.get('content-disposition')!, /^inline; filename="[^"]+"; filename\*=UTF-8''%E0/);
  assert.equal((await fetch(`${to}/${up.body.id}`)).status, 404);
  const mine = `${at}/api/owner/conversations/${chat.conversation.id}/file`;
  assert.equal((await fetch(`${mine}/${up.body.id}`)).status, 401);
  assert.equal((await fetch(`${mine}/${up.body.id}`, { headers: { cookie } })).status, 200);
  const log = await put(Buffer.from('12:01 it broke'), { cookie, 'x-supportium-name': 'log.txt' }, mine);
  const text = await fetch(`${mine}/${log.body.id}`, { headers: { cookie } });
  assert.deepEqual([text.headers.get('content-type'), text.headers.get('content-disposition')!.split(';')[0]], ['application/octet-stream', 'attachment']);
  assert.equal((await send('GET', '/api/owner/safety')).body.stopped.length, 1);
});

for (const kind of ['openai', 'anthropic'] as const)
  test(`a ${kind} model runs the tool loop, and its key is stored encrypted`, async () => {
    heard.length = 0;
    const saved = await send('POST', '/api/owner/connections', { kind, baseUrl: aiAt, key: `secret-${kind}` });
    assert.equal(saved.body.hasKey, true);
    assert.equal((await send('PUT', '/api/owner/models', { main: { on: saved.body.id, model: 'any' } })).status, 200);
    assert.ok(!JSON.stringify(saved.body).includes('secret-'));
    assert.ok(!readFileSync(join(dir, 'supportium.sqlite')).includes(`secret-${kind}`));
    const chat = (await send('POST', '/api/chat', { door: 'bot_main' })).body;
    const r = await send('POST', `/api/chat/${chat.conversation.id}/message`, { text: 'Which paper for a frame?' }, { 'x-supportium-chat': chat.token });
    assert.equal(r.body.messages.at(-1).text, 'Matte hides fingerprints.');
    assert.equal(r.body.messages.at(-1).sources[0].id, 'art_paper');
    assert.equal(heard.length, 2);
    assert.match(heard[0].auth, new RegExp(`secret-${kind}`));
  });

test('private addresses cannot be imported', async () => {
  for (const u of ['http://127.0.0.1/', 'http://169.254.169.254/latest', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://[64:ff9b::7f00:1]/', 'http://[fe80::1]/', 'http://10.1.2.3', 'file:///etc/passwd', 'http://localhost:1/']) await assert.rejects(assertPublic(u));
  for (const ip of ['8.8.8.8', '2606:4700::1111', '::ffff:8.8.8.8']) assert.equal(privateIp(ip), false);
  const r = await send('POST', '/api/owner/articles/import', { url: `http://localhost:${port}/` });
  assert.equal(r.status, 400);
});

test('the pages of a website are found, and the ones it keeps to itself are left out', async () => {
  const pages: Record<string, [string, string]> = {
    'https://www.rupa.example/': ['text/html', '<a href="/about">About</a> <a class="x" href="/cart">Cart</a> <a href="https://elsewhere.example/help">Away</a> <a href="/logo.png">Logo</a> <a href="mailto:a@rupa.example">Mail</a>'],
    'https://www.rupa.example/robots.txt': ['text/plain', 'User-agent: Other\nDisallow: /\n\nUser-agent: *\nDisallow: /staff\nDisallow: /*/draft\nSitemap: https://www.rupa.example/maps.xml'],
    'https://www.rupa.example/maps.xml': ['application/xml', '<sitemapindex><sitemap><loc>https://www.rupa.example/one.xml</loc></sitemap></sitemapindex>'],
    'https://www.rupa.example/one.xml': ['application/xml', ['', 'books/tagore', 'help/returns', 'help/returns/', 'staff/rota', 'books/draft', 'delivery?from=map'].map((p) => `<url><loc>https://rupa.example/${p}</loc></url>`).join('')],
    'https://www.rupa.example/about': ['text/html', '<a href="contact#map">Contact</a>'],
  };
  const get = async (url: string) => {
    if (!pages[url]) throw new Error('404');
    return { url, type: pages[url][0], raw: pages[url][1] };
  };
  const found = await findPages('https://www.rupa.example/', get);
  const path = found.map((u) => u.replace('https://www.rupa.example', ''));
  assert.deepEqual([...path].sort(), ['/', '/about', '/books/tagore', '/contact', '/delivery', '/help/returns']);
  assert.ok(path.indexOf('/help/returns') < path.indexOf('/books/tagore'), 'help comes before the rest');
  // No list of its own: the links are enough.
  const plain = await findPages('https://small.example/', async (url) => {
    if (url !== 'https://small.example/') throw new Error('404');
    return { url, type: 'text/html', raw: '<html lang="en-GB"><a href="/fr/faq">Questions</a><a href="/howler">Howler</a><a href="/faq">Questions</a>' };
  });
  assert.deepEqual(plain, ['https://small.example/', 'https://small.example/faq', 'https://small.example/howler', 'https://small.example/fr/faq']);
  await assert.rejects(findPages('http://127.0.0.1/'));
  assert.equal((await send('POST', '/api/owner/articles/pages', { url: `http://localhost:${port}/` })).status, 400);
});

test('web pages become readable text', () => {
  const { title, body } = htmlToText('<html><title>Help &amp; more</title><body><nav>Menu</nav><main><h1>Returns</h1><p>Send it <b>back</b> in 30 days.</p><ul><li>Box</li><li>Label</li></ul><script>x()</script></main></body></html>');
  assert.equal(title, 'Help & more');
  assert.equal(body, '## Returns\n\nSend it back in 30 days.\n\n- Box\n- Label');
});

test('the reader for PDF files comes from this server, as a script', async (t) => {
  if (!existsSync('dist/pdf')) return t.skip('not built');
  const worker = readdirSync('dist/assets').find((f) => /^pdf\.worker.*\.mjs$/.test(f));
  const res = await fetch(`${at}/assets/${worker}`);
  assert.match(res.headers.get('content-type')!, /^text\/javascript/);
  await res.body?.cancel();
  assert.equal((await fetch(`${at}/pdf/standard_fonts/FoxitFixed.pfb`, { method: 'HEAD' })).headers.get('content-type'), 'application/octet-stream');
});

test('files outside the build folder are never served', async () => {
  const res = await fetch(`${at}/..%2f..%2fdata%2fsecret.key`);
  assert.ok(!(await res.text()).match(/^[0-9a-f]{64}$/));
});

test('a notice goes out when a visitor waits, and its address is stored encrypted', async () => {
  heard.length = 0;
  const { settings } = (await send('GET', '/api/owner/state')).body;
  const saved = await send('PUT', '/api/owner/settings', { ...settings, notifyAddress: `${aiAt}/hook-secret`, notify: { on: true, link: `${at}/` } });
  assert.equal(saved.body.notify.on, true);
  assert.ok(!JSON.stringify(saved.body).includes('hook-secret'));
  assert.ok(!readFileSync(join(dir, 'supportium.sqlite')).includes('hook-secret'));
  assert.equal((await send('POST', '/api/owner/settings/notice', {})).status, 200);
  const chat = (await send('POST', '/api/chat', { door: 'bot_main' })).body;
  await send('POST', `/api/chat/${chat.conversation.id}/ticket`, { name: 'Mitu', email: 'mitu@example.com', about: 'My order' }, { 'x-supportium-chat': chat.token });
  for (let i = 0; i < 40 && heard.length < 2; i++) await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(heard.map((x) => [x.path, x.body.event]), [['/hook-secret', 'test'], ['/hook-secret', 'waiting']]);
  assert.match(heard[1].body.link, /#inbox\/con_/);
  // Switching it off throws the address away.
  await send('PUT', '/api/owner/settings', { ...saved.body, notify: { on: false } });
  assert.equal((await send('POST', '/api/owner/settings/notice', {})).status, 400);
  assert.deepEqual(noticeBody('https://discord.com/api/webhooks/1/x', { event: 'test', text: '@everyone' }), { content: '@everyone', allowed_mentions: { parse: [] } });
  assert.deepEqual(noticeBody('https://hooks.slack.com/services/x', { event: 'test', text: '<!channel>' }), { text: '&lt;!channel&gt;' });
});

test('changing the account needs the password, and a new password signs every other device out', async () => {
  const here = cookie;
  const next = { name: 'Rupa A', email: 'new@nouka.example' };
  const other = (await send('POST', '/api/auth/login', { ...rupa, password: 'long enough 1' }, { cookie: '' })).headers.get('set-cookie')!.split(';')[0];
  assert.equal((await send('POST', '/api/auth/account', { ...next, now: 'long enough 1' }, { cookie: '' })).status, 401);
  assert.equal((await send('POST', '/api/auth/account', { ...next, now: 'wrong' })).status, 403);
  assert.equal((await send('POST', '/api/auth/account', { ...next, now: 'long enough 1', password: 'short' })).status, 400);
  assert.equal((await send('POST', '/api/auth/account', { ...next, now: 'long enough 1' })).status, 200);
  assert.equal((await send('GET', '/api/owner/state', undefined, { cookie: other })).status, 200, 'a new name or email signs nobody out');
  const ok = await send('POST', '/api/auth/account', { ...next, now: 'long enough 1', password: 'another long one' });
  assert.equal(ok.status, 200);
  cookie = ok.headers.get('set-cookie')!.split(';')[0];
  for (const old of [here, other]) assert.equal((await send('GET', '/api/owner/state', undefined, { cookie: old })).status, 401);
  assert.equal((await send('GET', '/api/owner/state')).status, 200);
  assert.equal((await send('POST', '/api/auth/login', { ...next, password: 'another long one' }, { cookie: '' })).status, 200);
});

test('the help center is a public page of its own, and only once the owner switches it on', async () => {
  const get = async (path: string) => { const r = await fetch(at + path); return { status: r.status, type: r.headers.get('content-type') ?? '', csp: r.headers.get('content-security-policy') ?? '', text: await r.text() }; };
  assert.equal((await get('/help')).status, 404);
  assert.equal((await send('PUT', '/api/owner/help', { on: true, title: 'Nouka help', door: 'main', base: 'https://help.example' })).status, 200);
  const first = await get('/help');
  assert.equal(first.status, 200);
  assert.match(first.text, /Nouka help[\s\S]*Matte or glossy paper/);
  assert.match(first.text, /<link rel="canonical" href="https:\/\/help\.example\/help">/);
  assert.match((await get('/help/a/paper/anything')).text, /<h1>Matte or glossy paper<\/h1>/);
  assert.equal((await get('/help/a/nothing')).status, 404);
  assert.match((await get('/help?q=<script>x')).text, /&lt;script&gt;x/);
  assert.equal(JSON.parse((await get('/help/find?q=glossy')).text).hits[0].href, '/help/a/paper/matte-or-glossy-paper');
  assert.match((await get('/help/help.js')).type, /javascript/);
  new Function((await get('/help/help.js')).text);
  assert.match((await get('/help/sitemap.xml')).text, /help\.example\/help\/a\/paper/);
  assert.equal((await send('POST', '/help/vote', { id: 'art_paper', yes: true }, { cookie: '' })).status, 200);
  assert.deepEqual((await send('GET', '/api/owner/state')).body.articles.find((a: any) => a.id === 'art_paper').votes, { yes: 1, no: 0 });
  // The brand gives these pages their logo, their colour and an icon of their own.
  assert.match((await get('/help/icon')).text, /<svg[\s\S]*>N<\/text>/, 'a letter until there is a logo');
  const icon = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal((await send('PUT', '/api/owner/brand', { company: 'Nouka Prints', about: 'Prints.', line: 'A small <lab> in Dhaka.', logo: icon, icon, color: '#1f3fd1', nameless: true })).status, 200);
  assert.equal((await send('PUT', '/api/owner/brand', { company: 'x', logo: 'data:image/svg+xml;base64,PHN2Zz4=' })).status, 400);
  const looks = (await get('/help')).text;
  assert.match(looks, /<link rel="icon" type="image\/png" href="\/help\/icon\?[\w:]+">/);
  assert.match(looks, /--brand:#1f3fd1;--on:#/);
  assert.match(looks, /A small &lt;lab&gt; in Dhaka\./);
  assert.match(looks, /class="home" href="\/help" aria-label="Nouka help"><img/);
  assert.equal((await get('/help/icon')).type, 'image/png');
  // A picture that the owner put into an article is public too.
  const { url } = (await send('POST', '/api/owner/media', { data: 'data:image/png;base64,iVBORw0KGgo=' })).body;
  const pic = await get(url);
  assert.deepEqual([pic.status, pic.type], [200, 'image/png']);
  // Asking for a new password says the same to everyone.
  for (const email of [rupa.email, 'nobody@nouka.example']) assert.deepEqual((await send('POST', '/api/auth/forgot', { email }, { cookie: '' })).body, {});
});

test('the chat has a page of its own, for a mobile app', async () => {
  const get = async (path: string, headers: Record<string, string> = {}) => { const r = await fetch(at + path, { headers }); return { status: r.status, csp: r.headers.get('content-security-policy') ?? '', text: await r.text() }; };
  const page = await get('/chat');
  assert.equal(page.status, 200);
  assert.match(page.text, /<html lang="en">[\s\S]*viewport-fit=cover[\s\S]*<title>Nouka Prints<\/title>[\s\S]*theme-color" content="#1f3fd1"[\s\S]*<script src="\/widget\.js" data-page defer>/);
  assert.match(page.csp, /default-src 'self'/);
  assert.match((await get('/chat?back')).text, /data-page data-back defer/);
  assert.match((await get('/chat', { 'accept-language': 'bn-BD,bn;q=0.9' })).text, /<html lang="bn">/);
  assert.match((await get('/chat?lang=en', { 'accept-language': 'bn-BD' })).text, /<html lang="en">/);
  assert.equal((await send('POST', '/chat', {})).status, 405);
});

test('an owner from before 1.2 logs in with the password alone, until they add an email', async () => {
  const db = new DatabaseSync(join(dir, 'supportium.sqlite'));
  const was = db.prepare("SELECT value FROM vault WHERE name = 'account'").get()!.value;
  db.prepare("UPDATE vault SET value = '' WHERE name = 'account'").run();
  assert.equal((await send('GET', '/api/auth/me', undefined, { cookie: '' })).body.byEmail, false);
  assert.equal((await send('POST', '/api/auth/login', { password: 'another long one' }, { cookie: '' })).status, 200);
  assert.equal((await send('POST', '/api/auth/login', { password: 'wrong' }, { cookie: '' })).body.error, 'That password is not right.');
  db.prepare("UPDATE vault SET value = ? WHERE name = 'account'").run(was);
  db.close();
});

test('an owner who is locked out can reset the password on the server, and keeps everything', async () => {
  const env = { PATH: process.env.PATH, PORT: String(port), DATA_DIR: dir };
  child.kill();
  await new Promise((ok) => child.once('exit', ok));
  const done = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server/reset.ts'], { env, encoding: 'utf8' });
  assert.equal(done.status, 0, done.stderr);
  await start(env);
  const me = (await send('GET', '/api/auth/me')).body;
  assert.deepEqual([me.ready, me.signedIn, me.kept], [false, false, true]);
  const ok = await send('POST', '/api/auth/setup', { code, email: 'again@nouka.example', password: 'a third password', example: true });
  assert.equal(ok.status, 200);
  cookie = ok.headers.get('set-cookie')!.split(';')[0];
  assert.equal((await send('GET', '/api/auth/me')).body.name, 'Rupa A', 'the name stays');
  const { bots, settings } = (await send('GET', '/api/owner/state')).body;
  assert.equal(bots.length, 3);
  assert.deepEqual(settings.models.connections.map((c: any) => c.kind), ['openai', 'anthropic'], 'the settings are the same as before');
});

test('a backup holds everything, opens only with its password, and brings it all back', async () => {
  const other = mkdtempSync(join(tmpdir(), 'supportium-'));
  const run = async (folder: string, n: number, env: Record<string, string> = {}) => {
    const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server/index.ts'], { env: { PATH: process.env.PATH, PORT: String(port + n), DATA_DIR: folder, UPDATE_CHECK: 'off', ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
    const setup = await new Promise<string>((ok) => { let out = ''; p.stdout!.on('data', (d) => { out += d; const m = out.match(/setup=(\w+)/); if (m) ok(m[1]); }); });
    const root = `http://localhost:${port + n}`;
    let jar = '';
    const post = async (path: string, body: unknown, more: Record<string, string> = {}) => { const r = await fetch(root + path, { method: 'POST', headers: { 'content-type': 'application/json', cookie: jar, ...more }, body: JSON.stringify(body) }); if (r.headers.get('set-cookie')) jar = r.headers.get('set-cookie')!.split(';')[0]; return r; };
    return { p, root, post, get: (path: string, more = {}) => fetch(root + path, { headers: { cookie: jar, ...more } }), send: (data: BodyInit, password: string) => fetch(`${root}/api/owner/restore`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: jar, 'x-supportium-password': encodeURIComponent(password) }, body: data }), setup };
  };
  const from = await run(join(other, 'a'), 1);
  const to = await run(join(other, 'b'), 2, { SUPPORTIUM_SECRET: 'another secret altogether' });
  try {
    await from.post('/api/auth/setup', { code: from.setup, name: 'Rupa', email: 'rupa@nouka.example', password: 'the first pass', company: 'Nouka' });
    const article = await (await from.post('/api/owner/articles', { title: 'Only in the backup', body: 'Yes.' })).json() as any;
    const { token, conversation } = await (await from.post('/api/chat', { door: 'main' })).json() as any;
    const words = 'what broke, '.repeat(60_000);
    const file = await (await fetch(`${from.root}/api/chat/${conversation.id}/file`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-supportium-chat': token, 'x-supportium-name': 'log.txt' }, body: words })).json() as any;
    assert.equal((await from.post(`/api/chat/${conversation.id}/message`, { text: 'See this', files: [file.id] }, { 'x-supportium-chat': token })).status, 200);

    assert.equal((await fetch(`${from.root}/api/owner/backup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"the first pass"}' })).status, 401);
    assert.equal((await from.post('/api/owner/backup', { password: 'not this one' })).status, 403);
    const { at: link } = await (await from.post('/api/owner/backup', { password: 'the first pass' })).json() as any;
    const res = await from.get(link);
    assert.match(res.headers.get('content-disposition')!, /attachment; filename="supportium-[\d-]+\.backup"/);
    const whole = Buffer.from(await res.arrayBuffer());
    assert.equal((await from.get(link)).status, 410, 'the address works once');
    assert.ok(!whole.includes('Only in the backup') && !whole.includes('rupa@nouka'), 'nothing can be read in it');

    await to.post('/api/auth/setup', { code: to.setup, name: 'New', email: 'new@nouka.example', password: 'the other pass', company: 'New place' });
    const mine = await (await to.post('/api/owner/articles', { title: 'Here before', body: 'Yes.' })).json() as any;
    const why = async (data: Buffer, password = 'the first pass') => { const r = await to.send(new Uint8Array(data), password); return [r.status, (await r.json() as any).error]; };
    assert.deepEqual(await why(whole, 'the other pass'), [400, 'This is not the password that the backup was made with.']);
    assert.deepEqual(await why(whole.subarray(0, whole.length - 40)), [400, 'This backup is damaged or not complete. Nothing was changed.']);
    const bent = Buffer.from(whole); bent[bent.length - 30] ^= 1;
    assert.match((await why(bent))[1], /damaged|password/);
    assert.deepEqual(await why(Buffer.from('hello')), [400, 'This is not a backup of Supportium.']);
    const later = Buffer.from(whole.toString('latin1').replace(/"version":"[\d.]+"/, '"version":"99.0.0"'), 'latin1');
    assert.match((await why(later))[1], /made with Supportium 99\.0\.0/);
    assert.equal((await to.get(`/api/owner/state`)).status, 200, 'still the one it was');

    const done = await to.send(new Uint8Array(whole), 'the first pass');
    assert.equal(done.status, 200);
    const { kept } = await done.json() as any;
    assert.equal((await to.get('/api/owner/state')).status, 401, 'everyone logs in again');
    assert.equal((await to.post('/api/auth/login', { email: 'new@nouka.example', password: 'the other pass' })).status, 401);
    assert.equal((await to.post('/api/auth/login', { email: 'rupa@nouka.example', password: 'the first pass' })).status, 200);
    const state = await (await to.get('/api/owner/state')).json() as any;
    assert.ok(state.articles.some((a: any) => a.id === article.id) && !state.articles.some((a: any) => a.id === mine.id));
    // The file of the chat opens too, though this server has another secret.
    assert.equal(await (await fetch(`${to.root}/api/chat/${conversation.id}/file/${file.id}`, { headers: { 'x-supportium-chat': token } })).text(), words);
    assert.deepEqual(readdirSync(join(other, 'b')).filter((f) => f.startsWith('.')), [], 'nothing is left behind');
    // And what was there before can come back as well.
    assert.equal((await to.send(new Uint8Array(readFileSync(join(other, 'b', kept))), 'the first pass')).status, 200);
    assert.equal((await to.post('/api/auth/login', { email: 'new@nouka.example', password: 'the other pass' })).status, 200);
    assert.ok(((await (await to.get('/api/owner/state')).json()) as any).articles.some((a: any) => a.id === mine.id));
  } finally {
    from.p.kill();
    to.p.kill();
    rmSync(other, { recursive: true, force: true });
  }
});
