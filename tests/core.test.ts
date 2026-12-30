import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp, type VisitorConversation } from '../src/core/api.ts';
import { STOP, type Model, type ModelRequest } from '../src/core/model.ts';
import { rich } from '../src/core/rich.ts';
import { seed } from '../src/core/seed.ts';
import { bothOrigins } from '../src/core/sites.ts';
import { parseSkill, printSkill } from '../src/core/skillfile.ts';
import { MemoryStore } from '../src/core/store.ts';
import { scrub, search, words } from '../src/core/text.ts';

const PAGE = {
  title: 'Orders',
  path: '/orders',
  headings: ['Your orders'],
  items: [
    { ref: 'e1', role: 'link', label: 'Addresses' },
    { ref: 'e2', role: 'button', label: 'Gift receipt' },
  ],
};

/** A model that plays back tool calls. Each call to run takes the next script. */
const scripted = (...scripts: [string, Record<string, unknown>][][]) => {
  const seen: ModelRequest[] = [];
  const results: string[] = [];
  const model: Model = {
    async run(request) {
      seen.push(request);
      for (const [name, input] of scripts.shift() ?? []) {
        if (name === 'text') return String(input.text);
        const tool = request.tools.find((t) => t.name === name);
        assert.ok(tool, `the bot was not offered ${name}`);
        const r = await tool.run(input);
        if (r === STOP) return '';
        results.push(typeof r === 'string' ? r : r.blind);
      }
      return '';
    },
  };
  return { model, seen, results };
};

const setup = (model: Model | null = null, extra: Partial<Parameters<typeof createApp>[0]> = {}) => {
  const store = new MemoryStore();
  seed(store, new Date().toISOString());
  const app = createApp({ store, model: () => model, ...extra });
  const visit = async (door = 'main') => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { door }, owner: false })).body as any;
    const post = async (what: string, body: unknown) => {
      const res = await app.handle({ method: 'POST', path: `/api/chat/${r.conversation.id}/${what}`, body, owner: false, token: r.token });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      return res.body as VisitorConversation;
    };
    return { id: r.conversation.id as string, token: r.token as string, post, ask: (text: string, page: unknown = PAGE) => post('message', { text, page }) };
  };
  const owner = async (method: string, path: string, body?: unknown) => {
    const res = await app.handle({ method, path: `/api/owner/${path}`, body, owner: true });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body as any;
  };
  return { store, app, visit, owner };
};

test('search matches word forms and keeps Bangla words whole', () => {
  assert.deepEqual(words('deliveries'), words('delivery'));
  assert.deepEqual(words('ডেলিভারি কত দিন'), ['ডেলিভারি', 'কত', 'দিন']);
  const { store } = setup();
  assert.equal(search(store.list('articles'), 'how long do deliveries take')[0].article.id, 'art_delivery');
  assert.equal(search(store.list('articles'), 'zebra').length, 0);
});

test('without a model: answers from the knowledge base and names the source', async () => {
  const { visit, store } = setup();
  const v = await visit();
  const c = await v.ask('How long does delivery take?');
  const m = c.messages.at(-1)!;
  assert.match(m.text, /2 working days/);
  assert.equal(m.sources?.[0].id, 'art_delivery');
  assert.equal(store.get('articles', 'art_delivery')!.used, 1);
  assert.equal(store.list('suggestions').length, 0);
});

test('without a model: a group passes the question on and runs a walkthrough', async () => {
  const { visit } = setup();
  const v = await visit();
  const c = await v.ask('I want to change my delivery address');
  assert.match(c.messages.find((m) => m.from === 'note')!.text, /Supportium passed this to Dak/);
  assert.equal(c.messages.at(-1)!.guide?.steps.length, 3);
});

test('a chat that is a page of its own gets the steps in words, and no tour is noted as a gap', async () => {
  const { visit, store } = setup();
  const v = await visit();
  const c = await v.post('message', { text: 'I want to change my delivery address', page: null, alone: true });
  const m = c.messages.at(-1)!;
  assert.equal(m.guide, undefined);
  assert.match(m.text, /^1\. .+\n2\. .+\n3\. .+$/);
  assert.match((await v.post('message', { text: 'Show me around', page: null, alone: true })).messages.at(-1)!.text, /only our chat/);
  assert.equal(store.list('suggestions').length, 0);
});

