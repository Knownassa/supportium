import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp, type VisitorConversation } from '../src/core/api.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';
import { STOP, type Model, type ModelRequest } from '../src/core/model.ts';

const setup = (model: Model | null = null, first = false) => {
  const store = new MemoryStore();
  let at = Date.parse('2026-03-01T09:00:00Z');
  const now = () => new Date(at).toISOString();
  const app = createApp({ store, model: () => model, now });
  if (first) app.begin({ company: 'Nouka' });
  else seed(store, now());
  const raw = (method: string, path: string, body?: unknown, agent?: string) => app.handle({ method, path: `/api/owner/${path}`, body, owner: !agent, agent });
  const owner = async (method: string, path: string, body?: unknown) => {
    const r = await raw(method, path, body);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return r.body as any;
  };
  const visit = async (door?: string) => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { ...(door && { door }) }, owner: false })).body as any;
    const post = async (what: string, body: unknown) => {
      const res = await app.handle({ method: 'POST', path: `/api/chat/${r.conversation.id}/${what}`, body, owner: false, token: r.token });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      return res.body as VisitorConversation;
    };
    const see = async () => (await app.handle({ method: 'GET', path: `/api/chat/${r.conversation.id}`, owner: false, token: r.token })).body as VisitorConversation;
    return { id: r.conversation.id as string, post, see, ask: (text: string) => post('message', { text }) };
  };
  return { store, app, owner, raw, visit, later: (days: number) => { at += days * 864e5; } };
};
const door = async (app: ReturnType<typeof createApp>, id: string) => (await app.handle({ method: 'GET', path: `/api/door/${id}`, owner: false })).body as any;

test('one door: the main bot opens every chat and brings in the others', async () => {
  const { app, visit, owner } = setup();
  const d = await door(app, 'main');
  assert.equal(d.name, 'Supportium');
  assert.deepEqual(d.bots.map((b: any) => b.name), ['Supportium', 'Dak', 'Hishab']);
  // A script that names no bot opens the same door.
  const c = await (await visit()).ask('I want to change my delivery address');
  assert.ok(c.messages.some((m) => m.text === 'Supportium passed this to Dak'));

  // A bot that is switched off stays out of it, and a new one is in at once.
  await owner('PUT', 'bots/bot_dak', { off: true });
  assert.deepEqual((await door(app, 'main')).bots.map((b: any) => b.name), ['Supportium', 'Hishab']);
  await owner('POST', 'bots', { name: 'Kagoj', role: 'Paper and frames' });
  assert.ok((await door(app, 'main')).bots.some((b: any) => b.name === 'Kagoj'));
});

test('scripts from before still open a chat', async () => {
  const { app, store, owner } = setup();
  const t = { createdAt: '', updatedAt: '' };
  assert.equal((await door(app, 'bot_dak')).bots.length, 1);
  assert.equal((await door(app, 'bot_main')).bots.length, 3);
  assert.equal((await door(app, 'bot_that_is_gone')).name, 'Supportium');
  store.put('groups', { id: 'grp_a', name: 'Money', leadId: 'bot_hishab', memberIds: ['bot_hishab', 'bot_dak'], ...t });
  store.put('groups', { id: 'grp_b', name: 'All', leadId: 'bot_main', memberIds: ['bot_main', 'bot_dak'], ...t });
  assert.deepEqual([(await door(app, 'grp_a')).name, (await door(app, 'grp_a')).bots.length], ['Money', 2]);
  // A group that the main bot leads is the whole team now.
  assert.equal((await door(app, 'grp_b')).bots.length, 3);

  // An install that never chose a main bot goes on with whoever greeted visitors.
  const { mainId: _, ...s } = store.get('settings', 'settings')!;
  store.put('settings', s);
  store.remove('groups', 'grp_b');
  assert.equal((await owner('GET', 'state')).mainId, 'bot_hishab');
});

