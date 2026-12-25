// A whole Supportium inside one browser tab: the real API over an in-memory store.

import { createApp } from '../core/api.ts';
import { helpHits, helpPage, helpVote } from '../core/help.ts';
import type { Model } from '../core/model.ts';
import { MemoryStore } from '../core/store.ts';
import type { Store } from '../core/store.ts';
import type { Attached } from '../core/types.ts';
import type { Transport } from '../widget/chat.ts';
import { VERSION } from './landing.ts';

/** The website that the demo reads instead of a real one. */
const EXAMPLE: Record<string, [string, string]> = {
  'help/delivery': ['Delivery', 'Prints leave our lab in 2 working days. Inside Bangladesh the post takes 1 to 3 days, and everywhere else 7 to 14.'],
  'help/returns': ['Returns and reprints', 'If a print arrives damaged, we make a new one for free within 60 days. You do not have to send the old one back.'],
  'help/photo-sizes': ['Which photo size to upload', 'For a 4 × 6 print, upload at least 1200 × 1800 pixels. For 8 × 10, at least 2400 × 3000.'],
  'pricing': ['Prices', 'A 4 × 6 print costs 25 taka, an 8 × 10 costs 120, and an album with 24 pages costs 1,800.'],
  'about': ['About us', 'Nouka Prints is a small photo lab in Dhaka. We print photos, albums and framed pictures, and post them worldwide.'],
  'contact': ['Contact', 'Write to us at any time. We answer from Sunday to Thursday, 10 AM to 6 PM. You can also collect an order at 14 Lake Road.'],
};
const SITE = 'https://nouka.example/';
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export const openTab = (fill: (store: Store) => void, model: () => Model | null = () => null, clock: () => Date = () => new Date(), slow: () => boolean = () => true) => {
  const store = new MemoryStore();
  fill(store);
  // In the demo, choosing a model works, but nothing is really connected.
  const example = { found: true, signedIn: true, note: 'Nothing is really signed in here' };
  const kept = new Map<string, Uint8Array>();
  const app = createApp({
    store, model,
    files: { write: (id, data) => void kept.set(id, data), read: (id) => kept.get(id) ?? null, remove: (id) => void kept.delete(id) },
    // The real checks run here too. Only the virus scanner is an example.
    scanner: { scan: async () => (slow() && await pause(500), { clean: true }), about: async () => 'Example scanner' },
    update: { current: VERSION },
    findPages: async () => (await pause(700), Object.keys(EXAMPLE).map((p) => SITE + p)),
    async readPage(url) {
      const page = EXAMPLE[url.replace(SITE, '')];
      await pause(350);
      if (!page) throw new Error('Reading real web pages works once Supportium runs on your own server.');
      return { title: page[0], body: page[1] };
    },
    // Pictures stay in this tab.
    mediaAt: (_, type, data) => URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type })),
    findPrices: async () => (await pause(500), [['large', 'Large', 5, 25, 0.5], ['medium', 'Medium', 1, 5, 0.1], ['small', 'Small', 0.1, 0.5, 0.01]] as const).map(([id, name, cost, out, read]) => ({ id: `example-${id}`, name: `Example ${name}`, in: cost, out, read })),
    listModels: async () => ['Large', 'Medium', 'Small'].map((n) => ({ id: `example-${n.toLowerCase()}`, name: `Example ${n}` })),
    plans: { state: async () => ({ chatgpt: example, codex: example, 'claude-code': example }), signIn: async () => '', signOut: async () => {} },
    now: () => clock().toISOString(), log: (m) => console.info(m) });
  const call = async (method: string, path: string, body?: unknown, token?: string, who: boolean | string = false) => {
    const r = await app.handle({ method, path, body, token, owner: who === true, ...(typeof who === 'string' && { agent: who }) });
    if (r.status >= 400) throw Object.assign(new Error((r.body as { error: string }).error), { status: r.status });
    return structuredClone(r.body) as any;
  };
  const transport = {
    get: (path: string, token?: string) => call('GET', path, undefined, token),
    // A short pause, so an answer does not land in the same instant as the question. Then it is written out, as a real model would.
    post: async (path: string, body: unknown, token?: string, wrote?: (text: string, bot: string) => void) => {
      const [r] = await Promise.all([call('POST', path, body, token), pause(380)]);
      const m = path.endsWith('/message') ? r.messages.at(-1) : null;
      if (!wrote || m?.from !== 'bot') return r;
      const words = String(m.text).split(/(?<=\s)/);
      const each = Math.max(1, Math.ceil(words.length / 28));
      for (let i = each; i < words.length; i += each) { wrote(words.slice(0, i).join(''), m.botId); await pause(34); }
      return r;
    },
  } as Transport;
  const file = async (method: string, path: string, token?: string, more: object = {}) => {
    // Whoever has no chat of their own here is the owner.
    const r = await app.file({ method, path, token, owner: path.startsWith('/api/owner/'), ...more });
    if ('body' in r && r.status >= 400) throw Object.assign(new Error((r.body as { error: string }).error), { status: r.status });
    return r;
  };
  transport.file = async (path, data, { name, secs }, token) => ((await file('POST', path, token, { name, secs, data: new Uint8Array(await data.arrayBuffer()) })) as { body: Attached }).body;
  transport.open = async (path, token) => { const r = (await file('GET', path, token)) as { type: string; data: Uint8Array }; return new Blob([r.data as BlobPart], { type: r.type }); };
  const help = {
    page: (path: string, q: string) => helpPage(store, app.settings(), path, q, '#help'),
    hits: async (q: string) => helpHits(store, app.settings(), q, '#help'),
    vote: (id: string, yes: boolean) => void helpVote(store, app.settings(), id, yes),
  };
  return { call, transport, help };
};
export type Tab = ReturnType<typeof openTab>;
