// Runs the built website in a simulated page: the landing page and its bot, the example
// shop, the second cursor, the dashboard, and the loop from a solved question to an
// approved article.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';

const errors: string[] = [];
let dom: JSDOM;
let d: Document;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const text = (e: Element | ShadowRoot | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
const until = async <T>(what: string, look: () => T | null | undefined | false) => {
  for (let i = 0; i < 100; i++) {
    const found = look();
    if (found) return found;
    await wait(50);
  }
  throw new Error(`Never saw: ${what}`);
};
const at = () => d.documentElement.dataset.view;
const chat = () => d.querySelector(at() === 'home' ? '#landing supportium-chat' : '#app supportium-chat')!.shadowRoot!;
const visit = async (where: 'home' | 'shop' | 'demo' | 'start') => {
  dom.window.location.hash = where === 'home' ? '' : where;
  await until(`the ${where} page`, () => at() === where);
};
const button = (root: ParentNode, label: string) => [...root.querySelectorAll('button')].find((b) => text(b).startsWith(label));
const press = async (root: () => ParentNode, label: string) => {
  const b = await until(`the button “${label}”`, () => button(root(), label));
  b.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, composed: true }));
};
const ask = async (words: string) => {
  await until('an open chat', () => !chat().querySelector<HTMLElement>('.panel')!.hidden);
  const count = chat().querySelectorAll('.m:not(.mine,.draft)').length;
  const box = chat().querySelector('textarea')!;
  box.value = words;
  box.dispatchEvent(new dom.window.Event('input'));
  chat().querySelector('form.bar')!.dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  await until(`an answer to “${words}”`, () => {
    // While it is being written, the question stands above it.
    if (chat().querySelector('.m.draft')) {
      assert.ok(text([...chat().querySelectorAll('.m.mine')].at(-1)).includes(words.trim()), 'the question left the chat');
      assert.equal(chat().querySelector('.quick'), null);
    }
    return !chat().querySelector('.think') && chat().querySelectorAll('.m:not(.mine,.draft)').length > count;
  });
  return text([...chat().querySelectorAll('.m:not(.mine,.draft) .b')].at(-1));
};
const comment = (words: string) => until(`the comment “${words}”`, () => text(chat().querySelector('.note.in')).includes(words));
const shop = () => d.querySelector('.shoppage')!;
const desk = () => d.querySelector('.desk')!;

/** What GitHub says, by path. A path that is missing here is refused, as it is for an address that asked too often. */
type Said = Record<string, object>;
const REFUSES: Said = {};
const TALKS: Said = { '': { stargazers_count: 1234 }, '/releases/latest': { name: 'Supportium 9.9, <b>the next one</b>', tag_name: 'v9.9.0' } };
const open = (github: Said, version?: string, kept: Record<string, object> = {}) => {
  const log = new VirtualConsole();
  log.on('jsdomError', (e) => errors.push(e.message));
  log.on('error', (...a) => errors.push(a.join(' ')));
  return new JSDOM(readFileSync('dist-site/index.html', 'utf8'), {
    runScripts: 'dangerously',
    url: 'https://demo.example/',
    pretendToBeVisual: true,
    virtualConsole: log,
    beforeParse(w) {
      // What a simulated page has no layout for.
      Object.assign(w, { structuredClone, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
      Object.defineProperty(w, 'crypto', { value: crypto });
      let urls = 0;
      Object.assign(w.URL, { createObjectURL: () => `blob:https://demo.example/${++urls}`, revokeObjectURL: () => {} });
      // Newer browsers answer with a promise here.
      Object.assign(w.Element.prototype, { scrollIntoView: () => Promise.resolve(), scrollTo: () => Promise.resolve() });
      Object.assign(w.Element.prototype, { checkVisibility(this: Element): boolean { const up = this.parentElement ?? (this.getRootNode() as ShadowRoot).host; return !this.hasAttribute('hidden') && (!up || up.checkVisibility()); } });
      w.scrollTo = () => {};
      for (const [key, n] of Object.entries(kept)) w.localStorage.setItem(`supportium:${key}`, JSON.stringify(n));
      // Stands in for GitHub, which the page asks for the number of stars and the newest release.
      Object.assign(w, { fetch: async (url: string) => {
        const said = url === 'https://raw.githubusercontent.com/Knownassa/supportium/main/package.json' ? version && { version }
          : github[url.replace('https://api.github.com/repos/Knownassa/supportium', '')];
        return { ok: !!said, json: async () => said };
      } });
      const box = { x: 100, y: 200, left: 100, top: 200, right: 220, bottom: 240, width: 120, height: 40 };
      w.Element.prototype.getBoundingClientRect = () => ({ ...box, toJSON: () => box });
    },
  });
};

before(async () => {
  dom = open(TALKS, '9.9.0');
  d = dom.window.document;
  await until('the chat', () => d.querySelector('#landing supportium-chat'));
});
after(() => dom.window.close());

test('the website names the version it belongs to', () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.match(text(d.querySelector('#landing footer')), new RegExp(`Supportium ${version.replace(/\.0$/, '').replaceAll('.', '\\.')},`));
});

test('the landing page shares no class names with the shop or the dashboard', () => {
  const names = (css: string) => new Set([...css.replace(/\{[^{}]*\}/g, '{}').matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1]));
  const others = names(['src/dashboard/styles.css', 'src/site/site.css', 'src/site/shop.ts'].map((f) => readFileSync(f, 'utf8')).join('\n'));
  // The face is one drawing, used everywhere.
  assert.deepEqual([...names(readFileSync('src/site/landing.css', 'utf8'))].filter((n) => others.has(n) && n !== 'face' && n !== 'eyes'), []);
});

test('the top of the landing page links to the code and counts its stars', async () => {
  const star = d.querySelector<HTMLAnchorElement>('#landing header .l-star')!;
  assert.equal(star.href, 'https://github.com/Knownassa/supportium');
  await until('the number of stars', () => text(star.querySelector('b:not([hidden])')) === '1.2K');
});

