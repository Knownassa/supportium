// What the cursor never points at, and what a bot says when it is not certain.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp, type VisitorConversation } from '../src/core/api.ts';
import { risky, upTo } from '../src/core/careful.ts';
import { STOP, type Model, type ModelRequest } from '../src/core/model.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';

const ITEMS = [
  { ref: 'e1', role: 'button', label: 'Settings', menu: true },
  { ref: 'e2', role: 'button', label: 'Delete account' },
  { ref: 'e3', role: 'button', label: 'Launch now', careful: true },
  { ref: 'e4', role: 'button', label: 'Gift receipt' },
];
type Move = [string, Record<string, unknown>];
/** A model that makes the moves it was given, and writes down what it was told. */
const setup = (...turns: Move[][]) => {
  const seen: ModelRequest[] = [];
  const told: string[] = [];
  const model: Model = {
    run: async (r) => {
      seen.push(r);
      for (const [name, input] of turns.shift() ?? []) {
        const said = await r.tools.find((t) => t.name === name)!.run(input);
        if (said === STOP) return '';
        told.push(String(said));
      }
      return '';
    },
  };
  const store = new MemoryStore();
  seed(store, new Date().toISOString());
  const app = createApp({ store, model: () => (seen.length || turns.length ? model : null) });
  const visit = async () => {
    const r = (await app.handle({ method: 'POST', path: '/api/chat', body: { door: 'main' }, owner: false })).body as any;
    const post = async (what: string, body: unknown = {}) => (await app.handle({ method: 'POST', path: `/api/chat/${r.conversation.id}/${what}`, body, owner: false, token: r.token })).body as VisitorConversation;
    return { post, ask: async (text: string, items: object[] = ITEMS) => (await post('message', { text, page: { title: 'Shop', path: '/', headings: ['Account'], items } })).messages.at(-1)! };
  };
  return { store, seen, told, visit };
};

test('names that delete or cancel are known, and names that only talk about it are not', () => {
  for (const l of ['Delete account', 'Cancel', 'Cancel order', 'Yes, delete it', 'Remove account', 'Close my account', 'Reset all settings', 'Unsubscribe', 'Clear cart', 'End subscription', 'Empty trash', 'Delete this project and everything in it now',
    'I understand this permanently removes my data', 'বাতিল করুন', 'মুছে ফেলুন', 'অ্যাকাউন্ট বন্ধ করুন', 'Eliminar cuenta', 'Supprimer', 'Konto löschen', 'アカウントを削除', '刪除', 'Hesabı sil', 'हटाएं'])
    assert.equal(risky(l), true, l);
  for (const l of ['Reset password', 'Save address', 'Cancellation policy', 'Cancel anytime', 'How do I cancel my order?', 'Orders', 'Remove from wishlist', 'Close', 'Close menu', 'Track parcel', 'Refund policy', 'Request a refund', 'Keep my plan', 'Undo delete',
    'Leave a review', 'Unsubscribe from the newsletter', 'Deleted items', 'Clear filters', 'Orders: track, change or cancel an order', 'ঠিকানা সেভ করুন', ''])
    assert.equal(risky(l), false, l);
});

test('without a model: a delete button is named in words, never pointed at, and a person is one press away', async () => {
  const { visit } = setup();
  const v = await visit();
  const m = await v.ask('delete account');
  assert.equal(m.guide, undefined);
  assert.deepEqual(m.offer, { why: 'careful', thing: 'Delete account' });
  assert.match(m.text, /“Delete account” on this page.*cannot always be undone/);
  assert.equal((await v.ask('launch now')).offer?.thing, 'Launch now', 'the website can mark a button itself');
  assert.equal((await v.ask('gift receipt')).guide?.steps.length, 1, 'everything else is still shown');
  assert.doesNotMatch(JSON.stringify((await v.ask('Show me around')).guide), /Delete account|Launch now/);
  assert.equal((await v.post('person')).messages.at(-1)!.ticket, 'asking');
});

test('with a model: the guide is refused, whatever the model wants', async () => {
  const { visit, seen, told } = setup([
    ['guide', { goal: 'Delete it', sure: true, steps: [{ target: 'e1', say: 'Open it.' }, { target: 'e2', say: 'Press here.' }], reply: 'Follow me.' }],
    ['answer', { text: 'That removes everything you saved here.', based_on: 'page', sure: true }],
  ]);
  const m = await (await visit()).ask('how do I delete my account?');
  assert.match(seen[0].messages.at(-1)!.content, /\[e2\] button: Delete account \(careful/);
  assert.match(seen[0].messages.at(-1)!.content, /\[e3\] button: Launch now \(careful/);
  assert.match(told[0], /“Delete account” deletes or cancels something/);
  assert.equal(m.guide, undefined);
  assert.deepEqual(m.offer, { why: 'careful', thing: 'Delete account' });
});

test('an owner’s own path stops before the press that cancels', async () => {
  const { visit, store } = setup();
  const say = 'Here.';
  assert.deepEqual(upTo([{ target: 'Orders', say }, { target: 'Cancel order', say }, { target: 'Yes', say }]), { steps: [{ target: 'Orders', say }], stop: 'Cancel order' });
  store.put('skills', { id: 'skl_end', name: 'Stop the membership', when: 'Someone wants to stop the membership', steps: '', walkthrough: [{ target: 'Settings', say }, { target: 'Cancel membership', say }], form: [], action: null, on: true, createdAt: '', updatedAt: '' });
  const m = await (await visit()).ask('Stop the membership');
  assert.deepEqual(m.guide?.steps.map((s) => s.target), ['Settings']);
  assert.equal(m.offer?.thing, 'Cancel membership');
});

test('a bot that is not certain says so, does not point, and the owner hears what was missing', async () => {
  const { visit, store, told } = setup(
    [['guide', { goal: 'Find it', sure: false, steps: [{ target: 'e4', say: 'Maybe here.' }], reply: 'Perhaps this.' }], ['answer', { text: 'I am not certain, but it may be under Settings.', based_on: 'page', sure: false }]],
    [['answer', { text: 'You can pay in four parts.', based_on: 'knowledge', article_ids: ['art_made_up'], sure: true }]],
    [['answer', { text: 'Which order do you mean?', based_on: 'chat', sure: false }]],
    [['answer', { text: 'Two days, then the post.', based_on: 'knowledge', article_ids: ['art_delivery'], sure: false }]],
  );
  const v = await visit();
  const m = await v.ask('Where do I put my gift message?');
  assert.match(told[0], /Do not point on a guess/);
  assert.equal(m.guide, undefined);
  assert.deepEqual(m.offer, { why: 'unsure' });
  assert.deepEqual((await v.ask('Can I pay in instalments?')).offer, { why: 'unsure' }, 'an article that does not exist proves nothing');
  assert.equal((await v.ask('Where is it?')).offer, undefined, 'a question back is no answer');
  assert.equal((await v.ask('How long does delivery take?')).offer?.why, 'unsure');
  const gap = store.list('suggestions').find((s) => s.question === 'How long does delivery take?')!;
  assert.deepEqual([gap.kind, gap.basis], ['gap', 'knowledge']);
});

test('without a model: an article that only comes close is called that', async () => {
  const { visit } = setup();
  const v = await visit();
  const m = await v.ask('What sizes are frames?');
  assert.match(m.text, /^I am not certain/);
  assert.equal(m.offer?.why, 'unsure');
  const sure = await v.ask('How long does delivery take?');
  assert.equal(sure.offer, undefined);
  assert.doesNotMatch(sure.text, /certain/);
});
