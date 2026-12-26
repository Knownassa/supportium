// Tickets, teammates, who is in the chat, and answering from Slack.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApp, type Host, type Notice, type VisitorConversation } from '../src/core/api.ts';
import type { SlackWords } from '../src/core/live.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';
import { openSlack, plainWords } from '../src/server/slack.ts';
import { htmlToText, ownTitle } from '../src/server/web.ts';

const setup = (extra: Partial<Host> = {}) => {
  const store = new MemoryStore();
  seed(store, new Date().toISOString());
  const app = createApp({ store, model: () => null, ...extra });
  const as = (who: true | string) => async (method: string, path: string, body?: unknown) => {
    const r = await app.handle({ method, path: `/api/owner/${path}`, body, owner: who === true, ...(typeof who === 'string' && { agent: who }) });
    return { status: r.status, body: r.body as any };
  };
  const visit = async () => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'main' }, owner: false })).body as any;
    const post = async (what: string, body: unknown = {}) => (await app.handle({ method: 'POST', path: `/api/chat/${r.conversation.id}/${what}`, body, owner: false, token: r.token })).body as VisitorConversation & { error?: string };
    const look = async () => (await app.handle({ method: 'GET', path: `/api/chat/${r.conversation.id}`, owner: false, token: r.token })).body as VisitorConversation;
    return { id: r.conversation.id as string, post, look };
  };
  return { store, app, owner: as(true), as, visit };
};
const MITU = { name: 'Mitu Rahman', email: 'mitu@example.com', about: 'Wrong paper' };
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

test('a visitor makes a ticket, a person joins, and the chat shows who it is', async () => {
  const { visit, owner, store, app } = setup();
  await owner('PUT', 'me', { name: 'Rupa Akter', photo: PNG });
  const v = await visit();
  const asked = await v.post('message', { text: 'Can I talk to a person?' });
  assert.equal(asked.status, 'bot', 'nobody is called before the ticket is made');
  assert.equal(asked.messages.at(-1)!.ticket, 'asking');
  assert.equal((await v.post('ticket', { ...MITU, email: 'mitu' })).error, 'That email does not look right.');
  const made = await v.post('ticket', MITU);
  assert.equal(made.status, 'waiting');
  assert.deepEqual(made.ticket, { number: 1, about: 'Wrong paper', until: made.ticket!.until });
  assert.equal(made.person, null);
  assert.equal((await owner('GET', 'state')).body.conversations[0].visitor, 'Mitu Rahman');

  await owner('POST', `conversations/${v.id}/join`);
  const with_ = await v.look();
  assert.equal(with_.status, 'person');
  assert.equal(with_.messages.at(-1)!.text, 'Rupa Akter joined');
  const face = with_.people!.find((p) => p.id === with_.person)!;
  assert.equal(face.name, 'Rupa Akter');
  assert.ok(face.photo && !face.photo.startsWith('data:'), 'the picture is fetched once, not with every look');
  assert.equal(((await app.handle({ method: 'GET', path: `/api/face/${face.id}`, owner: false })).body as any).photo, PNG);

  await owner('POST', `conversations/${v.id}/writing`);
  assert.equal((await v.look()).writing, true);
  await owner('POST', `conversations/${v.id}/reply`, { text: 'We can print it on matte.' });
  const replied = await v.look();
  assert.equal(replied.writing, false);
  assert.equal(replied.messages.filter((m) => m.text.endsWith('joined')).length, 1, 'joining is said once');

  await owner('POST', `conversations/${v.id}/bot`);
  assert.equal((await v.look()).person, null, 'the bot has its own face back');
  // The same visitor asks again: the same ticket, and nothing to fill in.
  const again = await v.post('person');
  assert.equal(again.status, 'waiting');
  assert.equal(again.ticket!.number, 1);
  assert.equal(store.get('settings', 'settings')!.tickets, 1);
});

test('the owner can let visitors wait without a ticket to fill in, and every chat still gets a number', async () => {
  const { visit, owner } = setup();
  const { settings } = (await owner('GET', 'state')).body;
  await owner('PUT', 'settings', { ...settings, asks: false });
  const one = await visit();
  assert.equal((await one.post('message', { text: 'I want to talk to a person' })).status, 'waiting');
  const two = await visit();
  await two.post('message', { text: 'Do you print on wood?' });
  assert.equal((await two.post('person')).ticket!.number, 2);
  // Saving the settings keeps the count.
  await owner('PUT', 'settings', { ...settings, asks: true });
  const three = await visit();
  await three.post('message', { text: 'Hello' });
  assert.equal((await three.post('ticket', MITU)).ticket!.number, 3);
});

