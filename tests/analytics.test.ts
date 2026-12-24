// What bots did and what it cost: tokens, prices, and chats that were deleted.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { priceFor, type Analytics } from '../src/core/analytics.ts';
import { createApp, type Host } from '../src/core/api.ts';
import type { Model } from '../src/core/model.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';
import { anthropicModel, openaiModel } from '../src/server/models.ts';
import { findPrices } from '../src/server/web.ts';

const talker: Model = {
  async run(r) {
    r.used?.({ in: 1000, out: 200, read: 3000, write: 0 });
    await r.tools.find((t) => t.name === 'answer')?.run({ text: 'Two working days.', based_on: 'knowledge' });
    return r.tools.length ? '' : 'Two working days.';
  },
};
const setup = (extra: Partial<Host> = {}) => {
  const store = new MemoryStore();
  let clock = Date.parse('2026-12-20T10:00:00Z');
  seed(store, new Date(clock).toISOString());
  const app = createApp({ store, model: () => talker, saveKey: () => {}, now: () => new Date(clock).toISOString(), ...extra });
  const owner = async (method: string, path: string, body?: unknown) => {
    const r = await app.handle({ method, path: `/api/owner/${path}`, body, owner: true });
    return r.status === 200 ? (r.body as any) : r;
  };
  const visit = async (text: string, person = false) => {
    const { conversation: c, token } = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'bot_nila' }, owner: false })).body as any;
    const post = (what: string, body: unknown) => app.handle({ method: 'POST', path: `/api/chat/${c.id}/${what}`, body, owner: false, token });
    const said = (await post('message', { text })).body as any;
    await post('helped', { messageId: said.messages.at(-1).id, helped: true });
    if (person) await post('ticket', { name: 'Mitu', email: 'mitu@example.com', about: 'Help' });
    return c.id as string;
  };
  return { store, app, owner, visit, later: (days: number) => { clock += days * 864e5; } };
};
const connect = async (owner: ReturnType<typeof setup>['owner']) => {
  const { id } = await owner('POST', 'connections', { kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', key: 'k' });
  await owner('PUT', 'models', { main: { on: id, model: 'maker/good-1.5' } });
};
/** A provider that answers one request after another from a list. */
const provider = async (...answers: unknown[]) => {
  const got: any[] = [];
  const s = createServer(async (q, r) => {
    let raw = '';
    for await (const d of q) raw += d;
    got.push(raw && JSON.parse(raw));
    r.setHeader('content-type', 'application/json');
    r.end(JSON.stringify(answers.shift()));
  }).listen(0);
  await new Promise((ok) => s.once('listening', ok));
  return { at: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, got, close: () => s.close() };
};

test('tokens are counted for each bot and model, and cost what the owner’s prices say', async () => {
  const { owner, visit } = setup();
  await connect(owner);
  await visit('How long does delivery take?');
  await visit('How long is delivery?', true);
  let a: Analytics = await owner('GET', 'analytics/7');
  assert.equal(a.days.length, 7);
  assert.deepEqual([a.total.chats, a.total.person, a.total.yes, a.total.replies], [2, 1, 2, 2]);
  assert.deepEqual([a.total.in, a.total.out, a.total.read, a.total.cost], [2000, 400, 6000, 0]);
  assert.equal(a.models[0].price, null);
  assert.deepEqual(a.reply, { in: 1000, out: 200, read: 3000, write: 0 });
  assert.deepEqual(a.who, { visitors: 8400, owner: 0, writing: 0 });
  assert.equal((await owner('PUT', 'prices', { model: 'maker/good-1.5', price: { in: -1, out: 1 } })).status, 400);
  await owner('PUT', 'prices', { model: 'maker/good-1.5', price: { in: '2', out: '10', read: '0.2' } });
  a = await owner('GET', 'analytics/7');
  // 2000 × 2 + 400 × 10 + 6000 × 0.2, for a million.
  assert.ok(Math.abs(a.total.cost - 0.0092) < 1e-9);
  assert.equal(a.bots[0].id, 'bot_nila');
  await owner('PUT', 'prices', { model: 'maker/good-1.5', price: null });
  assert.equal((await owner('GET', 'analytics/7')).total.cost, 0);
});

test('a deleted chat stays in the numbers, without a word of it', async () => {
  const { store, app, owner, visit, later } = setup();
  const id = await visit('My secret order is N-77', true);
  await visit('How long does delivery take?');
  await owner('DELETE', `conversations/${id}`);
  assert.equal((await owner('GET', 'analytics/30')).total.chats, 2);
  assert.doesNotMatch(JSON.stringify(store.list('counts')), /N-77|Mitu|mitu@/);
  store.put('settings', { ...app.settings(), keepDays: 30 });
  later(40);
  assert.equal(app.tidy(), 1);
  const a: Analytics = await owner('GET', 'analytics/30');
  assert.deepEqual([a.total.chats, a.before.chats, a.before.person], [0, 2, 1]);
});

test('the owner’s own chats cost tokens, but are not visitors', async () => {
  const { owner } = setup();
  await connect(owner);
  await owner('POST', 'desk/bot_nila/ask', { text: 'How long does delivery take?' });
  const a: Analytics = await owner('GET', 'analytics/30');
  assert.deepEqual([a.total.chats, a.reply], [0, null]);
  assert.ok(a.total.in > 0);
  assert.equal(a.who.visitors, 0);
  assert.ok(a.who.owner > 0);
  assert.deepEqual(a.top, []);
});

test('each chat knows its own tokens, and only the owner sees them', async () => {
  const { app, owner, visit, later } = setup();
  await connect(owner);
  const short = await visit('How long does delivery take?');
  const { conversation: c, token } = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'bot_nila' }, owner: false })).body as any;
  const ask = async (text: string) => (await app.handle({ method: 'POST', path: `/api/chat/${c.id}/message`, body: { text }, owner: false, token })).body as any;
  await ask('How long is delivery?');
  const said = await ask('And abroad?');
  const a: Analytics = await owner('GET', 'analytics/7');
  assert.deepEqual(a.top.map((x) => [x.id, x.tokens]), [[c.id, 8400], [short, 4200]]);
  assert.equal(a.top[0].asked, 'How long is delivery?');
  assert.deepEqual((await owner('GET', `conversations/${c.id}`)).used, { in: 2000, out: 400, read: 6000, write: 0 });
  assert.equal(said.used, undefined);
  later(10);
  assert.deepEqual((await owner('GET', 'analytics/7')).top, []);
});

