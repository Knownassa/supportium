// Teams, Slack people, email, the help center, and what the bot sees of a page.
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createApp, type Host, type VisitorConversation } from '../src/core/api.ts';
import { articleHtml, helpPage } from '../src/core/help.ts';
import { STOP, type Model } from '../src/core/model.ts';
import { rich } from '../src/core/rich.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';
import { plainMarkdown } from '../src/dashboard/markdown.ts';
import { openMail } from '../src/server/mail.ts';

const setup = (extra: Partial<Host> = {}, model: Model | null = null) => {
  const store = new MemoryStore();
  seed(store, new Date().toISOString());
  const app = createApp({ store, model: () => model, ...extra });
  const as = (who: true | string) => async (method: string, path: string, body?: unknown) => {
    const r = await app.handle({ method, path: `/api/owner/${path}`, body, owner: who === true, ...(typeof who === 'string' && { agent: who }) });
    return { status: r.status, body: r.body as any };
  };
  const visit = async (door = 'grp_front') => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { door }, owner: false })).body as any;
    const post = async (what: string, body: unknown = {}) => (await app.handle({ method: 'POST', path: `/api/chat/${r.conversation.id}/${what}`, body, owner: false, token: r.token })).body as VisitorConversation & { error?: string };
    const look = async () => (await app.handle({ method: 'GET', path: `/api/chat/${r.conversation.id}`, owner: false, token: r.token })).body as VisitorConversation;
    return { id: r.conversation.id as string, post, look };
  };
  return { store, app, owner: as(true), as, visit };
};
const MITU = { name: 'Mitu Rahman', email: 'mitu@example.com', about: 'Wrong paper' };
const quiet = (ms = 10) => new Promise((ok) => setTimeout(ok, ms));

/** Stands in for a mail service. It wants a password, and keeps what it was given. */
const letters: { to: string[]; raw: string; text: string }[] = [];
let smtp: Server;
let port = 0;
const words = (raw: string) => raw.replace(/=\r\n/g, '').replace(/(?:=[0-9A-F]{2})+/g, (m) => Buffer.from(m.replace(/=/g, ''), 'hex').toString());
before(async () => {
  smtp = createServer((s) => {
    let to: string[] = [];
    let data = false;
    let raw = '';
    let rest = '';
    const say = (l: string) => s.write(`${l}\r\n`);
    s.on('error', () => {});
    say('220 mail.example');
    s.on('data', (d) => {
      rest += d;
      for (let i = rest.indexOf('\r\n'); i >= 0; i = rest.indexOf('\r\n')) {
        const l = rest.slice(0, i);
        rest = rest.slice(i + 2);
        if (data) {
          if (l === '.') { data = false; letters.push({ to, raw, text: words(raw) }); to = []; raw = ''; say('250 kept'); } else raw += `${l}\r\n`;
        } else if (/^EHLO/i.test(l)) { say('250-mail.example'); say('250 AUTH PLAIN'); }
        else if (/^AUTH PLAIN/i.test(l)) say(Buffer.from(l.slice(11), 'base64').toString() === '\0rupa\0right' ? '235 welcome' : '535 no');
        else if (/^RCPT TO:<(.+)>/i.test(l)) { to.push(l.match(/<(.+)>/)![1]); say('250 ok'); }
        else if (/^DATA/i.test(l)) { data = true; say('354 go on'); }
        else if (/^QUIT/i.test(l)) { say('221 bye'); s.end(); }
        else say('250 ok');
      }
    });
  }).listen(0);
  await new Promise((ok) => smtp.once('listening', ok));
  port = (smtp.address() as AddressInfo).port;
});
after(() => smtp.close());
const post = () => {
  let kept = '';
  return { mail: openMail({ read: () => kept, write: (v) => (kept = v), anywhere: true }), kept: () => kept };
};
const service = () => ({ host: 'localhost', port, security: 'none', user: 'rupa', password: 'right', from: 'help@nouka.example', name: 'Nouka', link: 'https://help.example/' });
const last = (to: string) => letters.findLast((l) => l.to.includes(to));

