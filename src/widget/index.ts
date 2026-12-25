// <script src="https://your-supportium/widget.js" defer></script>
import { mountChat, type Chat, type Transport } from './chat.ts';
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

const start = async () => {
  // One script for every page. Older ones name a bot in data-bot, and still work.
  const door = tag?.dataset.bot || 'main';
  try {
    const chat = await mountChat({ door, transport });
    (window as unknown as { Supportium: Chat }).Supportium = chat;
    dispatchEvent(new CustomEvent('supportium:ready'));
  } catch (e) {
    console.warn(`Supportium: ${(e as Error).message}`);
  }
};
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start);
else void start();
