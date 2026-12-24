// A whole Supportium inside one browser tab: the real API over an in-memory store.

import { createApp } from '../core/api.ts';
import type { Model } from '../core/model.ts';
import { MemoryStore } from '../core/store.ts';
import type { Store } from '../core/store.ts';
import type { Transport } from '../widget/chat.ts';

export const openTab = (fill: (store: Store) => void, model: () => Model | null = () => null, clock: () => Date = () => new Date()) => {
  const store = new MemoryStore();
  fill(store);
  // In the demo, choosing a model works, but nothing is really connected.
  const example = { found: true, signedIn: true, note: 'Nothing is really signed in here' };
  const app = createApp({
    store, model,
    listModels: async () => ['Large', 'Medium', 'Small'].map((n) => ({ id: `example-${n.toLowerCase()}`, name: `Example ${n}` })),
    plans: { state: async () => ({ chatgpt: example, codex: example, 'claude-code': example }), signIn: async () => '', signOut: async () => {} },
    now: () => clock().toISOString(), log: (m) => console.info(m) });
  const call = async (method: string, path: string, body?: unknown, token?: string, owner = false) => {
    const r = await app.handle({ method, path, body, token, owner });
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