test('a team gets the tickets of its bots, and only its people see them', async () => {
  const { owner, as, visit, store } = setup();
  const mate = async (name: string) => (await owner('POST', 'team', { name, email: `${name.toLowerCase()}@nouka.example` })).body.person.id as string;
  const [tanim, lamia, arif] = [await mate('Tanim'), await mate('Lamia'), await mate('Arif')];
  const orders = (await owner('POST', 'teams', { name: 'Orders', memberIds: [tanim, 'nobody'] })).body;
  assert.deepEqual(orders.memberIds, [tanim], 'only people who are here');
  const billing = (await owner('POST', 'teams', { name: 'Billing', memberIds: [lamia] })).body;
  assert.equal((await as(tanim)('POST', 'teams', { name: 'Mine' })).status, 403);
  await owner('PUT', 'bots/bot_dak', { teamId: orders.id });
  const v = await visit('bot_dak');
  await v.post('ticket', MITU);
  const sees = async (who: string) => (await as(who)('GET', 'state')).body.conversations.length;
  assert.deepEqual([await sees(tanim), await sees(lamia), await sees(arif)], [1, 0, 1], 'someone in no team helps everywhere');
  assert.equal((await as(lamia)('GET', `conversations/${v.id}`)).status, 404);
  await as(tanim)('POST', `conversations/${v.id}/join`);
  await as(tanim)('POST', `conversations/${v.id}/team`, { teamId: billing.id });
  const seen = await v.look();
  assert.equal(seen.status, 'waiting', 'whoever had it lets go');
  assert.match(seen.messages.at(-1)!.text, /Billing/);
  assert.equal(await sees(lamia), 1);
  // A team that goes takes nothing with it.
  await owner('DELETE', `teams/${orders.id}`, {});
  assert.equal(store.get('bots', 'bot_dak')!.teamId, '');
  await owner('DELETE', `team/${lamia}`, {});
  assert.deepEqual(store.get('teams', billing.id)!.memberIds, []);
});