test('without a model: a damaged print opens the reprint form, and sending it reaches the inbox', async () => {
  const { visit, store } = setup();
  const v = await visit();
  const c = await v.ask('My print arrived damaged');
  const m = c.messages.at(-1)!;
  assert.equal(m.form?.fields.length, 3);
  const sent = await v.post('form', { messageId: m.id, values: { order: 'N-1042', email: 'a@b.co', what: 'Bent corner' } });
  assert.equal(sent.status, 'waiting');
  assert.match(store.get('conversations', v.id)!.messages.at(-2)!.text, /N-1042/);
});

test('Done under the word after a guide counts for the answer that solved it', async () => {
  const { visit, store } = setup();
  const v = await visit();
  await v.ask('Where is the gift receipt?');
  const c = store.get('conversations', v.id)!;
  c.messages.push({ ...c.messages.at(-1)!, id: 'msg_after', text: 'All set.', basis: 'chat', guide: undefined, suggestionId: undefined });
  store.put('conversations', c);
  await v.post('helped', { messageId: 'msg_after', helped: true });
  assert.equal(store.list('suggestions')[0].confirmed, 1);
});

test('without a model: the name of the bot or the site in a question is no button to point at', async () => {
  const { app } = setup();
  const b = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'main', page: '/' }, owner: false })).body as any;
  const page = { title: 'Orders | Moon Lamp', path: '/', headings: [], items: [{ ref: 'e1', role: 'link', label: 'Supportium' }, { ref: 'e2', role: 'link', label: 'Moon Lamp' }] };
  const r = await app.handle({ method: 'POST', path: `/api/chat/${b.conversation.id}/message`, body: { text: 'Would Supportium or Moon Lamp suit my grandmother?', page }, owner: false, token: b.token });
  assert.equal((r.body as any).messages.at(-1).guide, undefined);
});

test('solved from the page: the owner gets a draft, and approving it teaches the bot', async () => {
  const { visit, owner, store, app } = setup();
  const door = async () => (await app.handle({ method: 'GET', path: '/api/door/main', owner: false })).body as any;
  const v = await visit();
  const c = await v.ask('Where is the gift receipt?');
  const m = c.messages.at(-1)!;
  assert.equal(m.guide?.steps[0].target, 'e2|Gift receipt');
  const [s] = (await owner('GET', 'state')).suggestions;
  assert.equal(s.kind, 'answer');
  assert.equal(s.basis, 'page');
  const said = await v.post('helped', { messageId: m.id, helped: true });
  assert.equal(store.get('suggestions', s.id)!.confirmed, 1);
  assert.equal(store.get('conversations', v.id)!.status, 'solved');
  // The visitor hears nothing about the knowledge base.
  assert.doesNotMatch(JSON.stringify(said), /suggestion/i);
  // Done comes with emoji, until the owner says that it should not.
  assert.equal((await door()).cheer, true);
  await owner('PUT', 'brand', { company: 'Nouka', color: '#c6de41', calm: true });
  assert.equal((await door()).cheer, false);

  // Another visitor asks the same thing: one draft, asked twice.
  await (await visit()).ask('where can I find a gift receipt');
  assert.equal(store.list('suggestions').length, 1);
  assert.equal(store.get('suggestions', s.id)!.asked, 2);

  await owner('POST', `suggestions/${s.id}/add`, { body: 'Open the order and press Gift receipt.' });
  const again = await (await visit()).ask('Where is the gift receipt?');
  assert.equal(again.messages.at(-1)!.sources?.length, 1);
  assert.equal(store.list('articles').find((a) => a.source === 'learned')!.used, 1);
  assert.equal(store.list('suggestions').length, 1);
});

test('no answer anywhere becomes a gap, and a person’s reply becomes the draft', async () => {
  const { visit, owner, store } = setup();
  const v = await visit();
  await v.ask('Do you print on wood?');
  assert.equal(store.list('suggestions')[0].kind, 'gap');
  await owner('POST', `conversations/${v.id}/reply`, { text: 'Not yet, but wood prints start in March.' });
  await v.ask('Great, thanks');
  assert.equal(store.get('conversations', v.id)!.messages.at(-1)!.from, 'visitor', 'the bot stays quiet while a person is in charge');
  await owner('POST', `conversations/${v.id}/solve`);
  const [s] = store.list('suggestions');
  assert.equal(s.kind, 'answer');
  assert.equal(s.basis, 'person');
  assert.match(s.body, /March/);
});