test('GitHub and Product Hunt open in a new tab, and the rest of the page stays in this one', () => {
  const links = [...d.querySelectorAll<HTMLAnchorElement>('#landing a')];
  const away = links.filter((a) => /^https:\/\/(github|www\.producthunt)\.com\//.test(a.href));
  assert.ok(away.length >= 6);
  for (const a of away) assert.deepEqual([a.target, a.rel], ['_blank', 'noopener'], a.href);
  assert.deepEqual(links.filter((a) => !away.includes(a) && a.target), []);
});

test('the first screen names the newest release by itself, and has both badges', async () => {
  const hero = d.querySelector('#landing .hero')!;
  await until('the title of the release', () => text(hero.querySelector('.l-new')) === 'NewSupportium 9.9, <b>the next one</b>');
  const [hunt, hub] = [...hero.querySelectorAll<HTMLAnchorElement>('.l-badges a')];
  assert.equal(hunt.href, 'https://www.producthunt.com/products/supportium');
  assert.equal(hub.href, 'https://github.com/Knownassa/supportium');
  await until('the stars on the badge', () => text(hub.querySelector('b:not([hidden])')) === '1.2K');
});

test('the newest version shows even when GitHub refuses to answer', async () => {
  const mine = JSON.parse(readFileSync('package.json', 'utf8')).version.replace(/\.0$/, '');
  const news = async (...how: Parameters<typeof open>) => {
    const page = open(...how);
    const tag = () => text(page.window.document.querySelector('.l-new span'));
    await until('the bot', () => page.window.document.querySelector('#landing supportium-chat'));
    await wait(50);
    page.window.close();
    return tag();
  };
  const old = { n: { title: 'Supportium V1.7.0 release', version: '1.7' }, at: Date.now() };
  const right = { n: { title: 'Supportium v9.9.0 Release', version: '9.9' }, at: Date.now() - 1e9 };
  // Kept from the version before, however fresh: never shown again.
  assert.equal(await news(REFUSES, '9.9.0', { newest: old, release: { n: 'Supportium V1.7.0 release', at: Date.now() } }), 'Supportium 9.9 is out');
  assert.equal(await news(TALKS, '9.9.0', { newest: old }), 'Supportium 9.9, <b>the next one</b>');
  // Kept from this version: still right, however old.
  assert.equal(await news(REFUSES, '9.9.0', { newest: right }), 'Supportium v9.9.0 Release');
  assert.equal(await news(REFUSES, '9.9.1'), 'Supportium 9.9.1 is out');
  // Nothing answers at all.
  assert.equal(await news(REFUSES), `Supportium ${mine} is out`);
});

test('the landing page has a bot of its own, and it shows people around', async () => {
  assert.match(text(d.querySelector('h1')), /points at the answer/);
  await press(() => d.querySelector('.hero')!, 'Show me around');
  await comment('Start here');
  for (const words of ['opens every chat and brings in the others', 'come with every bot', 'whole example shop', 'run it yourself']) {
    await press(() => chat().querySelector('.note')!, 'Next');
    await comment(words);
  }
  await press(() => chat().querySelector('.note')!, 'Done');
  await press(() => d.querySelector('.b-try')!, 'What is missing?');
  await comment('still empty');
  assert.match(text(chat().querySelector('.note.in .count')), /1 of 3/);
  chat().querySelector<HTMLButtonElement>('.note .x')!.click();
  chat().querySelector<HTMLButtonElement>('.launch')!.click();
  assert.match(await ask('What does it cost?'), /free/);
  assert.match(await ask('Do I need an AI key?'), /^No/);
  assert.match(await ask('What can you see on my page?'), /never sees what someone typed/);
  await press(() => d.querySelector('.asks')!, 'I need the invoice');
  assert.match(text(d.querySelector('.reply')), /^Hishab/);
});

test('answers from the knowledge base and names the article', async () => {
  await visit('shop');
  await until('the shop chat', () => d.querySelector('#app supportium-chat'));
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

test('the cursor stays away from what deletes or cancels, also when the page changes under it', async () => {
  chat().querySelector<HTMLButtonElement>('.note .x')?.click();
  await press(shop, 'Orders');
  await until('an open chat', () => { chat().querySelector<HTMLButtonElement>('.launch')!.click(); return !chat().querySelector<HTMLElement>('.panel')!.hidden; });
  await ask('Cancel order');
  const offer = () => chat().querySelector('.after:last-of-type .offer, .after .offer');
  assert.match(text(await until('the offer of a person', offer)), /away from “Cancel order”/);
  assert.ok(button(offer()!.parentElement!, 'Talk to a person'));
  assert.ok(chat().querySelector('.guide')!.hasAttribute('hidden'), 'nothing is pointed at');
  await ask('Where is the gift receipt?');
  await comment('Gift receipt');
  const receipt = button(shop(), 'Gift receipt')!;
  receipt.textContent = 'Delete receipt';
  await comment('“Delete receipt” deletes or cancels something, so I stop here');
  assert.equal(button(chat().querySelector('.note')!, 'Done'), undefined);
  receipt.textContent = 'Gift receipt';
  await press(() => chat().querySelector('.note')!, 'Talk to a person');
  await until('the ticket', () => !chat().querySelector<HTMLElement>('.panel')!.hidden && chat().querySelector('form.ticket'));
  chat().querySelector<HTMLButtonElement>('.top [aria-label="Start a new chat"]')!.click();
  await until('a new chat', () => !chat().querySelector('.m'));
});

test('a question solved from the page becomes an article once the owner approves it', async () => {
  await press(shop, 'Orders');
  assert.match(await ask('Where is the gift receipt?'), /right here on this page/);
  await comment('Gift receipt');
  await press(() => chat().querySelector('.note')!, 'Done');
  // It worked: the chat comes back, and emoji fly after that one press. Pressing the big one makes them fly again.
  await until('the emoji', () => chat().querySelectorAll('.sky i').length === 28);
  const again = await until('the words after it', () => chat().querySelector<HTMLButtonElement>('.line.glad .again'));
  assert.match(text(chat().querySelector('.line.glad')), /Glad that worked!/);
  assert.equal(chat().querySelector('.think'), null);
  again.click();
  assert.equal(chat().querySelectorAll('.sky').length, 2);
  assert.doesNotMatch(text(chat().querySelector('.panel')), /knowledge base/i);
  await visit('demo');
  const draft = await until('the draft', () => [...desk().querySelectorAll('.draft')].find((x) => x.querySelector('input')!.value.includes('gift receipt')));
  assert.match(text(draft.closest('.said')), /A visitor pressed Done/);
  // The same draft stands in the chat it came from.
  await press(() => draft, 'See the chat');
  const there = await until('the draft in the chat', () => [...desk().querySelectorAll('.draft')].find((x) => x.querySelector('input')!.value.includes('gift receipt') && !button(x, 'See the chat')));
  await press(() => there, 'Add to knowledge base');
  await until('the notice', () => /Added to your knowledge base/.test(text(d.querySelector('.toast'))));
  await visit('shop');
  assert.match(await ask('Where is the gift receipt?'), /Open Your orders/);
  assert.match(text([...chat().querySelectorAll('.src')].at(-1)), /gift receipt/);
});

const fill = (el: HTMLInputElement, value: string) => {
  el.value = value;
  el.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  el.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
};
const note = () => text(chat().querySelector('.note.in'));

test('a tour of the page is made on the spot, in the shop’s own words', async () => {
  await ask('Show me around');
  await comment('Every order you placed');
  await press(() => chat().querySelector('.note')!, 'Next');
  await comment('Your photos live here');
  chat().querySelector<HTMLButtonElement>('.note .x')!.click();
});

test('a guide ends by itself when the site leaves the page it guides on', async () => {
  chat().querySelector<HTMLButtonElement>('.launch')!.click();
  await ask('Show me around');
  await comment('Every order you placed');
  const shopChat = chat();
  await visit('demo');
  await until('the end of the guide', () => shopChat.querySelector('.guide')?.hasAttribute('hidden'));
  assert.equal(d.documentElement.getAttribute('style'), null, 'the page is out of the frame');
  await visit('shop');
});

test('someone whose form is refused twice is offered help, and the cursor goes from gap to gap', async () => {
  chat().querySelector<HTMLButtonElement>('.top .tool:last-child')?.click();
  await press(shop, 'Addresses');
  await press(shop, 'Add another address');
  const who = await until('the form', () => shop().querySelector<HTMLInputElement>('input[name=who]'));
  who.value = 'Secret Person';
  await press(shop, 'Add address');
  assert.equal(chat().querySelector('.tip'), null, 'once can be a slip');
  await wait(450);
  await press(shop, 'Add address');
  assert.match(text(await until('the offer', () => chat().querySelector('.tip'))), /did not go through/);
  await press(() => chat().querySelector('.tip')!, 'Show me');
  await until('the first gap', () => /still empty/.test(note()) && /1 of 3/.test(note())).catch((e) => { throw new Error(`${e.message}: ${note()} / ${text([...chat().querySelectorAll('.m')].at(-1))}`); });
  assert.doesNotMatch(chat().innerHTML, /Secret Person/, 'what was typed stays out of the chat');
  fill(shop().querySelector('input[name=street]')!, '9 River Lane');
  await until('the second gap', () => /2 of 3/.test(note()));
  fill(shop().querySelector('input[name=city]')!, 'Khulna');
  await until('the third gap', () => /3 of 3/.test(note()));
  fill(shop().querySelector('input[name=email]')!, 'gift@example.com');
  await press(shop, 'Add address');
  await until('the new address', () => /9 River Lane/.test(text(shop())));
});

test('the owner records a path by walking it, and the bot walks it for the next visitor', async () => {
  await visit('demo');
  await press(() => desk().querySelector('.roster')!, 'Skills');
  await press(() => desk().querySelector('.list')!, 'Skill');
  await press(() => desk().querySelector('.starts')!, 'Change a password');
  const name = desk().querySelector<HTMLInputElement>('.form input')!;
  Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(name, 'Download an invoice');
  name.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  await press(desk, 'Save');
  await press(desk, 'Record it on the example shop');
  await until('the shop', () => at() === 'shop');
  const rec = () => chat().querySelector('.rec')!;
  await until('the recorder', rec);
  await press(shop, 'Payments');
  await press(shop, 'Download invoice');
  assert.equal(rec().querySelectorAll('li').length, 2);
  await press(rec, 'Next');
  rec().querySelectorAll('textarea')[1].value = 'This saves the PDF.';
  rec().querySelectorAll('textarea')[1].dispatchEvent(new dom.window.Event('input'));
  await press(rec, 'Save');
  await until('the end', () => /Saved to the skill/.test(text(rec())));
  await press(rec, 'Close');
  await press(shop, 'Orders');
  chat().querySelector<HTMLButtonElement>('.launch')!.click();
  await ask('Download an invoice');
  await comment('Press “Payments”');
  await press(shop, 'Payments');
  await comment('This saves the PDF');
  chat().querySelector<HTMLButtonElement>('.note .x')!.click();
});

const type = async (words: string) => {
  const box = await until('a place to write', () => desk().querySelector<HTMLTextAreaElement>('.compose textarea'));
  const heard = desk().querySelectorAll('.said').length;
  // React only notices a value set the way the browser sets it.
  Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!.call(box, words);
  box.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  await until('Send to be ready', () => !desk().querySelector<HTMLButtonElement>('.sendit')!.disabled);
  desk().querySelector<HTMLButtonElement>('.sendit')!.click();
  await until(`an answer to “${words}”`, () => !desk().querySelector('.thinking') && desk().querySelectorAll('.said').length > heard);
  return text([...desk().querySelectorAll('.said')].at(-1));
};

test('the brief for a waiting visitor, then every other page from there', async () => {
  await visit('demo');
  await press(() => desk().querySelector('.tabs')!, 'Visitors');
  await press(() => desk().querySelector('.lines')!, 'Visitor');
  await until('the brief', () => /Before you answer.*They asked/.test(text(desk().querySelector('main'))));
  for (const [name, seen] of [['Skills', /Built in/], ['Settings', /old chats.*What every bot should know/], ['Knowledge', /Matte/]] as const) {
    await press(() => desk().querySelector('.rfoot')!, name);
    await until(`the ${name} page`, () => seen.test(text(d.querySelector('.desk main'))));
  }
  await press(() => desk().querySelector('.tabs')!, 'Bots');
});

test('an article and a skill open beside their list, which keeps its place', async () => {
  await visit('demo');
  for (const [page, row] of [['Knowledge', 'Matte or glossy'], ['Skills', 'Ask for a free reprint']] as const) {
    await press(() => desk().querySelector('.rfoot')!, page);
    const panes = () => desk().querySelector('.panes');
    const look = () => { const s = dom.window.getComputedStyle(panes()!); return [s.display, s.alignItems, s.padding, s.borderRadius].join(); };
    await until(`the ${page} list`, () => text(panes()).includes(row));
    const closed = look();
    await press(() => panes()!, row);
    await until(`“${row}” open`, () => panes()!.querySelector('.editor textarea, .editor input'));
    assert.equal(look(), closed);
  }
  await press(() => desk().querySelector('.tabs')!, 'Bots');
});

test('an old link to the dashboard opens the demo', async () => {
  await visit('home');
  dom.window.location.hash = 'dashboard';
  await until('the demo', () => at() === 'demo');
  assert.equal(dom.window.location.hash, '#demo');
});

test('the owner asks a bot, teaches it the answer, and it knows', async () => {
  await visit('demo');
  await press(() => desk().querySelector('.roster')!, 'Dak');
  assert.match(await type('Can I collect my order at the shop?'), /do not have an answer/);
  await press(desk, 'Teach the answer');
  assert.match(await type('Yes, at 14 Lake Road from Sunday to Thursday.'), /Got it/);
  assert.match(await type('Can I collect my order at the shop?'), /14 Lake Road/);
});

test('an unknown question is admitted, and every dashboard page opens', async () => {
  await visit('shop');
  chat().querySelector<HTMLButtonElement>('.launch')!.click();
  assert.match(await ask('Do you print on wood?'), /do not have an answer/);
  await visit('demo');
  const main = () => text(desk().querySelector('main'));
  for (const [name, seen] of [['Supportium', /wood|need/], ['Dak', /brings it in when a question is about its job/], ['Hishab', /Payments/], ['Knowledge', /Matte or glossy/], ['Skills', /free reprint.*Built in, for every bot.*Find what a form is missing/], ['Settings', /AI model/]] as const) {
    await press(() => desk().querySelector('.roster')!, name);
    await until(`the ${name} page`, () => seen.test(main()));
  }
  await press(() => desk().querySelector('.tabs')!, 'Visitors');
  await press(() => desk().querySelector('.lines')!, 'Visitor');
  await until('the chat', () => /N-1009/.test(main()));
  desk().querySelector<HTMLButtonElement>('.rhead .btn')!.click();
  await press(await until('the menu', () => desk().querySelector('.menu')) && desk, 'Write it yourself');
  await until('the new bot page', () => /What it is for/.test(main()));
  assert.deepEqual(errors, []);
});

test('the owner has the main bot make another one, and puts it to work', async () => {
  await visit('demo');
  const roster = () => desk().querySelector('.roster')!;
  await press(roster, 'Bots');
  await press(roster, 'Supportium');
  const main = () => desk().querySelector('main')!;
  // The example has one waiting already.
  await until('the bot that waits', () => (desk().querySelector('.idea input') as HTMLInputElement | null)?.value === 'Kagoj');
  assert.equal(desk().querySelectorAll('.idea textarea').length, 1);
  await press(main, 'Put Kagoj to work');
  await until('the bot on the team', () => /Kagoj is on the team/.test(text(main())) && /Kagoj/.test(text(roster())));
  // One line of script, whoever answers.
  await press(roster, 'Settings');
  await press(main, 'Chat on your website');
  await until('the line', () => /widget\.js" defer/.test(text(main().querySelector('pre'))) && /opens every chat.*Then Dak, Hishab, Kagoj/.test(text(main())));
  await press(main, 'Tickets and notices');
  await until('when a ticket expires', () => text([...main().querySelectorAll('.choice')].find((c) => /A ticket expires/.test(text(c)))?.querySelector('[aria-pressed=true]') ?? null) === 'After 7 days');
  // A skill belongs to the bots that are ticked on its page.
  await press(roster, 'Skills');
  await press(main, 'Ask for a free reprint');
  await until('the bots of the skill', () => main().querySelectorAll('.whohas [aria-checked]').length === 4);
  await press(() => main().querySelector('.whohas')!, 'Supportium');
  await press(main, 'Save');
  await until('the change to be kept', () => /Saved/.test(text(desk().querySelector('.toast'))) && main().querySelector('.whohas button')!.getAttribute('aria-checked') === 'false');
  assert.deepEqual(errors, []);
});

test('a visitor makes a ticket, the owner joins, and the logo of the chat turns into the owner', async () => {
  await visit('shop');
  const reach = await until('the way to a person', () => chat().querySelector<HTMLElement>('.top [aria-label="Talk to a person"]:not([hidden])'));
  reach.click();
  const form = await until('the ticket', () => chat().querySelector<HTMLFormElement>('form.ticket'));
  const fill = (name: string, value: string) => {
    const el = form.elements.namedItem(name) as HTMLInputElement;
    el.value = value;
    el.dispatchEvent(new dom.window.Event('input'));
  };
  assert.match((form.elements.namedItem('about') as HTMLInputElement).value, /wood/, 'what they asked is filled in already');
  fill('name', 'Joya Sen');
  form.dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  assert.match(text(form.querySelector('.err')), /Email: Please fill this in/);
  fill('email', 'joya@example.com');
  form.dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  const stub = () => text(chat().querySelector('.stub:not([hidden])'));
  await until('the ticket number', () => /^#\d+.*wood.*Waiting$/.test(stub()));
  assert.ok(chat().querySelector('.top .face'), 'the bot is still there');
  await visit('demo');
  await press(() => desk().querySelector('.tabs')!, 'Visitors');
  await press(() => desk().querySelector('.lines')!, 'Joya Sen');
  await press(() => desk().querySelector('main')!, 'Join the chat');
  await until('the owner in charge', () => /With you/.test(text(desk().querySelector('.talk > header'))));
  await visit('shop');
  await until('the person in the logo', () => /Rupa Akter/.test(text(chat().querySelector('.top .who b'))) && chat().querySelector('.top .human') && !chat().querySelector('.top .face') && chat().querySelector('.launch .human'));
  assert.match(stub(), /With Rupa$/);
  assert.match(text(chat().querySelector('.line.came')), /Rupa Akter joined/);
  assert.deepEqual(errors, []);
});

test('the message field has commands, saved replies, articles and notes for the team', async () => {
  await visit('demo');
  const main = () => desk().querySelector('.talk')!;
  const field = () => main().querySelector<HTMLTextAreaElement>('#say')!;
  const type = (words: string) => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!.call(field(), words);
    field().setSelectionRange(words.length, words.length);
    field().dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  };
  const key = (k: string, more = {}) => field().dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more }));
  const rows = () => [...main().querySelectorAll('.palette [role=option]')];
  await press(() => desk().querySelector('.roster')!, 'Tickets');
  (await until('a ticket', () => [...desk().querySelectorAll<HTMLElement>('.roster .line')].find((l) => /Arif Hossain/.test(text(l))))).click();
  await until('the chat', () => /Arif Hossain/.test(text(main().querySelector('header'))));

  // "/" and a name, picked with the keyboard, filled in for this visitor.
  type('/say');
  await until('the reply in the list', () => rows().length && /Say hello/.test(text(rows()[0])));
  key('Enter');
  await until('the words in the field', () => /^Hi Arif, this is \w+ from Nouka Prints\./.test(field().value));
  type('24/7');
  await wait(60);
  assert.equal(rows().length, 0, 'a slash inside a word opens nothing');
  type('');

  // An article, from the button.
  main().querySelector<HTMLElement>('[aria-label=Articles]')!.click();
  const look = await until('the search', () => main().querySelector<HTMLInputElement>('.pfind input'));
  Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(look, 'delivery');
  look.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  (await until('the article', () => rows().find((r) => /delivery/i.test(text(r))) as HTMLElement)).click();
  await until('its answer in the field', () => field().value.length > 30);

  // What was half written waits for them.
  const half = field().value;
  await press(() => desk().querySelector('.roster')!, 'Bots');
  (desk().querySelector('.roster .line') as HTMLElement).click();
  await until('the main bot', () => /Main bot/.test(text(main().querySelector('header'))));
  await press(() => desk().querySelector('.roster')!, 'Tickets');
  [...desk().querySelectorAll<HTMLElement>('.roster .line')].find((l) => /Arif Hossain/.test(text(l)))!.click();
  await until('the same words', () => field()?.value === half);

  // A note is for the team, and names a teammate.
  await press(() => main().querySelector('.mode')!, 'Note');
  type('Please check the paper, @tan');
  await until('the teammate', () => /Tanim Das/.test(text(rows()[0])));
  key('Enter');
  await until('the name', () => /@Tanim Das $/.test(field().value));
  key('Enter');
  await until('the note', () => /Only your team.*check the paper, @Tanim Das/.test(text(main().querySelector('.jot'))));
  assert.match(text(main().querySelector('header')), /Waiting for a person/, 'a note does not answer the visitor');
  await press(() => main().querySelector('.mode')!, 'Reply');

  // The main bot takes commands too, and passes a question to the bot that is named.
  await press(() => desk().querySelector('.roster')!, 'Bots');
  (desk().querySelector('.roster .line') as HTMLElement).click();
  await until('the main bot', () => /Main bot/.test(text(main().querySelector('header'))));
  type('/teach');
  await until('the command', () => /Teach an answer/.test(text(rows()[0])));
  key('Enter');
  await until('the other way to use the field', () => /Teach Supportium/.test(field().placeholder) && !field().value);
  await press(() => main().querySelector('.mode')!, 'Ask');
  type('@Dak hello');
  key('Enter');
  await until('an answer from Dak', () => /^Dak/.test(text([...main().querySelectorAll('.feed .turn .said')].at(-1))));
});

test('an article is written on a page that looks like the article, and shows up in the help center', async () => {
  await visit('demo');
  await press(() => desk().querySelector('.rfoot')!, 'Knowledge');
  await press(() => desk().querySelector('.list')!, 'Hang and look after');
  const page = () => desk().querySelector('.paper')!;
  const prose = await until('the editor', () => page()?.querySelector('.prose h2') && page().querySelector('.prose'));
  assert.equal(prose.querySelectorAll('h2').length, 3);
  assert.equal(prose.querySelectorAll('ol li').length, 3);
  assert.deepEqual([...prose.querySelectorAll('blockquote')].map((b) => [b.getAttribute('data-tone'), text(b).slice(0, 7)]), [['tip', 'A strip'], ['warning', 'Keep a ']]);
  assert.match(text(page().querySelector('.stand')), /^Saved/, 'opening an article changes nothing');
  assert.ok(button(page(), 'Save')!.disabled);
  // A new one, for everyone.
  await press(() => desk().querySelector('.list')!, 'Write');
  const title = await until('an empty page', () => /New article/.test(text(page())) && page().querySelector<HTMLTextAreaElement>('.bigtitle'));
  Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!.call(title, 'Can you print on wood?');
  title.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  await until('the editor', () => page().querySelector('.prose p'));
  (page().querySelector('.prose') as any).editor.commands.setContent('Yes, on **birch**, up to 30 × 40 cm.', { contentType: 'markdown' });
  await press(page, 'Everyone');
  await press(page, 'Save');
  await until('it saved', () => /Edit article/.test(text(page())) && /^Saved/.test(text(page().querySelector('.stand'))));
  await press(page, 'Open in the help center');
  const help = () => d.querySelector('.helpcenter')!.shadowRoot!;
  await until('the public page', () => at() === 'help' && text(help().querySelector('h1')) === 'Can you print on wood?');
  assert.equal(help().querySelector('.body strong')!.textContent, 'birch');
  await press(help, 'Yes');
  assert.match(text(help().querySelector('.vote')), /thank you/);
  dom.window.location.hash = 'help';
  await until('its first page', () => /Orders and delivery.*Photos and paper.*More answers.*wood/.test(text(help())));
  assert.deepEqual(errors, []);
});

test('tickets have a list of their own, and the owner a page of their own', async () => {
  await visit('demo');
  const roster = () => desk().querySelector('.roster')!;
  await press(() => desk().querySelector('.tabs')!, 'Tickets');
  await until('the tickets by who has them', () => /Waiting for a person.*#\d+, .*days? left/.test(text(roster().querySelector('.lines'))));
  roster().querySelector<HTMLButtonElement>('.lines .line')!.click();
  await until('the chat, with the list still there', () => desk().querySelector('.talk > header') && desk().querySelector('.tabs [aria-selected=true]')!.textContent!.startsWith('Tickets'));
  roster().querySelector<HTMLButtonElement>('.mebar')!.click();
  await until('the menu at the bottom', () => /Workspace.*Nouka Prints.*Switch to.*Your page/.test(text(roster().querySelector('.menu.up'))));
  await press(() => roster().querySelector('.menu.up')!, 'Your page');
  const main = () => desk().querySelector('main')!;
  await until('the page about Rupa', () => /You.*Rupa Akter.*How visitors see you.*This dashboard/.test(text(main())));
  const position = [...main().querySelectorAll<HTMLInputElement>('input')].find((i) => i.placeholder === 'Customer care')!;
  Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(position, 'Lab manager');
  position.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  await press(main, 'Save');
  await until('the new position in the bar', () => /Lab manager/.test(text(roster().querySelector('.mebar'))));
  // The brand's colour is the main colour of the chat.
  await press(() => desk().querySelector('.rfoot')!, 'Settings');
  await press(() => d.querySelector('.setnav')!, 'Brand');
  await until('the colours', () => d.querySelector('.setpage .swatches'));
  d.querySelector<HTMLButtonElement>('.setpage .swatches [aria-label="#6b4fd8"]')!.click();
  await press(() => d.querySelector('.setpage')!, 'Save');
  await until('the chat in the new colour', () => chat().querySelector<HTMLElement>('.wrap')!.style.getPropertyValue('--c') === '#6b4fd8');
  assert.deepEqual(errors, []);
});

test('a ticket is snoozed with a note, and comes back when the visitor writes', async () => {
  await visit('demo');
  const main = () => desk().querySelector('main')!;
  const list = () => text(desk().querySelector('.lines'));
  await press(() => desk().querySelector('.tabs')!, 'Visitors');
  (await until('Joya in the list', () => [...desk().querySelectorAll<HTMLButtonElement>('.lines .line')].find((b) => /Joya Sen/.test(text(b))))).click();
  await until('her chat', () => /Joya Sen/.test(text(desk().querySelector('.talk > header'))));
  // On a small screen the details lie over the chat, so they make way for the times.
  await until('the details', () => desk().querySelector('.room aside') ?? (desk().querySelector<HTMLButtonElement>('[aria-label="Show details"]')?.click(), null));
  await press(() => desk().querySelector('.room aside')!, 'Snooze');
  const box = await until('the times', () => desk().querySelector('.snoozer'));
  await until('them in full view', () => dom.window.innerWidth < 1200 && !desk().querySelector('.room aside'));
  const note = box.querySelector('input')!;
  Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(note, 'Waiting for the lab');
  note.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  await press(() => box, 'In 3 days');
  await until('the snoozed chat', () => /Snoozed/.test(text(desk().querySelector('.talk > header'))) && !desk().querySelector('.snoozer'));
  assert.match(text(main()), /Waiting for the lab/);
  assert.match(text(main()), /You snoozed this until .* at 9:00/);
  await press(() => desk().querySelector('.tabs')!, 'Tickets');
  await until('its own group', () => /Snoozed.*Until .* at 9:00/.test(list()));
  await visit('shop');
  await until('an open chat', () => { chat().querySelector<HTMLButtonElement>('.launch')!.click(); return !chat().querySelector<HTMLElement>('.panel')!.hidden; });
  assert.doesNotMatch(text(chat().querySelector('.panel')), /snooz|the lab/i);
  const field = chat().querySelector('textarea')!;
  field.value = 'Any news?';
  field.dispatchEvent(new dom.window.Event('input'));
  chat().querySelector('form.bar')!.dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  await until('the visitor waiting', () => /Waiting$/.test(text(chat().querySelector('.stub'))));
  await visit('demo');
  await until('it back in the queue', () => /Waiting for a person.*Back from snooze/.test(list()) && !/Snoozed/.test(list()));
  await until('why it is back', () => /Back for the whole team, because Joya Sen wrote/.test(text(main())));
  assert.deepEqual(errors, []);
});

test('the owner adds a teammate, and Settings says how to answer from Slack', async () => {
  await visit('demo');
  await press(() => desk().querySelector('.rfoot')!, 'Settings');
  const part = () => d.querySelector('.setpage')!;
  const open = async (name: string, seen: RegExp) => {
    await press(() => d.querySelector('.setnav')!, name);
    await until(`the settings “${name}”`, () => part() && seen.test(text(part())));
  };
  await open('People', /Rupa Akter \(you\).*Tanim Das.*Orders.*Lamia Noor/);
  await open('Slack', /You connect your workspace once.*Each ticket is a thread/);
  await open('Email', /SMTP/);
  await open('Teams', /Billing.*Rupa.*Tickets from Hishab.*Orders.*Tanim, Lamia/);
  await press(part, 'Add a team');
  const name = await until('the form', () => part().querySelector<HTMLInputElement>('.connect input'));
  Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(name, 'Night shift');
  name.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  await press(() => part().querySelector('.connect')!, 'TDTanim Das');
  await press(() => part().querySelector('.connect')!, 'Add the team');
  await until('the new team', () => /Night shift.*Tanim/.test(text(part().querySelector('.people'))));
  // Something half written follows along from one part to the next, and can be undone.
  await open('Brand', /What every bot should know/);
  await open('Files and safety', /Virus scanner: Example scanner.*A check of your own.*Where files are kept.*On this server.*None so far/);
  await press(part, 'Cloudflare R2');
  await until('what it asks for', () => /Bucket.*Access key ID.*Secret/.test(text(part())));
  part().querySelector<HTMLButtonElement>('[role=switch]')!.click();
  await open('Backup and old chats', /not saved/);
  await press(() => part().querySelector('.unsaved')!, 'Undo');
  await until('nothing left to save', () => !part().querySelector('.unsaved'));
  assert.deepEqual(errors, []);
});

test('the owner tries the choice of AI models, and a subscription is only for the owner', async () => {
  await visit('demo');
  await press(() => desk().querySelector('.rfoot')!, 'Settings');
  await press(() => d.querySelector('.setnav')!, 'AI model');
  const part = () => [...d.querySelectorAll('.setpage section')].find((x) => text(x).startsWith('AI model'))!;
  await until('the providers', () => part() && button(part(), 'OpenRouter'));
  await press(part, 'OpenRouter');
  await press(part, 'Connect');
  await press(part, 'Example Large');
  await until('who answers', () => /Your visitors.*example-large/.test(text(part())));
  await press(part, 'Connect another');
  await press(part, 'Claude Code');
  await press(part, 'Use it');
  await press(part, 'What Claude Code picks itself');
  const fields = await until('all three', () => [...part().querySelectorAll('.pickfield')].map(text).length === 3 && [...part().querySelectorAll<HTMLElement>('.pickfield')]);
  assert.match(text(fields[2]), /You, in this dashboard.*Its own choice/);
  await press(() => fields[0], 'example-large');
  assert.ok(!button(fields[0].querySelector('.picker .row')!, 'Claude Code'), 'visitors never get a subscription');
  assert.deepEqual(errors, []);
});

test('a visitor pastes a picture, a bad file is stopped, and the owner sees both sides', async () => {
  await visit('shop');
  if (chat().querySelector<HTMLElement>('.panel')!.hidden) chat().querySelector<HTMLButtonElement>('.launch')!.click();
  await until('an open chat', () => !chat().querySelector<HTMLElement>('.panel')!.hidden);
  const { File, Event } = dom.window;
  const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  const box = chat().querySelector('textarea')!;
  const paste = (...files: File[]) => box.dispatchEvent(Object.assign(new Event('paste', { cancelable: true }), { clipboardData: { files, getData: () => '' } }));
  paste(new File([PNG as BlobPart], 'broken frame.png', { type: 'image/png' }), new File(['<script>1</script>'], 'notes.txt', { type: 'text/plain' }));
  await until('both files to be checked', () => chat().querySelector('.going.ready') && chat().querySelector('.going.bad'));
  assert.match(text(chat().querySelector('.going.bad')), /notes\.txt.*(program|page|code|kind)/i);
  const said = chat().querySelectorAll('.m.mine').length;
  chat().querySelector('form.bar')!.dispatchEvent(new Event('submit', { cancelable: true }));
  await until('the picture in the chat', () => chat().querySelectorAll('.m.mine').length > said && chat().querySelector('.m.mine:last-of-type .pictured, .m.mine .pictured'));
  await until('an answer', () => !chat().querySelector('.think'));
  assert.ok(!chat().querySelector('.going'), 'the tray is empty again');
  await visit('demo');
  await press(() => desk().querySelector('.rfoot')!, 'Settings');
  await press(() => d.querySelector('.setnav')!, 'Files and safety');
  await until('the file that was stopped', () => /notes\.txt/.test(text(d.querySelector('.stops'))));
  await press(() => d.querySelector('.stops')!, 'See the chat');
  await until('the picture on the other side', () => d.querySelector('.feed .pictured'));
  const pick = d.querySelector<HTMLInputElement>('.compose input[type=file]')!;
  Object.defineProperty(pick, 'files', { configurable: true, value: [new File(['12:01 it broke'], 'log.txt', { type: 'text/plain' })] });
  pick.dispatchEvent(new Event('change', { bubbles: true }));
  await until('the file to be checked', () => /Checked/.test(text(d.querySelector('.compose .tray'))));
  d.querySelector('.compose form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await until('the file in the chat', () => /log\.txt/.test(text(d.querySelector('.feed .yours .filed'))));
  // It opens right here, with its checksum beside it.
  d.querySelector<HTMLButtonElement>('.feed .yours .filed')!.click();
  const viewer = () => d.querySelector<HTMLElement>('.viewer');
  await until('the words of the file', () => /12:01 it broke/.test(text(viewer()?.querySelector('.vbody'))));
  assert.match(text(viewer()!.querySelector('header')), /log\.txt.*Text.*2 of 2/);
  if (!viewer()!.querySelector('aside')) viewer()!.querySelector<HTMLButtonElement>('[aria-label=Details]')!.click();
  await until('the checksum', () => /exactly the file that was checked.*[0-9a-f]{64}/.test(text(viewer()!.querySelector('aside'))));
  assert.ok(!button(viewer()!, 'Block this file'), 'the owner does not block their own file');
  dom.window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight' }));
  await until('the picture before it', () => viewer()!.querySelector('.vpic img'));
  await press(() => viewer()!, 'Block this file');
  await press(() => viewer()!, 'Press again to block');
  await until('the chat again', () => !viewer());
  await press(() => desk().querySelector('.rfoot')!, 'Settings');
  await press(() => d.querySelector('.setnav')!, 'Files and safety');
  await until('the files to be counted', () => button(d.querySelector('.setpage')!, 'Check all files')?.disabled === false);
  await press(() => d.querySelector('.setpage')!, 'Check all files');
  await until('every file to be looked at', () => /All \d+ files are as they were/.test(text(d.querySelector('.setpage'))));
  await press(() => d.querySelector('.setpage')!, 'Unblock');
  await until('an empty list', () => !button(d.querySelector('.setpage')!, 'Unblock'));
  await press(() => d.querySelector('.setnav')!, 'Updates');
  await until('the version', () => /You have Supportium \d+\.\d+/.test(text(d.querySelector('.setpage'))));
  assert.deepEqual(errors, []);
});

test('files become articles, after the owner has seen what is in them', async () => {
  await visit('demo');
  await press(() => desk().querySelector('.dock')!, 'Knowledge');
  await press(() => desk(), 'Import');
  await press(() => desk(), 'Files');
  const pick = await until('the place for files', () => desk().querySelector<HTMLInputElement>('#files'));
  const file = (name: string, words: string) => Object.assign(new dom.window.File([words], name), { arrayBuffer: async () => new TextEncoder().encode(words).buffer });
  Object.defineProperty(pick, 'files', { configurable: true, value: [
    file('sizes.csv', 'Size,Price\nPostcard,15 taka\nPoster,900 taka\n'),
    file('rules.md', `# Reprints\n\n${'We print it again for free. '.repeat(60)}\n\n## Corners\n\nBent corners count too.`),
    file('tool.exe', 'MZ'),
  ] });
  pick.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  const form = () => desk().querySelector('.readsite')!;
  await until('both files', () => form().querySelectorAll('.pages').length === 2 && /tool\.exe.*cannot be read/.test(text(form().querySelector('.wrong'))));
  assert.deepEqual([...form().querySelectorAll('.pages li')].map((l) => text(l)), ['sizesRead', 'ReprintsRead', 'CornersRead']);
  await press(() => form().querySelectorAll('.pages')[1], 'All in one');
  await until('one article', () => form().querySelectorAll('.pages li').length === 2);
  await press(() => form(), 'Read');
  await until('its words', () => /Size: Postcard, Price: 15 taka/.test(text(form().querySelector('.peek'))));
  await press(() => form(), 'Add 2 articles');
  await until('both in the list', () => /sizes/.test(text(desk().querySelector('.list'))) && /rules/.test(text(desk().querySelector('.list'))));
  assert.deepEqual(errors, []);
});

test('a table opens as a table, and a PDF that cannot be read here can still be downloaded', async () => {
  await visit('demo');
  const open = async (who: string) => {
    await press(() => desk().querySelector('.roster')!, 'Visitors');
    (await until(who, () => [...desk().querySelectorAll<HTMLElement>('.roster .line')].find((l) => text(l).includes(who)))).click();
    (await until('the file', () => text(desk().querySelector('main header')).includes(who) && d.querySelector<HTMLButtonElement>('.feed .filed'))).click();
  };
  await open('Mitu Rahman');
  await until('the rows', () => /Rima.*Happy birthday, Rima.*Green/.test(text(d.querySelector('.viewer .vgrid'))));
  dom.window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }));
  await until('the chat', () => !d.querySelector('.viewer'));
  await open('Arif Hossain');
  // This simulated page cannot load the reader for PDF files.
  await until('the way out', () => /could not be opened here.*Download it/.test(text(d.querySelector('.viewer .vbody'))));
  d.querySelector<HTMLButtonElement>('.viewer [aria-label=Close]')!.click();
  await until('the chat', () => !d.querySelector('.viewer'));
  assert.deepEqual(errors, []);
});

