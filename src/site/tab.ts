// A whole Supportium inside one browser tab: the real API over an in-memory store.

import { createApp } from '../core/api.ts';
import type { Model } from '../core/model.ts';
import { MemoryStore } from '../core/store.ts';
import type { Store } from '../core/store.ts';
import type { Transport } from '../widget/chat.ts';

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

export const openTab = (fill: (store: Store) => void, model: () => Model | null = () => null, clock: () => Date = () => new Date()) => {
  const store = new MemoryStore();
  fill(store);
  // In the demo, choosing a model works, but nothing is really connected.
  const example = { found: true, signedIn: true, note: 'Nothing is really signed in here' };
  const app = createApp({
    store, model,
    findPages: async () => (await pause(700), Object.keys(EXAMPLE).map((p) => SITE + p)),
    async readPage(url) {
      const page = EXAMPLE[url.replace(SITE, '')];
      await pause(350);
      if (!page) throw new Error('Reading real web pages works once Supportium runs on your own server.');
      return { title: page[0], body: page[1] };
    },
    listModels: async () => ['Large', 'Medium', 'Small'].map((n) => ({ id: `example-${n.toLowerCase()}`, name: `Example ${n}` })),
    plans: { state: async () => ({ chatgpt: example, codex: example, 'claude-code': example }), signIn: async () => '', signOut: async () => {} },
    now: () => clock().toISOString(), log: (m) => console.info(m) });
  const call = async (method: string, path: string, body?: unknown, token?: string, who: boolean | string = false) => {
    const r = await app.handle({ method, path, body, token, owner: who === true, ...(typeof who === 'string' && { agent: who }) });
    if (r.status >= 400) throw Object.assign(new Error((r.body as { error: string }).error), { status: r.status });
    return structuredClone(r.body) as any;
  };
  const transport: Transport = {
    get: (path, token) => call('GET', path, undefined, token),
    // A short pause, so an answer does not land in the same instant as the question.
    post: async (path, body, token) => (await Promise.all([call('POST', path, body, token), new Promise((ok) => setTimeout(ok, 650))]))[0],
  };
  return { call, transport };
};
export type Tab = ReturnType<typeof openTab>;