test('prices come from a public list, and are found under another spelling', async () => {
  const p = await provider({ data: [
    { id: 'maker/good-1.5', name: 'Good 1.5', pricing: { prompt: '0.000002', completion: '0.00001', input_cache_read: '0.0000002' } },
    { id: 'maker/good-1.5:free', name: 'Free', pricing: { prompt: '0', completion: '0' } },
    { id: 'router/auto', name: 'Auto', pricing: { prompt: '-1', completion: '-1' } },
  ] });
  const list = await findPrices(p.at);
  p.close();
  assert.deepEqual(list.map((x) => x.id), ['maker/good-1.5', 'maker/good-1.5:free']);
  assert.deepEqual(priceFor(list, 'good-1-5-20261101'), { in: 2, out: 10, read: 0.2 });
  assert.equal(priceFor(list, 'good-1'), null);
  const { owner } = setup({ findPrices: async () => list });
  await connect(owner);
  assert.deepEqual((({ found, missing }) => ({ found, missing }))(await owner('POST', 'prices/find')), { found: 1, missing: [] });
  assert.equal((await owner('GET', 'state')).settings.prices['maker/good-1.5'].out, 10);
});

test('both kinds of provider say what a reply took', async () => {
  const used: unknown[] = [];
  const ask = { system: 's', messages: [{ role: 'user' as const, content: 'hi' }], tools: [], maxSteps: 1, used: (t: unknown) => void used.push(t) };
  const a = await provider({ choices: [{ message: { content: 'hello' } }], usage: { prompt_tokens: 120, completion_tokens: 8, prompt_tokens_details: { cached_tokens: 100 } } }, { choices: [{ message: { content: 'hello' } }] });
  assert.equal(await openaiModel('k', 'm', a.at).run(ask), 'hello');
  await openaiModel('k', 'm', a.at).run(ask);
  a.close();
  const answer = { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [{ type: 'text', text: 'hello' }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 20, output_tokens: 9, cache_read_input_tokens: 90, cache_creation_input_tokens: 5 } };
  const b = await provider(answer, answer);
  await anthropicModel('k', 'claude-opus-5-6', b.at).run(ask);
  await anthropicModel('k', 'claude-haiku-4-5', b.at).run(ask);
  b.close();
  assert.deepEqual(used.slice(0, 2), [{ in: 20, out: 8, read: 100, write: 0 }, { in: 20, out: 9, read: 90, write: 5 }]);
  // A visitor is waiting, so a model that can think less is asked to. An older one would refuse the request.
  assert.deepEqual(b.got.map((x) => x.output_config?.effort), ['low', undefined]);
});