test('with a model: knowledge is searched before the model is asked, and small talk teaches nothing', async () => {
  const { model, seen } = scripted(
    [['answer', { text: 'Two days, then the post. Anything else?', based_on: 'knowledge', article_ids: ['art_delivery'] }]],
    [['answer', { text: 'You are welcome!', based_on: 'chat' }]],
  );
  const { visit, store } = setup(model);
  const v = await visit();
  const c = await v.ask('How long does delivery take?');
  assert.match(seen[0].messages.at(-1)!.content, /art_delivery/);
  assert.match(seen[0].messages.at(-1)!.content, /\[e2\] button: Gift receipt/);
  assert.equal(c.messages.at(-1)!.sources?.[0].id, 'art_delivery');
  await v.ask('thanks');
  assert.equal(store.list('suggestions').length, 0);
  assert.equal(seen[1].messages.length, 3);
});

test('with a model: hand-off, guide and a draft for the owner', async () => {
  const { model, seen, results } = scripted(
    [['hand_off', { to: 'hishab' }]],
    [
      ['guide', { goal: 'Find it', steps: [{ target: 'e99', say: 'Nope' }] }],
      ['guide', { goal: 'Find it', steps: [{ target: '[e2]', say: 'Press here.' }] }],
      ['answer', { text: 'Right here.', based_on: 'page', question: 'Where is the gift receipt?', draft_title: 'Gift receipts', draft_body: 'Mail me at someone@example.com or press Gift receipt.' }],
    ],
  );
  const { visit, store } = setup(model);
  const c = await (await visit()).ask('gift receipt??');
  assert.match(seen[1].system, /You are Hishab/);
  assert.match(results[0], /None of those refs/);
  assert.equal(c.messages.at(-1)!.guide?.steps[0].target, 'e2|Gift receipt');
  assert.equal(store.list('suggestions')[0].title, 'Gift receipts');
  assert.doesNotMatch(store.list('suggestions')[0].body, /someone@example/);
});

test('one call is enough to answer and start the cursor', async () => {
  const { model, seen } = scripted([
    ['guide', { goal: 'Find it', steps: [{ target: 'e2', say: 'Press here.' }], reply: 'Right here.', question: 'Where is the gift receipt?', draft_title: 'Gift receipts', draft_body: 'Press Gift receipt.' }],
  ]);
  const { visit, store } = setup(model);
  const m = (await (await visit('bot_main')).ask('gift receipt??')).messages.at(-1)!;
  assert.equal(seen.length, 1);
  assert.deepEqual([m.text, m.guide?.start, m.guide?.steps.length], ['Right here.', true, 1]);
  assert.equal(store.list('suggestions')[0].title, 'Gift receipts');
});

test('a plain text reply is sorted by what it rested on', async () => {
  const { model } = scripted(
    [['text', { text: 'Prints leave our lab in 2 working days and the post takes 1 to 3 days inside Bangladesh.' }]],
    [['text', { text: 'Clear the browser cache, then reload.' }]],
  );
  const { visit, store } = setup(model);
  const v = await visit('bot_main');
  assert.equal((await v.ask('How long does delivery take?')).messages.at(-1)!.sources?.length, 1);
  await v.ask('the site looks broken');
  assert.equal(store.list('suggestions')[0].basis, 'general');
});

test('a skill that does something waits for the visitor’s yes', async () => {
  const { model } = scripted(
    [['use_skill', { name: 'Cancel an order' }], ['run_skill', { name: 'Cancel an order', input: { order: 'N-7' } }], ['answer', { text: 'I can cancel N-7.', based_on: 'skill' }]],
    [['answer', { text: 'Done, it is cancelled.', based_on: 'skill' }]],
  );
  const ran: unknown[] = [];
  const { visit, owner } = setup(model, { callAction: async (_s, input) => (ran.push(input), 'cancelled') });
  await owner('POST', 'skills', {
    name: 'Cancel an order', when: 'Someone wants to cancel', steps: 'Cancel it.',
    action: { method: 'POST', url: 'https://shop.example/cancel', params: [{ name: 'order', about: 'Order number' }], confirm: true },
  });
  const v = await visit('bot_main');
  const c = await v.ask('cancel N-7');
  assert.equal(ran.length, 0);
  const done = await v.post('confirm', { messageId: c.messages.at(-1)!.id, yes: true });
  assert.deepEqual(ran, [{ order: 'N-7' }]);
  assert.match(done.messages.at(-1)!.text, /cancelled/);
});

