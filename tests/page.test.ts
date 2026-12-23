// Runs the built demo in a simulated page: the chat, the second cursor, the
// dashboard, and the loop from a solved question to an approved article.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';

const errors: string[] = [];
let dom: JSDOM;
let d: Document;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const text = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
const until = async <T>(what: string, look: () => T | null | undefined | false) => {
  for (let i = 0; i < 100; i++) {
    const found = look();
    if (found) return found;
    await wait(50);
  }
  throw new Error(`Never saw: ${what}`);
};
const chat = () => d.querySelector('supportium-chat')!.shadowRoot!;
const button = (root: ParentNode, label: string) => [...root.querySelectorAll('button')].find((b) => text(b).startsWith(label));
const press = async (root: () => ParentNode, label: string) => {
  const b = await until(`the button “${label}”`, () => button(root(), label));
  b.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, composed: true }));
};
const ask = async (words: string) => {
  await until('an open chat', () => !chat().querySelector<HTMLElement>('.panel')!.hidden);
  const count = chat().querySelectorAll('.m:not(.mine)').length;
  const box = chat().querySelector('textarea')!;
  box.value = words;
  box.dispatchEvent(new dom.window.Event('input'));
  chat().querySelector('form.bar')!.dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  await until(`an answer to “${words}”`, () => !chat().querySelector('.think') && chat().querySelectorAll('.m:not(.mine)').length > count);
  return text([...chat().querySelectorAll('.m:not(.mine)')].at(-1));
};
const comment = (words: string) => until(`the comment “${words}”`, () => text(chat().querySelector('.note.in')).includes(words));
const shop = () => d.querySelector('.shoppage')!;
const desk = () => d.querySelector('.desk')!;

before(async () => {
  const log = new VirtualConsole();
  log.on('jsdomError', (e) => errors.push(e.message));
  log.on('error', (...a) => errors.push(a.join(' ')));
  dom = new JSDOM(readFileSync('dist-demo/index.html', 'utf8'), {
    runScripts: 'dangerously',
    url: 'https://demo.example/',
    pretendToBeVisual: true,
    virtualConsole: log,
    beforeParse(w) {
      // What a simulated page has no layout for.
      Object.assign(w, { structuredClone, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
      Object.defineProperty(w, 'crypto', { value: crypto });
      w.Element.prototype.scrollIntoView = () => {};
      w.Element.prototype.scrollTo = () => {};
      const box = { x: 100, y: 200, left: 100, top: 200, right: 220, bottom: 240, width: 120, height: 40 };
      w.Element.prototype.getBoundingClientRect = () => ({ ...box, toJSON: () => box });
    },
  });
  d = dom.window.document;
  await until('the chat', () => d.querySelector('supportium-chat'));
});
after(() => dom.window.close());

test('answers from the knowledge base and names the article', async () => {
  assert.match(await ask('How long does delivery take?'), /2 working days/);
  assert.match(text([...chat().querySelectorAll('.src')].at(-1)), /How long delivery takes/);
});

test('the second cursor walks the visitor through, and only the visitor presses', async () => {
  await ask('I want to change my delivery address');
  await comment('Press Addresses');
  await press(shop, 'Addresses');
  await comment('change the street');
  await press(shop, 'Edit home address');
  await comment('Check it once more');
  assert.doesNotMatch(text(shop()), /Address saved/);
  await press(shop, 'Save address');
  await until('the saved address', () => /Address saved/.test(text(shop())));
});

test('a question solved from the page becomes an article once the owner approves it', async () => {
  await press(shop, 'Orders');
  assert.match(await ask('Where is the gift receipt?'), /right here on this page/);
  await comment('Gift receipt');
  await press(() => chat().querySelector('.note')!, 'Done');
  await press(() => d.querySelector('.strip')!, 'Your dashboard');
  await press(desk, 'Learning');
  const draft = await until('the draft', () => [...desk().querySelectorAll('.draft')].find((x) => text(x).includes('gift receipt')));
  await press(() => draft, 'Add to knowledge base');
  await until('the notice', () => /Added to your knowledge base/.test(text(d.querySelector('.toast'))));
  await press(() => d.querySelector('.strip')!, 'Customer');
  assert.match(await ask('Where is the gift receipt?'), /Open Your orders/);
  assert.match(text([...chat().querySelectorAll('.src')].at(-1)), /gift receipt/);
});

test('an unknown question is admitted, and every dashboard page opens', async () => {
  assert.match(await ask('Do you print on wood?'), /do not have an answer/);
  await press(() => d.querySelector('.strip')!, 'Your dashboard');
  for (const [name, seen] of [['Home', /need/], ['Inbox', /Visitor/], ['Learning', /wood/], ['Knowledge', /Matte or glossy/], ['Bots', /Hishab/], ['Skills', /free reprint/], ['Settings', /AI model/]] as const) {
    await press(() => desk().querySelector('nav')!, name);
    await until(`the ${name} page`, () => seen.test(text(desk().querySelector('main'))));
  }
  assert.deepEqual(errors, []);
});
