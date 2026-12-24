// The skills that come with Supportium: each one on, and each one switched off.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp, type Notice, type VisitorConversation } from '../src/core/api.ts';
import { STOP, type Model, type ModelRequest } from '../src/core/model.ts';
import { OWN } from '../src/core/own.ts';
import { seed } from '../src/core/seed.ts';
import { STARTERS } from '../src/core/starters.ts';
import { MemoryStore } from '../src/core/store.ts';

const MENU = [
  { ref: 'e1', role: 'button', label: 'Orders', menu: true, says: 'Every order you placed.' },
  { ref: 'e2', role: 'button', label: 'Payments', menu: true, says: 'Invoices to download.' },
  { ref: 'e3', role: 'button', label: 'Gift receipt' },
];
const FORM = [
  { ref: 'e4', role: 'field', label: 'Street' },
  { ref: 'e5', role: 'field', label: 'City', problem: 'empty' },
  { ref: 'e6', role: 'field', label: 'Email', problem: 'email' },
];
const page = (items: object[]) => ({ title: 'Shop', path: '/account', headings: ['Your account'], items });

const setup = (model: Model | null = null, extra: Partial<Parameters<typeof createApp>[0]> = {}) => {
  const store = new MemoryStore();
  seed(store, new Date().toISOString());
  const app = createApp({ store, model: () => model, ...extra });
  const owner = async (method: string, path: string, body?: unknown) => {
    const r = await app.handle({ method, path: `/api/owner/${path}`, body, owner: true });
    if (r.status !== 200) throw new Error((r.body as any).error);
    return r.body as any;
  };
  const visit = async (door = 'main') => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { door }, owner: false })).body as any;
    const post = async (what: string, body: unknown) => {
      const res = await app.handle({ method: 'POST', path: `/api/chat/${r.conversation.id}/${what}`, body, owner: false, token: r.token });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      return res.body as VisitorConversation;
    };
    const ask = async (text: string, items: object[] = MENU, pin?: object) => (await post('message', { text, page: page(items), pin })).messages;
    return { id: r.conversation.id as string, post, ask };
  };
  return { store, app, owner, visit };
};
const steps = (m: { guide?: { steps: { target: string; say: string }[] } }) => m.guide?.steps.map((s) => `${s.target.replace(/^e\d+\|/, '')}: ${s.say}`);

test('a tour uses the website’s own words, then its menu and what the articles say', async () => {
  const { visit } = setup();
  const v = await visit();
  assert.deepEqual(steps((await v.ask('Can you show me around?')).at(-1)!), ['Orders: Every order you placed.', 'Payments: Invoices to download.']);
  const plain = [{ ref: 'e1', role: 'link', label: 'Refunds', menu: true }, { ref: 'e2', role: 'link', label: 'Gallery', menu: true }];
  const told = steps((await v.ask('What can I do here?', plain)).at(-1)!)!;
  assert.match(told[0], /^Refunds: You can cancel for a full refund/);
  assert.match(told[1], /Gallery/);
});

test('a form that will not go through: the cursor goes to what is missing, in the visitor’s language', async () => {
  const { visit, store } = setup();
  const v = await visit();
  const m = (await v.ask('Why can’t I submit this?'.replace('’', "'"), FORM)).at(-1)!;
  assert.deepEqual(steps(m), ['City: This one is still empty, and it is required.', 'Email: This needs a whole email address, with an @ in it.']);
  const bn = (await v.ask('ফর্মটা সাবমিট হচ্ছে না, কী বাকি?', FORM)).at(-1)!;
  assert.match(bn.guide!.steps[0].say, /খালি/);
  assert.match((await v.ask('What is missing on this form?', FORM.slice(0, 1))).at(-1)!.text, /every required field is filled in/);
  // A question that only sounds like it goes on to the usual search.
  assert.equal((await v.ask("I can't find where to save photos", FORM.slice(0, 1))).at(-1)!.unsure, true);
  assert.equal(store.list('suggestions').length, 1);
});

test('pointing at something: answered from the page, from an article, or noted by name', async () => {
  const { visit, store } = setup();
  const v = await visit();
  assert.equal((await v.ask('What is this?', MENU, { label: 'Orders', role: 'button', says: 'Every order you placed.' })).at(-1)!.text, 'Every order you placed.');
  assert.equal((await v.ask('What is this?', MENU, { label: 'Cancelling an order', role: 'button' })).at(-1)!.sources?.[0].id, 'art_refund');
  assert.equal(store.list('suggestions').length, 0);
  assert.match((await v.ask('এটা কী?', MENU, { label: 'Lamination', role: 'button' })).at(-1)!.text, /Lamination/);
  assert.equal(store.list('suggestions')[0].title, 'What “Lamination” is for');
});