test('each team can have its own Slack channel, and everyone in Slack is matched with who they are here', async () => {
  const posts: { channel: string; text: string; thread?: string }[] = [];
  const { owner, visit, app, store } = setup({
    slack: {
      connect: async (_k, name) => ({ channel: 'C1', name, team: 'Nouka' }), forget: () => {},
      join: async (name) => { if (name === 'secret') throw new Error('Invite the app first.'); return { channel: `C-${name}`, name }; },
      people: async () => [{ id: 'U7', name: 'tanim.d', email: 'Tanim@nouka.example', photo: '' }, { id: 'U8', name: 'Shila', email: '', photo: '' }],
      post: async (channel, text, thread) => (posts.push({ channel, text, thread }), `${posts.length}.0`),
      who: async () => ({ name: 'Shila', photo: '', email: '' }),
    } as Host['slack'],
  });
  const { person } = (await owner('POST', 'team', { name: 'Tanim Das', email: 'tanim@nouka.example' })).body;
  assert.equal((await owner('POST', 'teams', { name: 'Orders', channel: '#orders' })).status, 400, 'Slack comes first');
  await owner('PUT', 'slack', { token: 'xoxb-1', secret: 's', channel: '#help' });
  assert.equal(store.get('people', person.id)!.slack, 'U7', 'the same email is the same person');
  assert.equal((await owner('POST', 'teams', { name: 'Orders', channel: '#secret' })).body.error, 'Invite the app first.');
  const team = (await owner('POST', 'teams', { name: 'Orders', channel: '#orders', memberIds: [person.id] })).body;
  await owner('PUT', 'bots/bot_dak', { teamId: team.id });
  const v = await visit('bot_dak');
  await v.post('ticket', MITU);
  await quiet();
  const thread = posts.findIndex((p) => /Ticket #1/.test(p.text));
  assert.equal(posts[thread].channel, 'C-orders');
  app.hear({ channel: 'C-orders', thread: `${thread + 1}.0`, ts: '9.1', user: 'U7', text: 'On matte it is.' });
  await quiet();
  const seen = await v.look();
  assert.equal(seen.messages.at(-1)!.text, 'On matte it is.');
  assert.equal(seen.people!.find((p) => p.id === seen.person)!.name, 'Tanim Das');
  // Only people on the team, when the owner wants it that way.
  await owner('PUT', 'slack/only', { only: true });
  app.hear({ channel: 'C-orders', thread: `${thread + 1}.0`, ts: '9.2', user: 'U8', text: 'Me too' });
  await quiet();
  assert.equal((await v.look()).messages.at(-1)!.text, 'On matte it is.');
  assert.match(posts.at(-1)!.text, /<@U8>, the visitor did not get this/);
  // Linked by hand, they can.
  await owner('PUT', 'team/per_owner', { slack: 'U8' });
  app.hear({ channel: 'C-orders', thread: `${thread + 1}.0`, ts: '9.3', user: 'U8', text: 'Now it works' });
  await quiet();
  assert.equal((await v.look()).messages.at(-1)!.text, 'Now it works');
});

test('mail goes out through the owner’s own service, and the password stays on the server', async () => {
  const box = post();
  const { owner, visit } = setup({ mail: box.mail, mailWait: 30, team: { invite: () => 'code1', remove: () => {} } as Host['team'] });
  await owner('PUT', 'me', { name: 'Rupa' });
  assert.match((await owner('PUT', 'mail', { ...service(), password: 'wrong' })).body.error, /refused the user name or password/);
  assert.equal(box.kept(), '', 'a password that does not work is not kept');
  assert.equal((await owner('PUT', 'mail', service())).status, 200);
  assert.equal(box.kept(), 'right');
  assert.doesNotMatch(JSON.stringify((await owner('GET', 'state')).body), /"right"/);
  assert.match((await owner('PUT', 'mail', { ...service(), host: '127.0.0.1', password: '' })).body.error, /password for this server/, 'a saved password never follows to another server');
  await owner('POST', 'mail/test', { to: 'rupa@nouka.example' });
  assert.match(last('rupa@nouka.example')!.text, /It works/);

  const added = (await owner('POST', 'team', { name: 'Tanim Das', email: 'tanim@nouka.example', link: 'https://help.example/?join={code}' })).body;
  assert.equal(added.mailed, true);
  assert.match(last('tanim@nouka.example')!.text, /Rupa added you[\s\S]*https:\/\/help\.example\/\?join=code1/);

  const v = await visit();
  await v.post('ticket', { ...MITU, about: 'Wrong <b>paper</b>\r\nBcc: all@example.com' });
  await quiet();
  await owner('POST', `conversations/${v.id}/reply`, { text: 'We print it on matte.' });
  await quiet(250);
  const sent = last('mitu@example.com')!;
  assert.match(sent.raw, /^Subject: .*replied to your ticket #1/m);
  assert.match(sent.text, /We print it on matte/);
  assert.doesNotMatch(sent.text.slice(sent.text.indexOf('text/html')), /<b>paper/);
  assert.doesNotMatch(sent.raw.split('\r\n\r\n')[0], /^Bcc:/m);
  assert.equal((await owner('GET', `conversations/${v.id}`)).body.messages.at(-1).mailed, true);
  // Someone who is still there reads it in the chat.
  const n = letters.length;
  await owner('POST', `conversations/${v.id}/reply`, { text: 'It leaves today.' });
  await quiet(5);
  await v.look();
  await quiet(150);
  assert.equal(letters.length, n);
  await owner('DELETE', 'mail', {});
  assert.equal(box.kept(), '');
});

test('a hosted Supportium only talks to mail servers on the internet', async () => {
  const closed = openMail({ read: () => '', write: () => {}, anywhere: false });
  await assert.rejects(closed.connect({ ...service(), replyTo: '', tickets: true, visitors: true } as never, 'right'), /on the internet/);
});

test('the help center shows public articles alone, and nothing in them becomes markup', async () => {
  const { owner, store, app } = setup();
  const page = (path: string, q = '') => helpPage(store, app.settings(), path, q);
  assert.equal(page(''), null, 'off until the owner switches it on');
  await owner('PUT', 'help', { on: true, title: 'Nouka <help>', color: 'red', base: 'https://help.example' });
  const secret = (await owner('POST', 'articles', { title: 'Discounts for staff', body: 'Ask Rupa for the staff code.', live: true })).body;
  const draft = (await owner('POST', 'articles', { title: 'Next year', body: 'We will print on wood.', live: false, public: true })).body;
  const open = (await owner('POST', 'articles', { title: 'Paper & <ink>', body: '## One\n\n<script>alert(1)</script>\n\n![x](javascript:alert(1))\n\n[here](javascript:alert(1))\n\n> [!TIP]\n> **Good**\n\n## Two', public: true, live: true })).body;
  const first = page('')!.html;
  assert.match(first, /Nouka &lt;help&gt;/);
  assert.match(first, /Orders and delivery[\s\S]*Paper &amp; &lt;ink&gt;/);
  assert.doesNotMatch(first, /Discounts|Next year/);
  for (const a of [secret, draft]) assert.equal(page(`a/${a.id.slice(4)}`)!.status, 404);
  assert.match(page('', 'staff code')!.html, /Nothing matches/);
  assert.match(page('', 'matte frame')!.html, /Matte or glossy/);
  const { html } = page(`a/${open.id.slice(4)}`)!;
  assert.doesNotMatch(html, /<script|href="javascript|src="javascript/);
  assert.match(html, /<div class="call tip"><p><strong>Good<\/strong><\/p><\/div>/);
  assert.match(html, /On this page/);
  // The bot links to the page, and only to one that everyone can open.
  assert.equal((await owner('POST', 'articles/public')).body.count, 1);
  assert.equal(page(`a/${secret.id.slice(4)}`)!.status, 200);
  assert.equal(page(`a/${draft.id.slice(4)}`)!.status, 404);
});

test('an article comes back from the editor the way it went in', () => {
  assert.equal(plainMarkdown('a &lt;b&gt; &amp; c\n\n&nbsp;\n\nnext\\_word \\[draft\\] \\[a\\](https://x.example)'), 'a <b> & c\n\nnext_word [draft] \\[a\\](https://x.example)');
  assert.equal(plainMarkdown('```\n&lt;b&gt;\n```'), '```\n&lt;b&gt;\n```');
  assert.deepEqual(rich('1. one\n   - in\n2. two').map((b) => b.t), ['ol']);
  assert.match(articleHtml('3. a\n4. b').html, /<ol start="3">/);
  assert.deepEqual(rich('![A frame](/api/media/pic_1)'), [{ t: 'img', alt: 'A frame', src: '/api/media/pic_1' }]);
  assert.ok(!rich('![x](//evil.example/a.png)').some((b) => b.t === 'img'));
});

test('a picture in an article is kept small, and nothing but a picture is taken', async () => {
  const { owner, store } = setup();
  const { url } = (await owner('POST', 'media', { data: 'data:image/png;base64,iVBORw0KGgo=' })).body;
  assert.match(url, /^\/api\/media\/pic_/);
  assert.equal(store.list('media').length, 1);
  for (const data of ['data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,PGI+', `data:image/png;base64,${'A'.repeat(500_000)}`]) assert.equal((await owner('POST', 'media', { data })).status, 400);
});

test('with a picture of the page the bot can look at it, and without the owner’s yes it cannot', async () => {
  const tools: string[][] = [];
  const saw: unknown[] = [];
  const model: Model = {
    async run(r) {
      tools.push(r.tools.map((t) => t.name));
      const look = r.tools.find((t) => t.name === 'look_at_page');
      if (look) saw.push(await look.run({}));
      const x = await r.tools.find((t) => t.name === 'answer')!.run({ text: 'The blue button on the right.', based_on: 'page', article_ids: [] });
      assert.equal(x, STOP);
      return '';
    },
  };
  const { owner, visit } = setup({}, model);
  const page = { title: 'Orders', path: '/orders', headings: [], items: [{ ref: 'e1', role: 'button', label: 'Pay', at: 'top right' }], picture: `data:image/jpeg;base64,${'A'.repeat(400)}` };
  const v = await visit();
  await v.post('message', { text: 'Where do I pay?', page });
  assert.ok(tools.at(-1)!.includes('look_at_page'));
  assert.match(JSON.stringify(saw[0]), /AAAA/);
  const { settings } = (await owner('GET', 'state')).body;
  assert.equal((await owner('PUT', 'settings', { ...settings, eyes: false })).status, 200);
  await v.post('message', { text: 'And where do I cancel?', page });
  assert.ok(!tools.at(-1)!.includes('look_at_page'));
});
