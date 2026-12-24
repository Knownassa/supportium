// What the dashboard's message field offers: saved replies, articles, writing help and notes for the team.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp, type Host, type VisitorConversation } from '../src/core/api.ts';
import { fillIn, named } from '../src/core/assist.ts';
import type { ModelRequest } from '../src/core/model.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';

const setup = (extra: Partial<Host> = {}) => {
  const store = new MemoryStore();
  let tick = Date.parse('2026-12-24T09:00:00Z');
  const now = () => new Date((tick += 1000)).toISOString();
  seed(store, now());
  const app = createApp({ store, model: () => null, now, ...extra });
  const as = (who: true | string) => async (method: string, path: string, body?: unknown) => {
    const r = await app.handle({ method, path: `/api/owner/${path}`, body, owner: who === true, ...(typeof who === 'string' && { agent: who }) });
    return { status: r.status, body: r.body as any };
  };
  const visit = async () => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'main' }, owner: false })).body as any;
    const post = async (what: string, body: unknown = {}) => (await app.handle({ method: 'POST', path: `/api/chat/${r.conversation.id}/${what}`, body, owner: false, token: r.token })).body as VisitorConversation;
    const look = async () => (await app.handle({ method: 'GET', path: `/api/chat/${r.conversation.id}`, owner: false, token: r.token })).body as VisitorConversation;
    return { id: r.conversation.id as string, post, look };
  };
  const add = async (name: string) => (await as(true)('POST', 'team', { name, email: `${name.split(' ')[0].toLowerCase()}@nouka.example` })).body.person.id as string;
  return { store, app, owner: as(true), as, visit, add };
};
/** A model that writes down what it was asked, and answers with fixed words. */
const writer = (said: string) => {
  const asked: ModelRequest[] = [];
  return { asked, model: () => ({ run: async (r: ModelRequest) => (asked.push(r), said) }) };
};
const connect = (store: MemoryStore, more: object = {}) =>
  store.put('settings', { ...store.get('settings', 'settings')!, models: { connections: [{ id: 'ai_1', kind: 'openai', name: 'Test', baseUrl: 'https://ai.example/v1', hasKey: true }], main: { on: 'ai_1', model: 'm' }, backup: null, desk: null, ...more } });

test('a saved reply fills itself in', () => {
  const by = { name: 'Mitu Rahman', me: 'Rupa Akter', company: 'Nouka Prints', ticket: 7 };
  assert.equal(fillIn('Hi {name}, this is {me} from {company}. I closed {ticket}.', by), 'Hi Mitu, this is Rupa from Nouka Prints. I closed #7.');
  assert.equal(fillIn('Hi {name}, all good?', { ...by, name: '' }), 'Hi, all good?', 'no gap where nobody knows the name');
});

test('the longest name wins when someone is named', () => {
  const people = [{ id: 'a', name: 'Rupa' }, { id: 'b', name: 'Rupa Akter' }, { id: 'c', name: 'Tanim Das' }];
  assert.deepEqual(named('Can you look, @rupa akter?', people), ['b']);
  assert.deepEqual(named('@Rupa and @Tanim Das', people).sort(), ['a', 'c']);
  assert.deepEqual(named('Write to tanim das', people), []);
});

test('the team shares saved replies, and only its maker or the owner changes one', async () => {
  const { owner, as, add } = setup();
  const [tanim, lamia] = [as(await add('Tanim Das')), as(await add('Lamia Noor'))];
  const made = (await tanim('POST', 'replies', { name: 'Gift wrap', text: 'Yes, in recycled paper.' })).body;
  assert.ok((await lamia('GET', 'state')).body.replies.some((r: any) => r.name === 'Gift wrap'));
  assert.equal((await lamia('PUT', `replies/${made.id}`, { text: 'No.' })).status, 403);
  assert.equal((await lamia('DELETE', `replies/${made.id}`)).status, 403);
  assert.equal((await tanim('POST', 'replies', { name: 'gift WRAP', text: 'Again' })).status, 409);
  assert.equal((await tanim('PUT', `replies/${made.id}`, { text: 'Yes, and a card.' })).body.name, 'Gift wrap');
  for (let i = 0; i < 20; i++) await lamia('POST', `replies/${made.id}/used`);
  assert.equal((await owner('GET', 'state')).body.replies[0].name, 'Gift wrap', 'the most used comes first');
  assert.equal((await owner('DELETE', `replies/${made.id}`)).status, 200);
});

test('an article that answers the last question is found, also by a teammate', async () => {
  const { as, add, visit } = setup();
  const tanim = as(await add('Tanim Das'));
  const v = await visit();
  await v.post('message', { text: 'How long does delivery take?' });
  await v.post('message', { text: 'Thanks' });
  const { found } = (await tanim('POST', `conversations/${v.id}/find`, {})).body;
  assert.ok(found[0].sure && /deliver/i.test(found[0].title), 'it goes by the question, not by the thanks');
  assert.ok(found[0].text.length > 20);
  assert.equal(new Set(found.map((f: any) => f.id)).size, found.length);
  const other = (await tanim('POST', `conversations/${v.id}/find`, { q: 'matte' })).body.found;
  assert.ok(/matte/i.test(other[0].title + other[0].text));
});