test('a failing model and a spent daily limit both fall back to the knowledge base', async () => {
  const broken: Model = { run: async () => { throw new Error('down'); } };
  const a = await (await setup(broken).visit()).ask('How long does delivery take?');
  assert.match(a.messages.at(-1)!.text, /2 working days/);
  const { model, seen } = scripted([['answer', { text: 'x', based_on: 'chat' }]]);
  const s = setup(model);
  s.store.put('settings', { ...s.app.settings(), dailyLimit: 1 });
  const v = await s.visit();
  await v.ask('one');
  await v.ask('How long does delivery take?');
  assert.equal(seen.length, 1);
});

test('visitors cannot reach other chats, the owner side or bot instructions', async () => {
  const { app, visit } = setup();
  const v = await visit();
  assert.equal((await app.handle({ method: 'GET', path: `/api/chat/${v.id}`, owner: false, token: 'wrong' })).status, 404);
  assert.equal((await app.handle({ method: 'GET', path: '/api/owner/state', owner: false })).status, 401);
  const door = JSON.stringify((await app.handle({ method: 'GET', path: '/api/door/main', owner: false })).body);
  assert.doesNotMatch(door, /instructions|Never promise/);
});

test('a key never follows a change of provider address', async () => {
  const saved: [string, string][] = [];
  const { owner } = setup(null, { saveKey: (id, k) => saved.push([id, k]) });
  const made = await owner('POST', 'connections', { kind: 'openai', baseUrl: 'https://one.example/v1/', key: 'abc' });
  assert.deepEqual([made.name, made.baseUrl, made.hasKey], ['one.example', 'https://one.example/v1', true]);
  assert.equal((await owner('PUT', `connections/${made.id}`, { ...made, name: 'Mine' })).hasKey, true);
  assert.equal((await owner('PUT', `connections/${made.id}`, { baseUrl: 'https://two.example/v1' })).hasKey, false);
  assert.deepEqual(saved, [[made.id, 'abc'], [made.id, '']]);
  assert.ok(!JSON.stringify(await owner('GET', 'state')).includes('abc'));
});

test('skill files round-trip, and rich text never yields markup', () => {
  const { store } = setup();
  const s = store.get('skills', 'skl_address')!;
  const back = parseSkill(printSkill(s));
  assert.equal(back.name, s.name);
  assert.deepEqual(back.walkthrough, s.walkthrough);
  assert.deepEqual(rich('[x](javascript:alert(1))')[0], { t: 'p', in: [{ t: 'text', v: '[x](javascript:alert(1))' }] });
  assert.equal(scrub('call +880 1712 345 678'), 'call [number]');
});

test('the owner’s own chat with a bot stays out of visitors, reports and drafts', async () => {
  const { owner, store } = setup();
  const before = await owner('GET', 'state');
  const asked = await owner('POST', 'desk/bot_dak/ask', { text: 'Can I collect my order at the shop?' });
  assert.equal(asked.messages.at(-1).basis, 'none');
  let after = await owner('GET', 'state');
  assert.equal(after.conversations.length, before.conversations.length);
  assert.equal(after.suggestions.length, before.suggestions.length);
  assert.deepEqual(after.report, before.report);
  await owner('POST', 'desk/bot_dak/teach', { question: 'Can I collect my order at the shop?', text: 'Yes, at 14 Lake Road.' });
  const known = await owner('POST', 'desk/bot_dak/ask', { text: 'Can I collect my order at the shop?' });
  assert.equal(known.messages.at(-1).basis, 'knowledge');
  after = await owner('GET', 'state');
  assert.equal(after.articles.length, before.articles.length + 1);
  await owner('DELETE', 'desk/bot_dak');
  assert.equal(store.get('conversations', 'own_bot_dak'), undefined);
});