test('a visitor is asked before the team sees their screen, and the answer is on the record', async () => {
  dom.window.HTMLCanvasElement.prototype.getContext = (() => null) as never; // this browser cannot draw
  await visit('shop');
  if (chat().querySelector<HTMLElement>('.panel')!.hidden) chat().querySelector<HTMLButtonElement>('.launch')!.click();
  await until('an open chat', () => !chat().querySelector<HTMLElement>('.panel')!.hidden);
  await visit('demo');
  await press(() => desk().querySelector('.rfoot')!, 'Settings');
  await press(() => d.querySelector('.setnav')!, 'Files and safety');
  await until('the stopped file', () => d.querySelector('.stops'));
  await press(() => d.querySelector('.stops')!, 'See the chat');
  const field = await until('the message field', () => d.querySelector<HTMLTextAreaElement>('.compose textarea'));
  const type = (value: string) => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!.call(field, value);
    field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  };
  type('/screen');
  const row = await until('the command', () => [...d.querySelectorAll<HTMLElement>('.palette [role=option], .palette .rows button')].find((x) => /Ask to see their screen/.test(text(x))));
  row.dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  row.click();
  await until('the question', () => /waiting for a yes or no/.test(text(d.querySelector('.feed'))));
  await visit('shop');
  const card = () => chat().querySelector('.look');
  await until('the card', () => /A picture of this page.*Share.*No thanks/.test(text(card())));
  await press(() => card()!, 'No thanks');
  await until('the card to go', () => !card());
  await visit('demo');
  await until('the answer', () => /they said no/.test(text(d.querySelector('.feed'))));
  await press(() => desk().querySelector('.rfoot')!, 'Settings');
  await press(() => d.querySelector('.setnav')!, 'Files and safety');
  await until('the record', () => /Kept their screen private.*asked by Rupa/.test(text(d.querySelector('.record'))));
  // The demo shows what each person of the team sees.
  desk().querySelector<HTMLButtonElement>('.mebar')!.click();
  const other = await until('the others', () => [...desk().querySelectorAll<HTMLButtonElement>('.menu.up .wsrow button')].find((b) => /Answers visitors|Customer care|Print/.test(text(b)) && !b.disabled));
  const name = text(other.querySelector('b'));
  other.click();
  await until('their dashboard', () => text(desk().querySelector('.mebar')).includes(name) && !desk().querySelector('.dock'));
  desk().querySelector<HTMLButtonElement>('.mebar')!.click();
  (await until('Rupa in the list', () => [...desk().querySelectorAll<HTMLButtonElement>('.menu.up .wsrow button')].find((b) => /Rupa Akter/.test(text(b))))).click();
  await until('Rupa again', () => desk().querySelector('.dock'));
  assert.deepEqual(errors, []);
});

