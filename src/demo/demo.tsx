// The whole product in one browser tab: the example shop, its chat, and the owner's
// dashboard, all talking to the real API code over an in-memory store.

import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans/index.css';
import '../dashboard/styles.css';
import './demo.css';
import { createApp } from '../core/api.ts';
import { STOP, type Model } from '../core/model.ts';
import { seed } from '../core/seed.ts';
import { MemoryStore } from '../core/store.ts';
import { Dashboard } from '../dashboard/app.tsx';
import { mountChat, type Chat, type Transport } from '../widget/chat.ts';
import { mountShop, shopCss } from './shop.ts';

type Sample = (input: { role: string; content: string }[], opts: Record<string, unknown>) => Promise<{ text: string }>;
const claude = (window as unknown as { claude?: { use(name: string): Promise<Sample | null> } }).claude;

/** Lets the demo think with the viewer's own Claude, when the page is opened there. */
const sampleModel = (sample: Sample): Model => ({
  async run({ system, messages, tools }) {
    const stop = new AbortController();
    let stopped = false;
    const [first, ...rest] = messages;
    try {
      const r = await sample([{ role: first.role, content: `${system}\n\n---\n\n${first.content}` }, ...rest], {
        signal: stop.signal,
        ...(tools.length && {
          tools: tools.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.schema,
            execute: async (input: Record<string, unknown>) => {
              if (stopped) return 'The turn is over.';
              const out = await t.run(input ?? {});
              if (out !== STOP) return out;
              stopped = true;
              setTimeout(() => stop.abort());
              return 'Sent. The turn is over, write nothing more.';
            },
          })),
        }),
      });
      return stopped ? '' : r.text;
    } catch (e) {
      if (stopped) return '';
      throw e;
    }
  },
});

const build = async (model: () => Model | null) => {
  const store = new MemoryStore();
  const past = Date.now() - 26 * 3600e3;
  let shift = past;
  let live = false;
  seed(store, new Date(past - 9 * 864e5).toISOString());
  const app = createApp({ store, model: () => (live ? model() : null), now: () => new Date(live ? Date.now() : (shift += 41e3)).toISOString(), log: (m) => console.info(m) });
  const call = async (method: string, path: string, body?: unknown, token?: string, owner = false) => {
    const r = await app.handle({ method, path, body, token, owner });
    if (r.status >= 400) throw Object.assign(new Error((r.body as { error: string }).error), { status: r.status });
    return structuredClone(r.body) as any;
  };
  // Yesterday at the shop, played through the same code a real visitor uses.
  const page = { title: 'Nouka Prints', path: '/orders', headings: ['Your orders'], items: [{ ref: 'e900', role: 'button', label: 'Order again' }] };
  const visit = async (...lines: string[]) => {
    const { conversation, token } = await call('POST', '/api/chat', { door: 'grp_front' });
    let c = conversation;
    for (const text of lines) c = await call('POST', `/api/chat/${c.id}/message`, { text, page }, token);
    shift += 34 * 60e3;
    return { c, token, last: c.messages.at(-1), post: (what: string, body: unknown) => call('POST', `/api/chat/${c.id}/${what}`, body, token) };
  };
  const a = await visit('How long does delivery take to Chattogram?');
  await a.post('helped', { messageId: a.last.id, helped: true });
  await visit('Can you print a photo on wood?');
  const b = await visit('Matte or glossy for a frame?');
  await b.post('helped', { messageId: b.last.id, helped: true });
  await visit('Do you print photos on wood');
  const d = await visit('My album arrived damaged');
  await d.post('form', { messageId: d.last.id, values: { order: 'N-1009', email: 'visitor@example.com', what: 'The cover is bent at one corner.' } });
  live = true;
  return { call };
};

const shopStyle = document.createElement('style');
shopStyle.textContent = shopCss;
document.head.append(shopStyle);

const Demo = () => {
  const [round, setRound] = useState(0);
  return <Stage key={round} again={() => { try { localStorage.removeItem('supportium:grp_front'); } catch { /* storage may be blocked */ } setRound(round + 1); }} />;
};

const Stage = ({ again }: { again: () => void }) => {
  const [side, setSide] = useState<'shop' | 'desk'>('shop');
  const [backend, setBackend] = useState<Awaited<ReturnType<typeof build>> | null>(null);
  const [sample, setSample] = useState<Sample | null>(null);
  const [ai, setAi] = useState(false);
  const [tick, setTick] = useState(0);
  const [drafts, setDrafts] = useState(0);
  const shop = useRef<HTMLDivElement>(null);
  const model = useRef<Model | null>(null);
  model.current = ai && sample ? sampleModel(sample) : null;

  useEffect(() => {
    let off = false;
    void build(() => model.current).then((b) => !off && setBackend(b));
    claude?.use('sample').then((s) => !off && s && setSample(() => s)).catch(() => {});
    return () => { off = true; };
  }, []);

  const transport = useMemo<Transport | null>(() => backend && {
    get: (path, token) => backend.call('GET', path, undefined, token),
    post: async (path, body, token) => {
      const [r] = await Promise.all([backend.call('POST', path, body, token), new Promise((ok) => setTimeout(ok, 650))]);
      return r;
    },
  }, [backend]);
  const owner = useMemo(() => backend && ((method: string, path: string, body?: unknown) => backend.call(method, `/api/owner/${path}`, body, undefined, true)), [backend]);

  useEffect(() => {
    if (!backend || !transport || !shop.current) return;
    const el = shop.current;
    const page = document.createElement('div');
    page.className = 'shoppage';
    el.replaceChildren(page);
    mountShop(page);
    try { localStorage.removeItem('supportium:grp_front'); } catch { /* storage may be blocked */ }
    let chat: Chat | undefined;
    let off = false;
    void mountChat({ door: 'grp_front', transport, scope: page, into: el, onChange: () => setTick((t) => t + 1) }).then((c) => {
      if (off) return c.destroy();
      chat = c;
      if (innerWidth > 700) c.open();
    });
    return () => { off = true; chat?.destroy(); };
  }, [backend, transport]);
  useEffect(() => {
    void owner?.('GET', 'state').then((s) => setDrafts(s.suggestions.length + s.conversations.filter((c: { status: string }) => c.status === 'waiting').length));
  }, [owner, tick, side]);

  return (
    <div className="demo">
      <div className="strip">
        <div className="sides" role="tablist" aria-label="Which side to look at">
          <button type="button" role="tab" aria-selected={side === 'shop'} onClick={() => setSide('shop')}>Customer’s view</button>
          <button type="button" role="tab" aria-selected={side === 'desk'} onClick={() => setSide('desk')}>Your dashboard{drafts > 0 && <b>{drafts}</b>}</button>
        </div>
        <p>Example shop, sample data. Nothing is saved.</p>
        {sample && <button type="button" className="ai" aria-pressed={ai} onClick={() => setAi(!ai)}><i />{ai ? 'AI answers on' : 'Turn on AI answers'}</button>}
        <button type="button" className="over" onClick={again}>Start over</button>
      </div>
      <div className="side" hidden={side !== 'shop'} ref={shop} />
      <div className="side" hidden={side !== 'desk'}>{owner && transport && <Dashboard call={owner} transport={transport} base="" tick={tick} />}</div>
    </div>
  );
};

createRoot(document.getElementById('app')!).render(<StrictMode><Demo /></StrictMode>);