test('a note stays with the team, and calls the one who is named', async () => {
  const sent: { to: string; text: string }[] = [];
  const { store, owner, as, add, visit } = setup({ mail: { connect: async () => {}, forget: () => {}, send: async (_m, l) => void sent.push({ to: l.to, text: l.text }) } });
  store.put('settings', { ...store.get('settings', 'settings')!, mail: { host: 'smtp.example.com', port: 465, security: 'tls', user: '', from: 'help@nouka.example', name: 'Nouka', replyTo: '', tickets: false, visitors: false, link: 'https://desk.example/' } });
  const id = await add('Tanim Das');
  const tanim = as(id);
  // Tanim's team does not get these tickets, until someone names Tanim.
  const other = (await owner('POST', 'teams', { name: 'Billing', memberIds: ['per_owner'] })).body.id;
  await owner('POST', 'teams', { name: 'Orders', memberIds: [id] });
  await owner('PUT', 'bots/bot_main', { teamId: other });
  const v = await visit();
  await v.post('message', { text: 'Hello' });
  await v.post('person');
  await v.post('ticket', { name: 'Mitu', email: 'mitu@example.com', about: 'Refund' });
  assert.equal((await tanim('GET', `conversations/${v.id}`)).status, 404);
  const before = JSON.stringify(await v.look());
  const c = (await owner('POST', `conversations/${v.id}/note`, { text: 'SECRET, @Tanim Das can you check the bank?' })).body;
  assert.equal(c.jots.length, 1);
  assert.equal(c.status, 'waiting', 'a note does not join the chat');
  assert.equal(JSON.stringify(await v.look()), before, 'nothing changes for the visitor');
  assert.equal((await tanim('GET', `conversations/${v.id}`)).body.jots[0].text, c.jots[0].text);
  assert.deepEqual((await tanim('GET', 'state')).body.conversations[0].calls, [id]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'tanim@nouka.example');
  assert.equal((await tanim('POST', `conversations/${v.id}/unnote`, { id: c.jots[0].id })).status, 403);
  await tanim('POST', `conversations/${v.id}/note`, { text: 'It is there.' });
  assert.deepEqual((await owner('GET', 'state')).body.conversations[0].calls, [], 'an answer settles it');
  const left = (await owner('POST', `conversations/${v.id}/unnote`, { id: c.jots[0].id })).body.jots;
  assert.equal(left.length, 1);
});

test('no model hears of a note, and a solved chat learns nothing from it', async () => {
  const { asked, model } = writer('We can do that.');
  const { store, owner, visit } = setup({ model });
  connect(store);
  const v = await visit();
  store.put('conversations', { ...store.get('conversations', v.id)!, status: 'person', personId: 'per_owner' });
  await v.post('message', { text: 'Can you print on wood?' });
  await owner('POST', `conversations/${v.id}/note`, { text: 'SECRET margin is thin' });
  assert.equal((await owner('POST', `conversations/${v.id}/draft`)).body.text, 'We can do that.');
  await owner('POST', `conversations/${v.id}/reply`, { text: 'Yes, on birch.' });
  await owner('POST', `conversations/${v.id}/solve`);
  assert.ok(asked.length && !JSON.stringify(asked).includes('SECRET'));
  assert.ok(!JSON.stringify(store.list('suggestions')).includes('SECRET'));
});

test('the model writes a draft and other words, and nothing is sent', async () => {
  const { asked, model } = writer(' Usually 5 days. ');
  const { store, owner, visit } = setup({ model });
  const v = await visit();
  store.put('conversations', { ...store.get('conversations', v.id)!, status: 'person', personId: 'per_owner' });
  await v.post('message', { text: 'How long does delivery take?' });
  connect(store);
  const n = (await v.look()).messages.length;
  const drafted = (await owner('POST', `conversations/${v.id}/draft`)).body;
  assert.equal(drafted.text, 'Usually 5 days.');
  assert.match(String(asked[0].messages[0].content), /<articles>[\s\S]*deliver[\s\S]*<chat>[\s\S]*Visitor: How long/i);
  assert.equal((await owner('POST', `conversations/${v.id}/reword`, { how: 'their', text: '5 days' })).body.text, 'Usually 5 days.');
  assert.match(String(asked[1].messages[0].content), /<visitor>How long/);
  assert.equal((await owner('POST', `conversations/${v.id}/reword`, { how: 'constructor', text: 'x' })).status, 404);
  assert.equal((await owner('POST', `conversations/${v.id}/reword`, { how: 'fix', text: ' ' })).status, 400);
  assert.equal((await v.look()).messages.length, n);
});

test('the owner’s own subscription does not write for teammates', async () => {
  const used: string[] = [];
  const { store, owner, as, add, visit } = setup({ model: (pick) => ({ run: async () => (used.push(pick!.on), 'Hi') }) });
  const tanim = as(await add('Tanim Das'));
  const v = await visit();
  connect(store, { connections: [{ id: 'codex', kind: 'codex', name: 'Codex', baseUrl: '', hasKey: false }], main: null, desk: { on: 'codex', model: '' } });
  assert.equal((await owner('GET', 'state')).body.writes, true);
  assert.equal((await tanim('GET', 'state')).body.writes, false);
  await owner('POST', `conversations/${v.id}/reword`, { how: 'fix', text: 'helo' });
  assert.deepEqual(used, ['codex']);
});

test('the owner asks one bot by name', async () => {
  const { owner } = setup();
  const { messages } = (await owner('POST', 'desk/main/ask', { text: 'hello', to: 'bot_dak' })).body;
  assert.equal(messages.at(-1).botId, 'bot_dak');
  assert.equal((await owner('POST', 'desk/main/ask', { text: 'hello', to: 'nobody' })).body.messages.at(-1).botId, 'bot_main');
});