test('two questions in one: the bots work it out together and give one answer', async () => {
  const { visit } = setup();
  const m = await (await visit()).ask('How long does delivery take, and can I get refunds?');
  assert.deepEqual(m.at(-1)!.sources?.map((s) => s.id), ['art_delivery', 'art_refund']);
  assert.equal(m.filter((x) => x.from === 'bot').length, 1);
  assert.deepEqual(m.filter((x) => x.from === 'note').map((x) => x.text), ['Supportium asked Dak', 'Supportium asked Hishab']);
});

test('with a model: a bot asks a teammate and stays with the visitor', async () => {
  const seen: ModelRequest[] = [];
  const model: Model = {
    async run(r) {
      seen.push(r);
      if (!r.tools.length) return 'Refunds take 5 working days.';
      const ask = r.tools.find((t) => t.name === 'ask_teammate')!;
      const told = await ask.run({ to: 'Hishab', question: 'How long do refunds take?' });
      assert.equal(told, 'Hishab says: Refunds take 5 working days.');
      await ask.run({ to: 'Dak', question: 'x' });
      assert.match(String(await ask.run({ to: 'Dak', question: 'y' })), /asked enough/);
      assert.equal(await r.tools.find((t) => t.name === 'answer')!.run({ text: 'Five working days.', based_on: 'knowledge' }), STOP);
      return '';
    },
  };
  const m = await (await setup(model).visit()).ask('refund time?');
  assert.match(seen[1].system, /You are Hishab/);
  assert.match(seen[1].messages[0].content, /within 5 working days/);
  assert.equal(m.at(-1)!.text, 'Five working days.');
  assert.ok(m.some((x) => x.text === 'Supportium asked Hishab'));
});

test('a person who takes over reads what was asked and tried, and hears about it once', async () => {
  const sent: Notice[] = [];
  const { visit, owner } = setup(null, { notify: async (n) => void sent.push(n), saveNotify: () => {} });
  const { settings } = await owner('GET', 'state');
  await owner('PUT', 'settings', { ...settings, notifyAddress: 'https://hooks.slack.com/x', notify: { on: true, link: 'https://help.example/' } });
  const v = await visit();
  await v.ask('I want to change my delivery address');
  await v.post('person', {});
  await v.post('person', {});
  assert.equal(sent.length, 0, 'the ticket comes first');
  await v.post('ticket', { name: 'Mitu', email: 'mitu@example.com', about: 'My new address' });
  await v.post('person', {});
  const { notes } = await owner('GET', `conversations/${v.id}`);
  assert.deepEqual(notes, { asked: 'I want to change my delivery address', tried: ['Dak showed the way to “Change a delivery address”, but it was not followed'], page: '/account' });
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /^Ticket #1: Mitu is waiting for a person at Nouka Prints\.\nThey asked: I want to change my delivery address\nEmail: mitu@example\.com\nOn the page: \/account\nhttps:\/\/help\.example\/#inbox\/con_/);
  // The address itself never comes back to the dashboard.
  assert.doesNotMatch(JSON.stringify(await owner('GET', 'state')), /hooks\.slack/);
});

test('recording a path: the code works once, for its own skill, and never after its time', async () => {
  let clock = Date.now();
  const { app, owner, store } = setup(null, { now: () => new Date(clock).toISOString() });
  const visitor = (method: string, path: string, body?: unknown) => app.handle({ method, path, body, owner: false });
  const { code } = await owner('POST', 'skills/skl_reprint/record');
  assert.deepEqual((await visitor('GET', `/api/record/${code}`)).body, { name: 'Ask for a free reprint' });
  assert.equal((await visitor('GET', '/api/record/guess')).status, 410);
  assert.equal((await visitor('POST', `/api/record/${code}`, { walkthrough: [] })).status, 400);
  assert.equal((await visitor('POST', `/api/record/${code}`, { walkthrough: [{ target: 'Orders', say: 'Press “Orders”.', extra: 1 }], steps: 'changed', on: false })).status, 200);
  const k = store.get('skills', 'skl_reprint')!;
  assert.deepEqual(k.walkthrough, [{ target: 'Orders', say: 'Press “Orders”.' }]);
  assert.ok(k.on && /Say sorry once/.test(k.steps), 'nothing else can change');
  assert.equal((await visitor('POST', `/api/record/${code}`, { walkthrough: [{ target: 'x', say: 'y' }] })).status, 410);
  const late = (await owner('POST', 'skills/skl_reprint/record')).code;
  clock += 31 * 60_000;
  assert.equal((await visitor('GET', `/api/record/${late}`)).status, 410);
});