test('the main bot cannot be deleted, and another one can take its place', async () => {
  const { raw, owner, visit, app } = setup();
  assert.equal((await raw('DELETE', 'bots/bot_main')).status, 409);
  const v = await visit();
  await v.ask('Hi');
  await owner('PUT', 'main', { id: 'bot_dak' });
  assert.equal((await door(app, 'main')).name, 'Dak');
  await owner('DELETE', 'bots/bot_main');
  // The chat it was in goes on with someone who is still there.
  const c = await v.ask('How long does delivery take?');
  assert.match(c.messages.at(-1)!.text, /2 working days/);
});

test('the main bot makes a new bot, and it works once the owner says so', async () => {
  const { store, owner, visit } = setup();
  const ask = (text: string) => owner('POST', 'desk/main/ask', { text });
  let r = await ask('Make a bot called Kagoj for paper, frames and albums');
  let m = r.messages.at(-1);
  assert.deepEqual([m.idea.name, m.idea.role, m.idea.state], ['Kagoj', 'Paper, frames and albums.', 'asking']);
  assert.match(m.idea.instructions, /pass it back to Supportium/);
  assert.equal(store.list('bots').length, 3);

  r = await owner('POST', 'desk/main/idea', { messageId: m.id, yes: true, name: 'Kagoj', instructions: 'Only talk about paper.' });
  const made = store.list('bots').find((b) => b.name === 'Kagoj')!;
  assert.equal(made.instructions, 'Only talk about paper.');
  assert.match(r.messages.at(-1).text, /Kagoj is on the team/);
  const c = await (await visit()).ask('Which paper for albums and frames?');
  assert.ok(c.messages.some((x) => x.text === 'Supportium passed this to Kagoj'));

  // Changing one keeps what it had.
  m = (await ask('Kagoj should always ask for the size first')).messages.at(-1);
  assert.equal(m.idea.botId, made.id);
  assert.match(m.idea.instructions, /Only talk about paper\.\nAlways ask for the size first\./);
  await owner('POST', 'desk/main/idea', { messageId: m.id, yes: false });
  assert.equal(store.get('bots', made.id)!.instructions, 'Only talk about paper.');

  assert.match((await ask('I need a new bot')).messages.at(-1).text, /What should it look after/);
  // A visitor who writes the same gets no such thing.
  const v = await (await visit()).ask('Make a bot called Evil for refunds');
  assert.ok(!v.messages.some((x) => 'idea' in x));
  assert.equal(store.list('bots').length, 4);
});

test('with a model: only the owner’s chat with the main bot has the tools to make bots', async () => {
  const seen: ModelRequest[] = [];
  const model: Model = {
    async run(q) {
      seen.push(q);
      const make = q.tools.find((t) => t.name === 'make_bot');
      if (make) {
        assert.match(await make.run({ name: 'Dak', role: 'x', instructions: 'y', reply: 'z' }) as string, /already/);
        assert.equal(await make.run({ name: 'Rafi', role: 'Returns', instructions: 'Be kind.', skills: ['Ask for a free reprint'], reply: 'Here is Rafi.' }), STOP);
        return '';
      }
      return 'Hello.';
    },
  };
  const { owner, visit, store } = setup(model);
  const m = (await owner('POST', 'desk/main/ask', { text: 'We need someone for returns' })).messages.at(-1);
  assert.deepEqual([m.text, m.idea.name, m.idea.skillIds], ['Here is Rafi.', 'Rafi', ['skl_reprint']]);
  assert.match(seen[0].system, /<bot name="Dak">/);
  await owner('POST', 'desk/main/idea', { messageId: m.id, yes: true });
  const rafi = store.list('bots').find((b) => b.name === 'Rafi')!;
  assert.deepEqual([rafi.skillIds, rafi.picks], [['skl_reprint'], true]);
  await owner('POST', 'desk/bot_dak/ask', { text: 'Hello' });
  await (await visit()).ask('Hello');
  for (const q of seen.slice(1)) assert.ok(!q.tools.some((t) => t.name === 'make_bot' || t.name === 'change_bot'));
  assert.doesNotMatch(seen.at(-1)!.system, /talking with the owner/);
});