test('a chat the owner tries closes when they leave the dashboard, so the shop shows one chat', async () => {
  await visit('demo');
  await press(() => desk(), 'Supportium');
  await press(() => desk(), 'View as a visitor');
  await until('the chat over the dashboard', () => d.querySelectorAll('supportium-chat').length === 3);
  await visit('shop');
  await until('one chat on the shop', () => d.querySelectorAll('supportium-chat').length === 2);
});

test('a new owner signs up and goes through every step to a bot that knows something', async () => {
  await visit('start');
  const gate = () => d.querySelector('.gate')!;
  await until('the sign-up', () => /Make your account/.test(text(d.querySelector('.gate'))));
  assert.ok([...gate().querySelectorAll('input')].every((i) => i.readOnly), 'the example takes no real details');
  gate().querySelector('form')!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  const start = () => d.querySelector('.start')!;
  const step = (title: string) => until(`the step “${title}”`, () => text(d.querySelector('.start h1')) === title);
  const fill = (label: string, value: string) => {
    const id = [...start().querySelectorAll('label')].find((l) => text(l) === label)!.htmlFor;
    const box = d.getElementById(id) as HTMLInputElement;
    const kind = box.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement : dom.window.HTMLInputElement;
    Object.getOwnPropertyDescriptor(kind.prototype, 'value')!.set!.call(box, value);
    box.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  };
  const next = () => start().querySelector('.step>form')!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));

  await step('What is your business called?');
  fill('Business name', 'Rupa Books');
  fill('Your website', 'rupa books');
  next();
  await until('the wrong address', () => /does not look like a website/.test(text(start())));
  fill('Your website', 'rupabooks.example');
  next();
  await step('Meet your main bot');
  fill('Its name', 'Boi');
  assert.match(text(start().querySelector('.look')), /Rupa Books.*Boi/);
  await press(start, 'To the point');
  next();
  await step('What should Boi know?');
  await press(start, 'Find the pages');
  await until('the pages that were found', () => start().querySelectorAll('.pages li').length === 6);
  start().querySelector<HTMLInputElement>('.pages li:last-child input')!.click();
  await press(start, 'Read 5 pages');
  await until('the articles from the website', () => /5 pages read/.test(text(start())) && /Returns and reprints/.test(text(start().querySelector('.known'))));
  fill('A question your visitors ask', 'Do you buy old books?');
  fill('Your answer', 'Yes, on Saturdays.');
  await press(start, 'Add it and go on');
  await step('Give it an AI model');
  await press(start, 'Go on without AI');
  await step('Ask Boi something');
  await press(start, 'Do you buy old books?');
  await until('the answer', () => /on Saturdays/.test(text(start().querySelector('.trial'))));
  await press(start, 'Next');
  await step('Put it on your website');
  assert.match(text(start().querySelector('pre')), /widget\.js" defer/);
  assert.match(text(start().querySelector('.seen')), /once someone opens rupabooks\.example/);
  await press(start, 'Open my dashboard');
  const mine = () => [...d.querySelectorAll('.desk')].at(-1)!;
  await until('what is still open', () => /4 of 6 steps are done.*ai model, your website/i.test(text(mine())));
  await press(mine, 'Go on');
  await step('Give it an AI model');
  await press(start, 'Do the rest later');
  await press(mine, 'Hide this');
  await until('a calm home page', () => !/steps are done/.test(text(mine())));
  assert.deepEqual(errors, []);
});

