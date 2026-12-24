// <script src="https://your-supportium/widget.js" data-bot="grp_front" defer></script>
import { mountChat, type Chat, type Transport } from './chat.ts';
import { getFile, putFile } from './post.ts';

const tag = document.currentScript as HTMLScriptElement | null;
// Supportium may live in a folder of its address, so the folder counts too.
const base = new URL('.', tag?.src || location.origin).href.replace(/\/$/, '');

const ask = async (method: string, path: string, token?: string, body?: unknown) => {
  const res = await fetch(base + path, {
    method,
    credentials: 'omit',
    headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(token && { 'x-supportium-chat': token }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? res.statusText), { status: res.status });
  return data;
};
const transport: Transport = {
  get: (path, token) => ask('GET', path, token),
  post: (path, body, token) => ask('POST', path, token, body),
  file: (path, data, about, token) => putFile(base + path, data, about, token ? { 'x-supportium-chat': token } : {}, 'omit'),
  open: (path, token) => getFile(base + path, token ? { 'x-supportium-chat': token } : {}, 'omit'),
};

const start = async () => {
  const door = tag?.dataset.bot;
  if (!door) return console.warn('Supportium: add data-bot to the script tag.');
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