test('a new Supportium starts with one bot and the first steps, and remembers how far they are', async () => {
  const store = new MemoryStore();
  const app = createApp({ store, model: () => null });
  const owner = async (method: string, path: string, body?: unknown) => (await app.handle({ method, path: `/api/owner/${path}`, body, owner: true })) as { status: number; body: any };
  app.begin({ company: ' Nouka ' });
  const { settings, bots, tried } = (await owner('GET', 'state')).body;
  assert.deepEqual([settings.company, settings.onboarding, bots.length, tried], ['Nouka', { step: 0, done: false }, 1, false]);
  await owner('PUT', 'onboarding', { step: 2 });
  // Saving the settings from a page that is older must not start the steps over.
  await owner('PUT', 'settings', { ...settings, about: 'Prints' });
  assert.deepEqual(app.settings().onboarding, { step: 2, done: false });
  await owner('POST', 'desk/bot_first/ask', { text: 'Do you print on wood?' });
  assert.equal((await owner('GET', 'state')).body.tried, true);
  // The example only goes over an untouched start.
  assert.equal((await owner('POST', 'onboarding/example')).status, 200);
  assert.deepEqual([store.list('bots').length, store.get('bots', 'bot_first'), app.settings().onboarding?.done], [3, undefined, true]);
  assert.equal((await owner('POST', 'onboarding/example')).status, 409);
  await owner('PUT', 'onboarding', { hidden: true });
  assert.deepEqual(app.settings().onboarding, { step: 0, done: true, hidden: true });
  await owner('PUT', 'onboarding', { step: 0, done: false, hidden: false });
  assert.deepEqual(app.settings().onboarding, { step: 0, done: false });
});

test('the owner sees which website opened the chat, and a website counts with and without www', async () => {
  let clock = Date.parse('2026-12-24T10:00:00Z');
  const { app } = setup(null, { now: () => new Date(clock).toISOString() });
  const open = (origin?: string) => app.handle({ method: 'GET', path: '/api/door/main', owner: false, origin });
  await open();
  assert.equal(app.settings().seen, undefined, 'the dashboard itself does not count');
  await open('https://nouka.example');
  clock += 60_000;
  await open('https://nouka.example');
  assert.deepEqual(app.settings().seen, { origin: 'https://nouka.example', at: '2026-12-24T10:00:00.000Z' });
  assert.deepEqual(bothOrigins('nouka.com/shop'), ['https://nouka.com', 'https://www.nouka.com']);
  assert.deepEqual(bothOrigins('https://www.nouka.com.bd'), ['https://www.nouka.com.bd', 'https://nouka.com.bd']);
  assert.deepEqual(bothOrigins('nouka.com.bd'), ['https://nouka.com.bd', 'https://www.nouka.com.bd']);
  assert.deepEqual(bothOrigins('shop.nouka.com'), ['https://shop.nouka.com']);
  assert.deepEqual(bothOrigins('http://localhost:3000'), ['http://localhost:3000']);
  for (const no of ['', 'my shop', 'nouka']) assert.deepEqual(bothOrigins(no), [], no);
});

test('a page from your website is followed once a week, until you change the words', async () => {
  let clock = Date.parse('2026-12-24T10:00:00Z');
  let says = 'We deliver in 3 days.';
  let up = true;
  const { app, store, owner } = setup(null, {
    now: () => new Date(clock).toISOString(),
    readPage: async () => {
      if (!up) throw new Error('It did not answer.');
      return { title: 'Delivery', body: says };
    },
    findPages: async (url: string) => [url, `${url}help`],
  });
  const week = async () => { clock += 8 * 864e5; return app.refresh(); };
  const url = 'https://rupa.example/';
  const a = await owner('POST', 'articles/import', { url });
  assert.deepEqual(await owner('POST', 'articles/pages', { url }), { pages: [{ url, have: true }, { url: `${url}help`, have: false }] });
  assert.equal(await app.refresh(), 0, 'not before a week');
  says = 'We deliver in 2 days.';
  assert.equal(await week(), 1);
  assert.equal(store.get('articles', a.id)!.body, says);
  assert.equal(await week(), 0);
  // A page that is away for a while takes nothing with it.
  up = false;
  assert.equal(await week(), 0);
  assert.equal(store.get('articles', a.id)!.body, says);
  up = true;
  // A new title is no new text. New words are the owner's.
  await owner('PUT', `articles/${a.id}`, { ...store.get('articles', a.id), title: 'How fast we are' });
  says = 'We deliver tomorrow.';
  assert.equal(await week(), 1);
  assert.equal(store.get('articles', a.id)!.title, 'How fast we are');
  await owner('PUT', `articles/${a.id}`, { ...store.get('articles', a.id), body: 'Ask us.' });
  says = 'We deliver today.';
  assert.equal(await week(), 0);
  await owner('POST', 'articles/import', { url });
  assert.equal(store.get('articles', a.id)!.body, 'Ask us.');
  assert.equal(store.list('articles').filter((x) => x.url === url).length, 1);
});

