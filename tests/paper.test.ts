import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Piece } from '../src/core/office.ts';
import { asMany, asOne, fromPages, toParts, wantsMany, type Ink } from '../src/core/paper.ts';

/** One line of a page. Letters are half as wide as they are high. */
const line = (text: string, y: number, { size = 10, x = 50 } = {}): Ink => ({ text, x, y, size, width: text.length * size * 0.5 });
const LONG = 'Prints leave our lab in two working days and albums take four, because each one is made by hand and has to';

test('a PDF becomes headings, whole paragraphs, lists and tables', () => {
  const page = (n: number, ...more: Ink[]): Ink[] => [line('Nouka Prints handbook', 800, { size: 8 }), ...more, line(`Page ${n} of 3`, 20, { size: 8 })];
  const parts = toParts('handbook', fromPages([
    page(1, line('Delivery', 740, { size: 18 }), line(LONG, 710), line('dry for a night. The post takes over from there.', 697), line('Inside Bangla-', 660, { size: 14 }), line('desh', 643, { size: 14 }),
      line('•', 620), line('Dhaka, next day', 620, { x: 62 }), line('\uf0b7 Sylhet, three days', 606)),
    page(2, line('Prices', 740, { size: 18 }), line('Size', 710), line('Paper', 710, { x: 200 }), line('Price', 710, { x: 350 }), line('4 x 6', 695), line('Matte', 695, { x: 200 }), line('25 taka', 695, { x: 350 }), line('8 x 10', 680), line('Glossy', 680, { x: 200 }), line('120 taka', 680, { x: 350 })),
    page(3, line('Contact', 740, { size: 18 }), line('Write to us at any time.', 710), line('We answer from Sunday to Thursday.', 690), line('Come by too.', 670), line('Ask for Rupa.', 650)),
  ]));
  assert.deepEqual(parts, [
    { title: 'Delivery', body: `${LONG} dry for a night. The post takes over from there.` },
    { title: 'Inside Bangladesh', body: '- Dhaka, next day\n- Sylhet, three days' },
    { title: 'Prices', body: '- Size: 4 x 6, Paper: Matte, Price: 25 taka\n- Size: 8 x 10, Paper: Glossy, Price: 120 taka' },
    { title: 'Contact', body: 'Write to us at any time.\n\nWe answer from Sunday to Thursday.\n\nCome by too.\n\nAsk for Rupa.' },
  ]);
});

test('Office files are cut at their headings, and rows say what their cells are', () => {
  const pieces: Piece[] = [
    { t: 'text', v: 'Before anything else.' }, { t: 'head', v: 'Returns' }, { t: 'head', v: 'Broken frames' }, { t: 'text', v: '# not a heading' }, { t: 'item', v: 'Send a photo' }, { t: 'item', v: 'Wait a day' },
    { t: 'part', v: 'Sheet1' }, { t: 'table', rows: [['Size', 'Price'], ['A4', '80'], ['A3', '']] }, { t: 'part', v: 'Slide 2' }, { t: 'text', v: 'No words on this slide.' },
  ];
  const parts = toParts('Rules', pieces);
  assert.deepEqual(parts, [
    { title: 'Rules', body: 'Before anything else.' }, { title: 'Returns: Broken frames', body: '\\# not a heading\n\n- Send a photo\n- Wait a day' }, { title: 'Rules', body: '- Size: A4, Price: 80\n- Size: A3' },
  ]);
  assert.equal(wantsMany(parts), false);
  assert.deepEqual(asOne('Rules', parts).map((p) => p.title), ['Rules']);
  assert.match(asOne('Rules', parts)[0].body, /^Before anything else\.\n\n## Returns: Broken frames\n\n/);
  assert.deepEqual(asMany('Rules', parts).map((p) => p.title), ['Rules', 'Returns: Broken frames', 'Rules (2)']);
});

test('nothing gets lost in a very long document, and no article is too long', () => {
  const many = Array.from({ length: 200 }, (_, i) => ({ title: `Part ${i}`, body: `word${i} ` + 'x '.repeat(200) }));
  const out = asMany('Book', many);
  assert.ok(out.length <= 60);
  for (let i = 0; i < 200; i++) assert.ok(out.some((p) => p.body.includes(`word${i} `)), String(i));
  const long = asOne('Book', [{ title: 'Book', body: Array.from({ length: 9000 }, (_, i) => `Line number ${i}.`).join('\n\n') }]);
  assert.ok(long.length > 1 && long.every((p) => p.body.length <= 60_000));
  assert.deepEqual([long[0].title, long[1].title], ['Book', 'Book (2)']);
  assert.equal(long.flatMap((p) => p.body.match(/Line number/g)!).length, 9000);
});