test('a teammate answers visitors, and everything else stays with the owner', async () => {
  const { visit, owner, as, store } = setup();
  const added = await owner('POST', 'team', { name: 'Tanim Das', email: 'tanim@nouka.example' });
  assert.equal((await owner('POST', 'team', { name: 'T', email: 'TANIM@nouka.example' })).status, 409);
  const tanim = as(added.body.person.id);
  const v = await visit();
  await v.post('message', { text: 'Do you print on wood?' });
  await v.post('ticket', MITU);

  const { status, body } = await tanim('GET', 'state');
  assert.equal(status, 200);
  assert.equal(body.me.name, 'Tanim Das');
  assert.equal(body.conversations.length, 1);
  assert.deepEqual([body.articles, body.skills, body.suggestions], [[], [], []]);
  assert.ok(body.bots.every((b: any) => b.instructions === ''));
  assert.doesNotMatch(JSON.stringify(body.people), /@nouka/);
  assert.equal((await tanim('GET', `conversations/${v.id}`)).body.ticket.email, 'mitu@example.com');
  for (const [m, p] of [['PUT', 'settings'], ['POST', 'articles'], ['DELETE', `conversations/${v.id}`], ['POST', 'team'], ['PUT', 'slack'], ['DELETE', 'team/per_owner'], ['POST', 'bots'], ['GET', 'plans'], ['POST', 'desk/bot_main/teach'], ['PUT', 'models']]) assert.equal((await tanim(m, p, {})).status, 403, `${m} ${p}`);

  await tanim('POST', `conversations/${v.id}/reply`, { text: 'Not yet.' });
  const seen = await v.look();
  assert.equal(seen.people!.find((p) => p.id === seen.person)!.name, 'Tanim Das');
  assert.doesNotMatch(JSON.stringify(seen), /tanim@/);
  // The owner takes over, and the visitor sees who is there now.
  await owner('POST', `conversations/${v.id}/reply`, { text: 'Rupa here.' });
  assert.equal((await v.look()).person, 'per_owner');

  assert.equal((await tanim('PUT', 'me', { photo: 'data:image/svg+xml;base64,PHN2Zz4=' })).status, 400);
  assert.equal((await tanim('PUT', 'me', { photo: PNG, role: 'owner' })).body.role, 'agent');
  await owner('DELETE', `team/${added.body.person.id}`);
  assert.equal((await tanim('GET', 'state')).status, 401);
  assert.equal((await owner('DELETE', 'team/per_owner')).status, 404);
  assert.equal(store.list('people').some((p) => p.role === 'agent'), false);
});