test('quick quotes keep the source, sentences and lists, but skip traps and competing articles', async () => {
  const { model, seen } = scripted();
  const { store, visit } = setup(model);
  const ask = async (q: string) => (await (await visit()).ask(q, null)).messages.at(-1)!;
  assert.match((await ask('Hello')).text, /help/i);
  assert.ok((await ask('ধন্যবাদ')).text);
  const m = await ask('Does glossy show glare?');
  assert.equal(m.sources?.[0].id, 'art_paper');
  assert.match(m.text, /^Glossy/);
  assert.doesNotMatch(m.text, /Matte/);
  assert.match((await ask('What photo size to upload?')).text, /1200[\s\S]*3000/);
  const paper = store.get('articles', 'art_paper')!;
  const body = 'Install drivers:\n1. Open Terminal\n2. Run\n```sh\ninstall drivers\n```';
  store.put('articles', { ...paper, id: 'steps', title: 'Install drivers', body });
  assert.equal((await ask('How to install drivers?')).text, body);
  assert.equal(seen.length, 0);
  store.put('articles', { ...paper, id: 'other' });
  const traps = ['Does glossy show glare?', 'Does it hide fingerprints?', 'ok', 'cool', 'No tracking link?',
    'Can I get a full refund and a tracking link?', 'Can I change my delivery address?', 'Can I talk to someone?'];
  for (const q of traps) await ask(q);
  assert.equal(seen.length, traps.length);
});

test('sure answers teach stems and search hints, feedback and article edits forget them', async () => {
  const answer: [string, Record<string, unknown>] = ['answer', { based_on: 'knowledge', sure: true, text: '5 working days.', article_ids: ['art_refund'] }];
  const { model, seen } = scripted([answer], [answer], [answer], [answer]);
  const { store, visit } = setup(model);
  const ask = async (q = 'Refund turnaround?') => (await visit()).ask(q, null);
  await ask();
  const v = await visit();
  const hit = (await v.ask('Turnaround refunds?', null)).messages.at(-1)!;
  assert.equal(hit.text, '5 working days.');
  assert.equal(seen.length, 1);
  await v.post('helped', { messageId: hit.id, helped: false });
  await ask();
  assert.equal(seen.length, 2);
  await ask('Typical turnaround?');
  assert.match(seen[2].messages.at(-1)!.content, /art_refund/);
  const a = store.get('articles', 'art_refund')!;
  store.put('articles', { ...a, body: 'Refunds take longer.' });
  await ask();
  assert.equal(seen.length, 4);
  store.put('articles', { ...a, live: false });
  await ask();
  assert.doesNotMatch(seen[4].messages.at(-1)!.content, /art_refund/);
});

test('private, uncertain and page-dependent replies do not teach other visitors', async () => {
  const { model, seen } = scripted(...Array.from({ length: 10 }, (_, i) => [
    ['answer', { based_on: 'knowledge', sure: true, text: i === 8 ? 'Gift receipt in 5 working days.' : '5 working days.', article_ids: ['art_refund'] }] as [string, Record<string, unknown>],
  ]));
  const { visit } = setup(model);
  for (const q of ['Refund a@b.com?', 'Refund +880 111 222 333?', 'Refund 123456?', 'Refund key abcdef?']) {
    for (let i = 0; i < 2; i++) await (await visit()).ask(q, null);
  }
  await (await visit()).ask('Refund turnaround?', PAGE);
  await (await visit()).ask('Refund turnaround?', null);
  assert.equal(seen.length, 10);
  const unsure = scripted([['answer', { based_on: 'knowledge', sure: false, text: '5 working days.', article_ids: ['art_refund'] }]]);
  const other = setup(unsure.model);
  for (let i = 0; i < 2; i++) await (await other.visit()).ask('Refund turnaround?', null);
  assert.equal(unsure.seen.length, 2);
});