test('a path a bot found becomes a skill, also for a bot with a list of its own', async () => {
  const { visit, owner, store } = setup();
  const v = await visit('bot_dak');
  await v.ask('Where is the gift receipt?');
  const [s] = (await owner('GET', 'state')).suggestions;
  assert.deepEqual(s.steps, [{ target: 'Gift receipt', say: 'Here it is. Press “Gift receipt”.' }]);
  const k = await owner('POST', `suggestions/${s.id}/keep`, {});
  assert.ok(store.get('bots', 'bot_dak')!.skillIds.includes(k.id));
  const again = (await (await visit('bot_dak')).ask('Where is the gift receipt?', [])).at(-1)!;
  assert.deepEqual(steps(again), ['Gift receipt: Here it is. Press “Gift receipt”.']);
  assert.equal(store.list('suggestions').filter((x) => x.status === 'open').length, 0);
});

test('a stop that is gone is counted until the owner fixes it', async () => {
  const { visit, owner, store } = setup();
  for (let i = 0; i < 2; i++) {
    const v = await visit();
    const m = (await v.ask('I want to change my delivery address')).at(-1)!;
    await v.post('lost', { messageId: m.id, index: 1, page: '/addresses' });
  }
  const k = store.get('skills', 'skl_address')!;
  assert.deepEqual(k.lost!.map(({ target, times, page }) => ({ target, times, page })), [{ target: 'Edit home address', times: 2, page: '/addresses' }]);
  await owner('PUT', 'skills/skl_address', { walkthrough: [{ target: 'Change home address', say: 'Press this.' }] });
  assert.deepEqual(store.get('skills', 'skl_address')!.lost, []);
});

test('every built in skill can be switched off, and then it is gone', async () => {
  const { visit, owner, app } = setup();
  for (const o of OWN) await owner('PUT', `own/${o.key}`, { on: false });
  assert.ok((await owner('GET', 'state')).own.every((o: any) => !o.on));
  const v = await visit();
  assert.equal((await v.ask('Can you show me around?')).at(-1)!.guide, undefined);
  assert.equal((await v.ask('What is missing on this form?', FORM)).at(-1)!.guide, undefined);
  assert.equal((await v.ask('How long does delivery take, and can I get refunds?')).at(-1)!.sources?.length ?? 0, 1);
  const door = (await app.handle({ method: 'GET', path: '/api/door/main', owner: false })).body as any;
  assert.deepEqual([door.explain, door.stuck], [false, false]);
  await assert.rejects(owner('POST', 'skills/skl_reprint/record'));
  assert.equal((await owner('GET', `conversations/${v.id}`)).notes, null);
  await assert.rejects(owner('PUT', 'own/nothing', { on: true }));
  // Saving the settings page keeps the switches as they are.
  const { settings } = await owner('GET', 'state');
  await owner('PUT', 'settings', settings);
  assert.ok((await owner('GET', 'state')).own.every((o: any) => !o.on));
});

test('old chats are deleted when the owner asks for it, but nobody who waits', async () => {
  let clock = Date.now() - 40 * 864e5;
  const { visit, owner, store, app } = setup(null, { now: () => new Date(clock).toISOString() });
  await (await visit()).ask('How long does delivery take?');
  const waiting = await visit();
  await waiting.ask('Do you print on wood?');
  await waiting.post('ticket', { name: 'Mitu', email: 'mitu@example.com', about: 'Wood' });
  clock = Date.now();
  await (await visit()).ask('How long does delivery take?');
  assert.equal(app.tidy(), 0);
  const { settings } = await owner('GET', 'state');
  await owner('PUT', 'settings', { ...settings, keepDays: 30 });
  assert.equal(store.list('conversations').length, 2);
  assert.ok(store.get('conversations', waiting.id));
});

test('the model check needs tools that work, not only an answer', async () => {
  const chatty: Model = { run: async () => 'Sure, I am here!' };
  await assert.rejects(setup(chatty).owner('POST', 'settings/test'), /did not use its tools/);
  const good: Model = {
    async run({ tools }) {
      const found = await tools[0].run({ query: 'password' });
      await tools[1].run({ text: String(found) });
      return '';
    },
  };
  assert.deepEqual(await setup(good).owner('POST', 'settings/test'), { ok: true });
});

test('every starter is a skill that can be saved as it is', async () => {
  const { owner } = setup();
  for (const s of STARTERS) assert.equal((await owner('POST', 'skills', s)).name, s.name);
});

test('a question the owner dismissed is counted, and not raised again', async () => {
  const { visit, owner, store } = setup();
  await (await visit()).ask('Do you print on wood?');
  const [s] = store.list('suggestions');
  await owner('POST', `suggestions/${s.id}/dismiss`);
  await (await visit()).ask('do you print on wood');
  assert.equal((await owner('GET', 'state')).suggestions.length, 0);
  assert.equal(store.get('suggestions', s.id)!.asked, 2);
});