test('the chat can be a page of its own, for a mobile app', async () => {
  await visit('demo');
  await press(() => desk().querySelector('.roster')!, 'Settings');
  const main = () => desk().querySelector('main')!;
  await press(main, 'Chat on your website');
  await press(main, 'As a page');
  await until('the address and the code', () => /your-server\/chat.*data-page="#support" defer/.test(text(main())) && !/before <\/body>/.test(text(main())));
  await press(main, 'See it');
  await until('the page', () => at() === 'chat');
  const page = await until('the chat in it', () => d.querySelector('.phone supportium-chat')?.shadowRoot);
  await until('it open', () => !page.querySelector<HTMLElement>('.panel')!.hidden);
  const hidden = (s: string) => page.querySelector<HTMLElement>(s)!.hidden;
  assert.ok(page.querySelector('.wrap.page') && hidden('.launch') && hidden('.tool.back') && hidden('[aria-label="Close"]') && hidden('[aria-label="Point at something on the page"]'));
  // Nothing takes it off the screen, and nothing beside it is pointed at.
  page.querySelector('.panel')!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(hidden('.panel'), false);
  const box = page.querySelector('textarea')!;
  box.value = 'How do I change my delivery address?';
  box.dispatchEvent(new dom.window.Event('input'));
  page.querySelector('form.bar')!.dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  await until('an answer', () => !page.querySelector('.think,.draft') && page.querySelector('.m:not(.mine) .b'));
  // The steps that the cursor would have shown, in words.
  assert.match(text([...page.querySelectorAll('.m:not(.mine) .b')].at(-1)), /^Your saved addresses|^\S.*Addresses/);
  assert.doesNotMatch(text(page.querySelector('.log')), /cursor/i);
  assert.equal(button(page, 'Show me'), undefined);
  assert.equal(page.querySelector<HTMLElement>('.cursor')?.closest<HTMLElement>('.guide')?.hidden, true);
  assert.deepEqual(errors, []);
});