test('off sends even greetings and clear matches to the model', async (t) => {
  const old = process.env.SUPPORTIUM_QUICK;
  t.after(() => {
    if (old === undefined) delete process.env.SUPPORTIUM_QUICK;
    else process.env.SUPPORTIUM_QUICK = old;
  });
  process.env.SUPPORTIUM_QUICK = 'off';
  const { model, seen } = scripted();
  const { visit } = setup(model);
  for (const q of ['Hello', 'Does glossy show glare?']) await (await visit()).ask(q, null);
  assert.equal(seen.length, 2);
});

test('indexed search uses current metadata and rebuilds after title and body changes', () => {
  const { store } = setup();
  const a = store.get('articles', 'art_refund')!;
  const first = search([a], 'refund')[0];
  const again = search([{ ...a, used: 42 }], 'refund')[0];
  assert.equal(first.score, again.score);
  assert.equal(again.article.used, 42);
  assert.equal(search([{ ...a, title: 'Turnaround' }], 'turnaround').length, 1);
  assert.equal(search([{ ...a, body: 'Card reversal' }], 'reversal')[0].text, 'Card reversal');
  assert.deepEqual(search([{ ...a, live: false }], 'refund'), []);
});

test('a weak passage is left out of the initial prompt and can still be searched', async () => {
  const { model, seen, results } = scripted([['search_knowledge', { query: 'other' }]]);
  const { store, visit } = setup(model);
  const a = store.get('articles', 'art_refund')!;
  store.put('articles', { ...a, id: 'other', title: 'Other', body: 'Refund.' });
  await (await visit()).ask('Refund card wallet printed cancel, please?', null);
  const prompt = seen[0].messages.at(-1)!.content;
  assert.match(prompt, /art_refund/);
  assert.doesNotMatch(prompt, /\[other\]/);
  assert.match(results[0], /\[other\]/);
});

const refundAnswer: [string, Record<string, unknown>] = ['answer', {
  text: 'Refunds go back to the card or wallet within 5 working days.', based_on: 'knowledge', sure: true, article_ids: ['art_refund'],
}];

test('website chats remember grounded replies across pages and answer a plain thanks mid-chat', async () => {
  const { model, seen } = scripted([refundAnswer]);
  const { visit } = setup(model);
  const first = await visit();
  const reply = (await first.ask('Refund turnaround?')).messages.at(-1)!;
  assert.match(seen[0].messages.at(-1)!.content, /<visitor_page>/);
  assert.ok((await first.ask('Thanks!')).messages.at(-1)!.text);
  const next = await visit();
  const hit = (await next.ask('Turnaround refunds?', { ...PAGE, path: '/home' })).messages.at(-1)!;
  assert.equal(hit.text, reply.text);
  assert.equal(hit.sources?.[0].id, 'art_refund');
  assert.equal(seen.length, 1);
});

test('a single extra page detail prevents learning even in a long cited answer', async () => {
  const { model, seen } = scripted([['answer', { ...refundAnswer[1], text: 'Amira, ' + refundAnswer[1].text }]], [refundAnswer]);
  const { visit } = setup(model);
  await (await visit()).ask('Refund turnaround?', { ...PAGE, title: 'Amira' });
  const next = await (await visit()).ask('Refund turnaround?');
  assert.doesNotMatch(next.messages.at(-1)!.text, /Amira/);
  assert.equal(seen.length, 2);
});

