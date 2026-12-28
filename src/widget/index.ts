// <script src="https://your-supportium/widget.js" defer></script>
//
// data-page fills the whole screen with the chat, data-page="#support" fills that element,
// and data-bubble="off" leaves the corner empty until the site calls Supportium.page().
import { mountChat, type Chat, type Transport } from './chat.ts';
import { speak } from './words.ts';
import { getFile, inLines, LINES, putFile, readLines } from './post.ts';

const tag = document.currentScript as HTMLScriptElement | null;
// Supportium may live in a folder of its address, so the folder counts too.
const base = new URL('.', tag?.src || location.origin).href.replace(/\/$/, '');

const ask = async (method: string, path: string, token?: string, body?: unknown, wrote?: (text: string, bot: string) => void) => {
  const res = await fetch(base + path, {
    method,
    credentials: 'omit',
    headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(token && { 'x-supportium-chat': token }), ...(wrote && { accept: `${LINES}, application/json` }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  if (wrote && inLines(res)) return readLines(res, wrote);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? res.statusText), { status: res.status });
  return data;
};
const transport: Transport = {
  get: (path, token) => ask('GET', path, token),
  post: (path, body, token, wrote) => ask('POST', path, token, body, wrote),
  file: (path, data, about, token) => putFile(base + path, data, about, token ? { 'x-supportium-chat': token } : {}, 'omit'),
  open: (path, token) => getFile(base + path, token ? { 'x-supportium-chat': token } : {}, 'omit'),
};

/** The whole screen, or what the keyboard of a phone leaves of it. */
const wholeScreen = () => {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;z-index:2147483000;top:0;left:0;right:0;height:100dvh';
  const v = window.visualViewport;
  const fit = () => {
    // Someone who zooms in wants to see it larger, not laid out again.
    if (!v || v.scale > 1.01) return;
    el.style.height = `${v.height}px`;
    el.style.top = `${v.offsetTop}px`;
  };
  fit();
  v?.addEventListener('resize', fit);
  v?.addEventListener('scroll', fit);
  document.body.append(el);
  return { el, end: () => { v?.removeEventListener('resize', fit); v?.removeEventListener('scroll', fit); el.remove(); } };
};

/** An app around the page can close it. Without one, the browser goes back. */
const goBack = () => {
  const app = window as unknown as { ReactNativeWebView?: { postMessage(m: string): void }; webkit?: { messageHandlers?: { supportium?: { postMessage(m: string): void } } } };
  if (!dispatchEvent(new CustomEvent('supportium:back', { cancelable: true }))) return;
  if (app.ReactNativeWebView) app.ReactNativeWebView.postMessage('supportium:back');
  else if (app.webkit?.messageHandlers?.supportium) app.webkit.messageHandlers.supportium.postMessage('supportium:back');
  else history.back();
};

const start = async () => {
  // One script for every page. Older ones name a bot in data-bot, and still work.
  const door = tag?.dataset.bot || 'main';
  const wanted = tag?.dataset.page;
  const filled = wanted ? document.querySelector(wanted) : null;
  if (wanted && !filled) console.warn(`Supportium: there is no ${wanted} on this page, so the chat is in the corner.`);
  let screen = wanted === '' ? wholeScreen() : null;
  const away = () => { screen?.end(); screen = null; };
  try {
    const chat = await mountChat({ door, transport, fill: filled ?? screen?.el, bubble: tag?.dataset.bubble !== 'off', back: screen && tag?.dataset.back !== undefined ? goBack : undefined });
    /** Leaves the page: the bubble is back, or nothing when the site does without it. */
    const bubble = () => { chat.page(null); away(); };
    const page = (where?: string | Element) => {
      const el = typeof where === 'string' ? document.querySelector(where) : where;
      if (where && !el) return console.warn(`Supportium: there is no ${String(where)} on this page.`);
      const before = screen;
      screen = el ? null : wholeScreen();
      chat.page(el ?? screen!.el, el ? undefined : bubble);
      before?.end();
    };
    (window as unknown as { Supportium: Omit<Chat, 'page'> & { page: typeof page; bubble: typeof bubble } }).Supportium = { ...chat, page, bubble };
    dispatchEvent(new CustomEvent('supportium:ready'));
  } catch (e) {
    console.warn(`Supportium: ${(e as Error).message}`);
    // In the corner nothing is missing. A whole page would stay empty without a word.
    const room = filled ?? screen?.el;
    if (room) room.append(Object.assign(document.createElement('p'), { textContent: (e as { status?: number }).status ? (e as Error).message : speak().offline, style: 'margin:0;padding:32px 24px;font:16px/1.5 system-ui,sans-serif;text-align:center' }));
  }
};
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start);
else void start();