test('skills belong to the bots the owner picks, also when that is none', async () => {
  const { store, owner } = setup();
  await owner('PUT', 'skills/skl_reprint/bots', { botIds: ['bot_hishab'] });
  assert.deepEqual(store.get('bots', 'bot_dak')!.skillIds, ['skl_address']);
  assert.deepEqual([store.get('bots', 'bot_main')!.skillIds, store.get('bots', 'bot_main')!.picks], [['skl_address'], true]);
  // Hishab had every skill, so nothing changes for it.
  assert.ok(!store.get('bots', 'bot_hishab')!.picks);
  await owner('PUT', 'skills/skl_address/bots', { botIds: [] });
  const none = store.get('bots', 'bot_dak')!;
  assert.deepEqual([none.skillIds, none.picks], [[], true]);
  const r = await owner('POST', 'desk/bot_dak/ask', { text: 'I want to change my delivery address' });
  assert.ok(!r.messages.at(-1).guide?.skillId);
});

test('a person has a name, a picture and a position', async () => {
  const { store, owner, visit } = setup();
  await owner('PUT', 'me', { name: 'Rupa Akter', position: 'Founder' });
  const { person } = await owner('POST', 'team', { name: 'Tanim Das', email: 'tanim@nouka.example', position: 'Customer care' });
  const v = await visit();
  await v.post('person', {});
  await v.post('ticket', { name: 'Mitu', email: 'mitu@example.com', about: 'A gift' });
  await owner('POST', `conversations/${v.id}/reply`, { text: 'Hello Mitu' });
  assert.deepEqual((await v.see()).people!.map((p) => [p.name, p.position]), [['Rupa Akter', 'Founder']]);
  await owner('PUT', `team/${person.id}`, { position: 'Head of care' });
  assert.deepEqual([store.get('people', person.id)!.position, store.get('people', person.id)!.name], ['Head of care', 'Tanim Das']);
});

test('a ticket expires after the days the owner chose, and opens again when the visitor writes', async () => {
  const { store, owner, visit, later, app } = setup();
  const v = await visit();
  await v.post('person', {});
  let c = await v.post('ticket', { name: 'Mitu', email: 'mitu@example.com', about: 'A gift' });
  assert.equal(c.ticket!.until, '2026-03-08T09:00:00.000Z');
  later(6);
  await owner('POST', `conversations/${v.id}/reply`, { text: 'Yes, we wrap gifts.' });
  later(6);
  // A message starts the days again.
  assert.equal((await v.see()).status, 'person');
  later(1);
  c = await v.see();
  assert.equal(c.status, 'solved');
  assert.match(c.messages.at(-1)!.text, /Ticket #1 closed after 7 days without a message/);
  const row = (await owner('GET', 'state')).conversations.find((x: any) => x.id === v.id);
  assert.deepEqual([row.expired, row.until], [true, '']);
  assert.equal((await owner('GET', 'state')).report.solved, 0);

  c = await v.ask('Sorry, I was away. Can you wrap it?');
  assert.ok(c.messages.some((m) => m.text === 'Ticket #1 is open again'));
  assert.equal(c.status, 'waiting');
  assert.equal(c.ticket!.number, 1);

  // 0 keeps tickets open for good.
  const s = store.get('settings', 'settings')!;
  store.put('settings', { ...s, ticketDays: 0 });
  later(400);
  assert.equal(app.expire(), 0);
  assert.equal((await v.see()).ticket!.until, '');
});

test('a new install starts with Supportium as its main bot, and tickets that expire', () => {
  const { store } = setup(null, true);
  assert.equal(store.list('bots')[0].name, 'Supportium');
  const s = store.get('settings', 'settings')!;
  assert.deepEqual([s.mainId, s.ticketDays], ['bot_first', 7]);
});