test('bot, skill, group and settings writes invalidate learned replies and hints', async () => {
  const { model, seen } = scripted(...Array.from({ length: 7 }, () => [refundAnswer]));
  const { visit, owner } = setup(model);
  const ask = async () => (await visit()).ask('Refund turnaround?');
  await ask();
  const group = { name: 'Orders', memberIds: ['bot_main', 'bot_dak'] };
  let calls = 1;
  const changed = async (method: string, path: string, body?: unknown) => {
    await ask();
    assert.equal(seen.length, calls);
    const result = await owner(method, path, body);
    await ask();
    assert.equal(seen.length, ++calls, path);
    return result;
  };
  await changed('PUT', 'bots/bot_main', { instructions: 'Be brief.' });
  await changed('PUT', 'skills/skl_address', { name: 'Update the delivery address' });
  const created = await changed('POST', 'groups', group);
  await changed('PUT', 'groups/' + created.id, { name: 'New orders' });
  await changed('DELETE', 'groups/' + created.id);
  await changed('PUT', 'settings', { company: 'Another shop', dailyLimit: 300 });
  await owner('PUT', 'bots/bot_main', { instructions: 'Answer clearly.' });
  await (await visit()).ask('Typical turnaround?');
  assert.doesNotMatch(seen.at(-1)!.messages.at(-1)!.content, /art_refund/);
});

test('a configuration change during inference keeps the old reply out of memory', async () => {
  const { model, seen } = scripted([refundAnswer], [refundAnswer]);
  const app = setup({
    async run(request) {
      if (!seen.length) await app.owner('PUT', 'bots/bot_main', { instructions: 'Answer briefly.' });
      return model.run(request);
    },
  });
  for (let i = 0; i < 2; i++) await (await app.visit()).ask('Refund turnaround?');
  assert.equal(seen.length, 2);
});

test('a guide, an offer or a request to look at the page never teaches a shared reply', async () => {
  const guide: [string, Record<string, unknown>] = ['guide', { goal: 'Find it', steps: [{ target: 'e2', say: 'Here.' }] }];
  const { model, seen } = scripted([guide, refundAnswer], [guide, refundAnswer], [['look_at_page', { say: 'May I look?' }]], [refundAnswer]);
  const { visit } = setup(model);
  const q = 'Refund turnaround?';
  assert.ok((await (await visit()).ask(q)).messages.at(-1)!.guide);
  const page = { ...PAGE, items: [{ ...PAGE.items[1], label: 'Delete account', careful: true }] };
  assert.ok((await (await visit()).ask(q, page)).messages.at(-1)!.offer);
  assert.ok((await (await visit()).ask(q)).messages.at(-1)!.look);
  await (await visit()).ask(q);
  assert.equal(seen.length, 4);
});

test('memory accepts a paraphrase at 80 percent coverage but rejects one below it', async () => {
  // Four source stems (refund, card, 5, days) and one new stem (reach).
  for (const [text, calls] of [['Refunds reach your card in 5 days.', 1], ['Refunds reach your card in 5 business days.', 2]] as const) {
    const { model, seen } = scripted([['answer', { ...refundAnswer[1], text }]], [refundAnswer]);
    const { visit } = setup(model);
    await (await visit()).ask('Refund turnaround?');
    const next = await (await visit()).ask('Turnaround refunds?');
    assert.equal(seen.length, calls, text);
    if (calls === 1) assert.equal(next.messages.at(-1)!.text, text);
  }
});

test('memory rejects names, numbers and order IDs from page fields or visitor messages', async () => {
  for (const detail of ['Amira', '37', 'NX37', 'QXZRT']) {
    for (const fromPage of [true, false]) {
      const text = detail + ': ' + refundAnswer[1].text;
      const { model, seen } = scripted([['answer', { ...refundAnswer[1], text }]], [refundAnswer]);
      const { visit } = setup(model);
      const question = fromPage ? 'Refund turnaround?' : 'Refund turnaround ' + detail + '?';
      const page = fromPage ? { ...PAGE, items: [{ ...PAGE.items[0], says: detail.toLowerCase() }] } : PAGE;
      await (await visit()).ask(question, page);
      const next = await (await visit()).ask(question);
      assert.equal(seen.length, 2, question + ' / ' + detail);
      assert.equal(next.messages.at(-1)!.text, refundAnswer[1].text);
    }
  }
});

test('numbers must match whole source values even when absent from the page and question', async () => {
  for (const value of ['7', '5.5', '55', '৭']) {
    const text = 'Refunds usually go back to your card or wallet within ' + value + ' working days.';
    const { model, seen } = scripted([['answer', { ...refundAnswer[1], text }]], [refundAnswer]);
    const { visit } = setup(model);
    for (let i = 0; i < 2; i++) await (await visit()).ask('Refund turnaround?');
    assert.equal(seen.length, 2, value);
  }
});