test('a ticket becomes a thread in Slack, and a reply there reaches the visitor', async () => {
  const posts: { channel: string; text: string; thread?: string }[] = [];
  const { visit, owner, app, store } = setup({
    slack: {
      connect: async (_k, name) => ({ channel: 'C1', name, team: 'Nouka' }),
      forget: () => {},
      post: async (channel, text, thread) => (posts.push({ channel, text, thread }), `${posts.length}.0`),
      who: async (user) => ({ name: user === 'U1' ? 'Tanim Das' : 'Someone', photo: PNG, email: '' }),
      join: async (name) => ({ channel: `C-${name}`, name }),
      people: async () => [],
    },
  });
  assert.equal((await owner('PUT', 'slack', { token: 'xoxp-1', secret: 's', channel: '#help' })).status, 400);
  assert.equal((await owner('PUT', 'slack', { token: 'xoxb-1', secret: 's', channel: '#help', link: 'https://help.example/' })).status, 200);
  assert.doesNotMatch(JSON.stringify((await owner('GET', 'state')).body), /xoxb/);
  const quiet = () => new Promise((ok) => setTimeout(ok, 5));

  const v = await visit();
  await v.post('message', { text: 'Do you print on wood?' });
  await v.post('ticket', { ...MITU, about: 'Wood <!channel>' });
  await v.post('message', { text: 'It is a gift.' });
  await quiet();
  assert.equal(posts.length, 2);
  assert.match(posts[0].text, /^\*Ticket #1\* from Mitu Rahman, mitu@example\.com\n>Wood &lt;!channel&gt;/);
  assert.match(posts[0].text, /<https:\/\/help\.example\/#inbox\/con_\w+\|Open the whole chat>/);
  assert.deepEqual([posts[1].thread, posts[1].text], ['1.0', '*Mitu Rahman:* It is a gift.']);

  const words = (text: string, ts: string, more: Partial<SlackWords> = {}) => app.hear({ channel: 'C1', thread: '1.0', user: 'U1', text, ts, ...more });
  await words('!ask Rupa first', '2.1');
  await words('In March.', '2.2', { channel: 'C2' });
  await words('In March.', '2.3', { thread: '9.9' });
  assert.equal((await v.look()).status, 'waiting', 'nothing that was meant for others gets out');
  await words('Wood prints start in March.', '2.4');
  await words('Wood prints start in March.', '2.4');
  const seen = await v.look();
  assert.equal(seen.messages.filter((m) => m.from === 'person').length, 1, 'Slack may send it twice');
  assert.equal(seen.people!.find((p) => p.id === seen.person)!.name, 'Tanim Das');
  await quiet();
  assert.equal(posts.length, 2, 'their own words are not sent back to them');
  await owner('POST', `conversations/${v.id}/reply`, { text: 'I can save you one.' });
  await words('!done', '2.5');
  await quiet();
  assert.equal((await v.look()).status, 'solved');
  assert.match(posts[2].text, /^\*Nouka Prints:\* I can save you one\.$/);
  assert.equal(store.list('people').filter((p) => p.slack === 'U1').length, 1);

  await owner('DELETE', 'slack');
  assert.equal((await owner('GET', 'state')).body.settings.slack, undefined);
});

test('Slack: only signed requests count, and its way of writing becomes plain text', async () => {
  const heard: { path: string; auth: string; body: URLSearchParams }[] = [];
  const slackSide = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const body = new URLSearchParams(raw);
    heard.push({ path: req.url!, auth: String(req.headers.authorization), body });
    res.setHeader('content-type', 'application/json');
    if (body.get('channel') === '#closed') return res.end('{"ok":false,"error":"not_in_channel"}');
    res.end(JSON.stringify(req.url === '/users.info' ? { ok: true, user: { profile: { display_name: 'Tanim', image_192: 'https://evil.example/x.png' } } } : { ok: true, ts: '5.5', channel: 'C9', team: 'Nouka' }));
  }).listen(0);
  await new Promise((ok) => slackSide.once('listening', ok));
  let kept = '';
  const { host, event } = openSlack({ read: () => kept, write: (v) => (kept = v), api: `http://localhost:${(slackSide.address() as AddressInfo).port}` });
  await assert.rejects(host.connect({ token: 'xoxb-1', secret: 'shh' }, '#closed'), /invite/);
  assert.equal(kept, '', 'keys that do not work are not kept');
  assert.deepEqual(await host.connect({ token: 'xoxb-1', secret: 'shh' }, '#help'), { channel: 'C9', name: 'help', team: 'Nouka' });
  assert.equal(await host.post('C9', 'Hello', '1.1'), '5.5');
  assert.deepEqual([heard.at(-1)!.auth, heard.at(-1)!.body.get('thread_ts')], ['Bearer xoxb-1', '1.1']);
  assert.deepEqual(await host.who('U1'), { name: 'Tanim', photo: '', email: '' }, 'pictures only come from Slack itself');
  slackSide.close();

  const got: SlackWords[] = [];
  const send = (body: unknown, { secret = 'shh', at = Date.now() } = {}) => {
    const raw = JSON.stringify(body);
    const t = String(Math.floor(at / 1000));
    return event(raw, { 'x-slack-request-timestamp': t, 'x-slack-signature': `v0=${createHmac('sha256', secret).update(`v0:${t}:${raw}`).digest('hex')}` }, (m) => got.push(m)).status;
  };
  const message = (more = {}) => ({ type: 'event_callback', event: { type: 'message', channel: 'C9', user: 'U1', text: 'Hi', ts: '2.2', thread_ts: '1.1', ...more } });
  assert.equal(send(message(), { secret: 'guess' }), 401);
  assert.equal(send(message(), { at: Date.now() - 6 * 60_000 }), 401);
  assert.deepEqual(event('{"type":"url_verification","challenge":"abc"}', {}, () => {}), { status: 200, body: { challenge: 'abc' } });
  for (const more of [{ bot_id: 'B1' }, { subtype: 'message_changed' }, { thread_ts: undefined }, { thread_ts: '2.2' }]) assert.equal(send(message(more)), 200);
  assert.equal(got.length, 0);
  assert.equal(send(message()), 200);
  assert.deepEqual(got, [{ channel: 'C9', thread: '1.1', user: 'U1', text: 'Hi', ts: '2.2' }]);
  assert.equal(plainWords('See <https://a.co/x|the page> or <https://a.co>, *now*, <@U1> &amp; <mailto:a@b.co|a@b.co>'), 'See [the page](https://a.co/x) or https://a.co, **now**,  & a@b.co');
});

