// node scripts/bench-answers.ts. Copy this file unchanged to the baseline checkout.
import assert from 'node:assert/strict';
import { createApp, type VisitorConversation } from '../src/core/api.ts';
import type { Model } from '../src/core/model.ts';
import { seed } from '../src/core/seed.ts';
import { MemoryStore } from '../src/core/store.ts';
import { search } from '../src/core/text.ts';

const store = new MemoryStore();
seed(store, new Date().toISOString());
const shop = store.list('articles');
const cases: [string, string, string][] = [
  ['Hello!', '', ''],
  ['ধন্যবাদ', '', ''],
  ['How long does delivery take?', 'delivery', '1 to 3 days'],
  ['Delivery takes how long?', 'delivery', '1 to 3 days'],
  ['How long does delivery take?', 'delivery', '1 to 3 days'],
  ['How do I get a tracking link?', 'delivery', 'by email'],
  ['Do you email a tracking link?', 'delivery', 'by email'],
  ['How many days does post take inside Bangladesh?', 'delivery', '1 to 3 days'],
  ['What photo size to upload?', 'photo', '1200'],
  ['What pixels for an album page?', 'photo', '3000'],
  ['Should I upload the original file?', 'photo', 'original file'],
  ['Can I cancel for a full refund?', 'refund', 'until your order is printed'],
  ['Can I get a full refund?', 'refund', 'until your order is printed'],
  ['How long do refunds take?', 'refund', '5 working days'],
  ['How long do refunds take?', 'refund', '5 working days'],
  ['Does matte hide fingerprints?', 'paper', 'hides fingerprints'],
  ['Does glossy show glare?', 'paper', 'behind glass'],
  ['Does glossy make colours stronger?', 'paper', 'colours stronger'],
  ['Which paper hides fingerprints?', 'paper', 'Matte'],
  ['Which paper hides fingerprints?', 'paper', 'Matte'],
  // Ask again after unrelated turns, with a fresh visitor and page map.
  ['How many days does post take inside Bangladesh?', 'delivery', '1 to 3 days'],
  ['How long do refunds take?', 'refund', '5 working days'],
];
const traps = [
  'What about it?', 'Does that hide fingerprints?', 'Does this show glare?', 'And the tracking link?',
  'How long does delivery take? Can I cancel?', 'Refunds and tracking link?', 'Does glossy show glare and hide fingerprints?',
  'Can you fix my laptop?', 'What is the weather?', 'What is the capital of Peru?',
  'Do you email a tracking invoice?', 'Does matte hide scratches?', 'Can I get a full refund overseas?',
  'Can I cancel after printing?', 'How long does express delivery take?', 'Does glossy not show glare?',
  "Doesn't matte hide fingerprints?", 'No tracking link?', 'ডেলিভারি কত দিনে হবে?', 'এটা কি ফেরত দিতে পারি?',
];

// Short scripted replies keyed by the fact each case checks. None is a passage quote.
const replies: Record<string, string> = {
  '1 to 3 days': 'Allow 1 to 3 days for post inside Bangladesh and 7 to 14 days elsewhere.',
  'by email': 'Your tracking link arrives by email when the parcel leaves.',
  '1200': 'For a sharp 4 × 6 print, use at least 1200 × 1800 pixels.',
  '3000': 'An album page needs at least 3000 pixels on its long side.',
  'original file': 'Yes, upload the original file for a sharp print.',
  'until your order is printed': 'You can claim a full refund by cancelling until your order is printed.',
  '5 working days': 'Refunds usually reach your card or wallet within 5 working days.',
  'hides fingerprints': 'Yes, the soft matte surface hides fingerprints.',
  'behind glass': 'Yes, glossy paper shows glare behind glass.',
  'colours stronger': 'Glossy paper makes colours stronger.',
  'Matte': 'Matte paper has a soft surface that helps hide fingerprints.',
};
const sent = new Set<string>();
const page = {
  title: 'Orders', path: '/orders', headings: ['Your orders'],
  items: [{ ref: 'e1', role: 'link', label: 'Addresses' }, { ref: 'e2', role: 'button', label: 'Gift receipt' }],
};
let withPage = 0;
let memory = 0;
let passages = 0;
let chat = 0;
let current: Model;
const app = createApp({ store, model: () => current });
let calls = 0;
let chars = 0;
let wrong = 0;
for (const [text, source, expected] of [...cases, ...traps.map((q) => [q, '-', ''])]) {
  const before = calls;
  const article = shop.find((a) => a.id === 'art_' + source);
  const modelReply = replies[expected];
  if (article) assert.ok(modelReply?.includes(expected) && !article.body.includes(modelReply));
  current = {
    async run(request) {
      calls++;
      if (request.messages.at(-1)!.content.includes('<visitor_page>')) withPage++;
      const kb = request.messages.at(-1)!.content.match(/<knowledge_base>\n([\s\S]*?)\n<\/knowledge_base>/)![1];
      if (kb.startsWith('[')) chars += kb.length;
      const known = article && kb.includes('[' + article.id + ']');
      if (known) sent.add(modelReply);
      await request.tools.find((t) => t.name === 'answer')!.run(known
        ? { text: modelReply, based_on: 'knowledge', sure: true, article_ids: [article.id] }
        : { text: 'Ask the team.', based_on: 'chat', sure: false });
      return '';
    },
  };
  const start = await app.handle({ method: 'POST', path: '/api/chat', owner: false });
  const { conversation, token } = start.body as { conversation: VisitorConversation; token: string };
  const res = await app.handle({ method: 'POST', path: '/api/chat/' + conversation.id + '/message', token, owner: false, body: { text, page } });
  assert.equal(res.status, 200);
  const m = store.get('conversations', conversation.id)!.messages.at(-1)!;
  if (before === calls) {
    if (m.basis === 'chat') chat++;
    else if (sent.has(m.text)) memory++;
    else passages++;
  }
  if (before === calls && (source === '-' || (source ? m.sources?.[0].id !== article?.id ||
    m.basis !== 'knowledge' || !m.text.includes(expected) : m.basis !== 'chat'))) {
    console.error('Wrong quick answer:', text, m.text);
    wrong++;
  }
}
assert.equal(withPage, calls, 'Every model call should receive a page map');
console.log({ calls, chars, memory, passages, chat, wrong });
for (const size of [10, 200, 2000]) {
  const articles = Array.from({ length: size }, (_, i) => ({ ...shop[i % shop.length], id: String(i) }));
  search(articles, 'warm up');
  const times = cases.slice(2).map(([q]) => {
    const start = performance.now();
    search(articles, q);
    return performance.now() - start;
  }).sort((a, b) => a - b);
  console.log(size, 'articles, median ms/search', ((times[times.length / 2 - 1] + times[times.length / 2]) / 2).toFixed(3));
}
assert.equal(wrong, 0);
