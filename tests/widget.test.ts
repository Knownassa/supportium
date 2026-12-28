// Runs the script that websites and apps put on their pages, in each of its shapes:
// the bubble in the corner, an element of the page, the whole screen, or only on request.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';
import { build } from 'vite';

let code = '';
before(async () => {
  const out = await build({ configFile: 'vite.widget.config.ts', logLevel: 'warn', build: { write: false } }) as unknown as { output: { code: string }[] }[];
  code = out[0].output[0].code;
});

const DOOR = {
  id: 'main', name: 'Supportium', company: 'Nouka', theme: 'light', color: '#c6de41', welcome: 'Hello', quickReplies: ['Where is my order?'], guide: true, explain: true, stuck: true,
  shrink: true, cheer: true, takes: { pictures: false, voice: false, documents: false }, lead: 'bot_1', bots: [{ id: 'bot_1', name: 'Supportium', role: '', color: '#c6de41' }], away: null,
};
interface Site extends JSDOM { warned: string[]; sent: { path: string; body: any }[] }
/** A page with the script on it. attrs are those of the script. */
const open = async (attrs: string, { body = '<main><a href="/orders">Orders</a></main>', status = 200 } = {}): Promise<Site> => {
  const warned: string[] = [];
  const sent: Site['sent'] = [];
  const log = new VirtualConsole();
  log.on('warn', (m) => warned.push(String(m)));
  log.on('jsdomError', (e) => warned.push(`broke: ${e.message}`));
  const dom = new JSDOM(`<!doctype html><html lang="en"><body>${body}<script src="https://help.example/widget.js" ${attrs}></script></body></html>`, {
    url: 'https://app.example/support', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: log,
    beforeParse(w) {
      const chat = { id: 'con_1', status: 'bot', botId: 'bot_1', messages: [] as unknown[] };
      Object.assign(w, {
        matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
        fetch: async (url: string, init: { body?: string } = {}) => {
          const path = new URL(url).pathname;
          const got = init.body && JSON.parse(init.body);
          if (got) sent.push({ path, body: got });
          const data = status !== 200 ? { error: 'There is no bot here yet.' } : path === '/api/door/main' ? DOOR : path === '/api/chat' ? { conversation: chat, token: 't' }
            : { ...chat, messages: [{ id: 'm1', from: 'visitor', text: got.text }, { id: 'm2', from: 'bot', botId: 'bot_1', text: 'On its way.', guide: { goal: 'orders', state: 'offered', steps: [{ target: 'Orders', say: 'Here' }] } }] };
          return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
        },
      });
    },
  });
  // The tag is there for the script to read, and the script itself comes from here.
  const w = dom.window;
  Object.defineProperty(w.document, 'currentScript', { configurable: true, value: w.document.querySelector('script') });
  w.eval(code);
  for (let i = 0; i < 100 && !(w as any).Supportium && !warned.length; i++) await new Promise((r) => setTimeout(r, 20));
  return Object.assign(dom, { warned, sent });
};
const host = (s: Site) => s.window.document.querySelector('supportium-chat') as HTMLElement;
const see = (s: Site, what: string) => { const el = host(s).shadowRoot!.querySelector<HTMLElement>(what); return !!el && !el.hidden; };

test('one line puts the bubble in the corner, as before', async () => {
  const s = await open('defer');
  assert.deepEqual([host(s).parentElement!.tagName, see(s, '.launch'), see(s, '.panel')], ['BODY', true, false]);
  (s.window as any).Supportium.open();
  assert.deepEqual([see(s, '.launch'), see(s, '.panel'), see(s, '[aria-label="Close"]')], [false, true, true]);
  s.window.close();
});

test('data-page fills an element, and questions go out without the page around it', async () => {
  const s = await open('data-page="#support" defer', { body: '<nav><a href="/orders">Orders</a></nav><div id="support"></div>' });
  assert.equal(host(s).parentElement!.id, 'support');
  assert.deepEqual([see(s, '.launch'), see(s, '.panel'), see(s, '[aria-label="Close"]'), see(s, '.back')], [false, true, false, false]);
  await (s.window as any).Supportium.ask('Where is my order?');
  assert.equal(s.sent.find((x) => x.path.endsWith('/message'))!.body.page, null);
  assert.match(host(s).shadowRoot!.querySelector('.log')!.textContent!, /On its way/);
  assert.doesNotMatch(host(s).shadowRoot!.querySelector('.log')!.textContent!, /Show me/);
  (s.window as any).Supportium.close();
  assert.equal(see(s, '.panel'), true, 'a page cannot be closed into nothing');
  s.window.close();
});

test('data-page alone fills the screen, and the arrow back tells the app around it', async () => {
  const s = await open('data-page data-back defer');
  assert.match(host(s).parentElement!.style.cssText, /position: fixed/);
  const told: string[] = [];
  (s.window as any).ReactNativeWebView = { postMessage: (m: string) => told.push(m) };
  host(s).shadowRoot!.querySelector<HTMLElement>('.back')!.click();
  assert.deepEqual(told, ['supportium:back']);
  s.window.close();
});

test('an app opens the chat as a page from its own menu, and no bubble is left behind', async () => {
  const s = await open('data-bubble="off" defer', { body: '<div id="support"></div>' });
  const chat = (s.window as any).Supportium;
  assert.deepEqual([see(s, '.launch'), see(s, '.panel')], [false, false]);
  chat.page();
  assert.deepEqual([see(s, '.panel'), see(s, '.back')], [true, true]);
  await chat.ask('Where is my order?');
  chat.page('#support');
  assert.equal(host(s).parentElement!.id, 'support');
  assert.match(host(s).shadowRoot!.querySelector('.log')!.textContent!, /On its way/, 'the same chat goes along');
  assert.equal(s.window.document.querySelectorAll('body > div').length, 1, 'the whole screen is free again');
  chat.page();
  host(s).shadowRoot!.querySelector<HTMLElement>('.back')!.click();
  assert.deepEqual([see(s, '.launch'), see(s, '.panel'), host(s).parentElement!.tagName, s.window.document.querySelectorAll('body > div').length], [false, false, 'BODY', 1]);
  chat.page('#nothing');
  assert.match(s.warned.join(), /no #nothing/);
  s.window.close();
});

test('a page says why it is empty, and a wrong name falls back to the corner', async () => {
  const none = await open('data-page defer', { status: 404 });
  await new Promise((r) => setTimeout(r, 50));
  assert.match(none.window.document.body.textContent!, /There is no bot here yet/);
  none.window.close();
  const wrong = await open('data-page="#gone" defer');
  for (let i = 0; i < 50 && !host(wrong); i++) await new Promise((r) => setTimeout(r, 20));
  assert.match(wrong.warned.join(), /no #gone/);
  assert.equal(see(wrong, '.launch'), true);
  wrong.window.close();
});