test('words that stand side by side on a page stay apart, and its menu is left out', () => {
  const menu = '<div><a href="/a">All articles</a><a href="/b">Getting started</a><a href="/c">Accounts</a><a href="/d">Get paid</a><a href="/e">Cards</a></div>';
  const long = '<p>It takes <span>two</span><span>days</span> to arrive, and longer on public holidays in the country that you send to. Open the <a href="/app">app</a>, then press <button>Send</button><button>Convert</button>. Money that has not arrived after five days can be traced: write to us.</p>';
  const { body } = htmlToText(`<body>${menu}<h1>Send money</h1>${long}</body>`);
  assert.doesNotMatch(body, /Getting started/);
  assert.match(body, /two days to arrive/);
  assert.match(body, /Open the app, then press Send Convert\. Money/);
  // A page that is only a list of links keeps it, with its words apart.
  assert.match(htmlToText(`<body>${menu}</body>`).body, /All articles Getting started Accounts/);
  assert.equal(ownTitle('Send money | nsave Help', 'https://www.nsave.com/help'), 'Send money');
  assert.equal(ownTitle('Returns - 30 days', 'https://www.nsave.com/help'), 'Returns - 30 days');
});

test('a snoozed ticket is out of the way, and comes back for the whole team when the visitor writes', async () => {
  let now = '2027-01-05T09:00:00.000Z';
  const posts: string[] = [];
  const notices: Notice[] = [];
  const { visit, owner, as, store } = setup({
    now: () => now,
    notify: async (n) => void notices.push(n),
    slack: { connect: async (_k, name) => ({ channel: 'C1', name, team: 'Nouka' }), forget: () => {}, post: async (_c, text) => (posts.push(text), `${posts.length}.0`), who: async () => ({ name: 'Tanim', photo: '', email: '' }), join: async (name) => ({ channel: name, name }), people: async () => [] },
  });
  await owner('PUT', 'slack', { token: 'xoxb-1', secret: 's', channel: '#help' });
  const { settings } = (await owner('GET', 'state')).body;
  await owner('PUT', 'settings', { ...settings, ticketDays: 3, notifyAddress: 'https://hooks.example/1' });
  const nadia = (await owner('POST', 'team', { name: 'Nadia', email: 'nadia@example.com' })).body.person.id;
  const v = await visit();
  assert.equal((await owner('POST', `conversations/${v.id}/snooze`, { until: '2027-01-08T03:00:00.000Z' })).status, 409, 'a chat that nobody waits in is not a ticket');
  await v.post('message', { text: 'Do you print on wood?' });
  await v.post('ticket', MITU);
  await as(nadia)('POST', `conversations/${v.id}/reply`, { text: 'I am asking the lab.' });
  for (const until of ['', 'soon', '2027-01-05T08:00:00.000Z', '2029-01-01T00:00:00.000Z']) assert.equal((await as(nadia)('POST', `conversations/${v.id}/snooze`, { until, text: 'no' })).status, 400, until);
  assert.equal(store.get('conversations', v.id)!.jots, undefined, 'a snooze that failed leaves no note');
  const slept = (await as(nadia)('POST', `conversations/${v.id}/snooze`, { until: '2027-01-08T03:00:00.000Z', text: 'Waiting for the lab, they call back on Friday.' })).body;
  assert.equal(slept.jots[0].text, 'Waiting for the lab, they call back on Friday.');
  const row = async () => (await owner('GET', 'state')).body.conversations[0];
  assert.deepEqual([(await row()).snoozed, (await row()).until, (await row()).status], ['2027-01-08T03:00:00.000Z', '', 'person']);
  const theirs = await v.look();
  assert.doesNotMatch(JSON.stringify(theirs), /snooz|lab, they/i, 'the visitor is not told');
  assert.equal(theirs.ticket!.until, '');

  // On Nadia's day off the visitor writes.
  now = '2027-01-07T10:00:00.000Z';
  notices.length = 0;
  const wrote = await v.post('message', { text: 'Any news? I need it by Sunday.' });
  assert.equal(wrote.status, 'waiting');
  assert.equal(wrote.messages.at(-1)!.from, 'visitor', 'no bot steps in between');
  await v.post('message', { text: 'Hello?' });
  assert.equal((await v.look()).messages.at(-1)!.text, 'Hello?');
  const back = await row();
  assert.deepEqual([back.snoozed, back.back, back.status], ['', 'reply', 'waiting']);
  assert.ok(back.until > '2027-01-09', 'its days count from now on');
  await new Promise((ok) => setTimeout(ok, 10));
  assert.ok(posts.some((p) => /Ticket #1 is back:\* Mitu Rahman wrote/.test(p)));
  assert.match(notices[0].text, /^Ticket #1 is back: Mitu Rahman wrote while it was snoozed\.\nAny news\?/);
  assert.equal(notices.length, 1, 'one notice, not one for each message');

  // A colleague reads the note and carries on.
  const joined = (await owner('POST', `conversations/${v.id}/reply`, { text: 'It is ready on Saturday.' })).body;
  assert.equal(joined.jots.length, 1);
  assert.equal((await row()).back, '');
  assert.equal((await v.look()).person, 'per_owner');
});

test('a snoozed ticket comes back by itself on its day, and is not closed or deleted before', async () => {
  let now = '2027-01-05T09:00:00.000Z';
  const { visit, owner, as, store, app } = setup({ now: () => now });
  const { settings } = (await owner('GET', 'state')).body;
  await owner('PUT', 'settings', { ...settings, ticketDays: 1, keepDays: 2 });
  const nadia = (await owner('POST', 'team', { name: 'Nadia', email: 'nadia@example.com' })).body.person.id;
  const v = await visit();
  await v.post('message', { text: 'Do you print on wood?' });
  await v.post('ticket', MITU);
  await as(nadia)('POST', `conversations/${v.id}/reply`, { text: 'I will look.' });
  await as(nadia)('POST', `conversations/${v.id}/snooze`, { until: '2027-01-12T03:00:00.000Z' });
  now = '2027-01-11T09:00:00.000Z';
  app.tidy();
  assert.equal(store.get('conversations', v.id)?.status, 'person', 'it is still open, though a day and two days went by');
  now = '2027-01-12T03:00:00.000Z';
  app.expire();
  const row = (await owner('GET', 'state')).body.conversations[0];
  assert.deepEqual([row.back, row.status, row.personId, row.calls], ['time', 'person', nadia, [nadia]], 'whoever put it aside is asked to look');
  await as(nadia)('POST', `conversations/${v.id}/reply`, { text: 'Here it is.' });
  assert.deepEqual((await owner('GET', 'state')).body.conversations[0].calls, []);

  // Someone else takes it, or it is brought back by hand.
  await as(nadia)('POST', `conversations/${v.id}/snooze`, { until: '2027-01-20T03:00:00.000Z' });
  await owner('POST', `conversations/${v.id}/join`);
  assert.equal(store.get('conversations', v.id)!.snooze!.why, 'person');
  await owner('POST', `conversations/${v.id}/snooze`, { until: '2027-01-20T03:00:00.000Z' });
  await owner('POST', `conversations/${v.id}/reply`, { text: 'Still on it.' });
  assert.equal((await owner('GET', 'state')).body.conversations[0].snoozed, '2027-01-20T03:00:00.000Z', 'one’s own reply does not wake it');
  await owner('POST', `conversations/${v.id}/wake`);
  assert.equal((await owner('GET', 'state')).body.conversations[0].snoozed, '');
  await owner('POST', `conversations/${v.id}/snooze`, { until: '2027-01-20T03:00:00.000Z' });
  await owner('POST', `conversations/${v.id}/solve`);
  assert.equal((await owner('GET', 'state')).body.conversations[0].snoozed, '');
});
