// The website in one page: the landing page, the example shop as a customer sees it,
// and the owner's dashboard. The address decides which one shows.

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans/index.css';
import '../dashboard/styles.css';
import './site.css';
import './landing.css';
import { DEFAULT_SETTINGS } from '../core/api.ts';
import { helpScript, helpStyle } from '../core/help.ts';
import type { Model } from '../core/model.ts';
import { blank } from '../core/seed.ts';
import type { Person } from '../core/types.ts';
import { Dashboard } from '../dashboard/app.tsx';
import { Avatar } from '../dashboard/ui.tsx';
import { Gate } from '../dashboard/gate.tsx';
import { mountChat, type Chat } from '../widget/chat.ts';
import { openExample } from './example-data.ts';
import { startLanding } from './landing-live.ts';
import { findSample, sampleModel, type Sample } from './sample.ts';
import { mountShop, shopCss } from './shop.ts';
import { openTab, type Tab } from './tab.ts';

type View = 'home' | 'shop' | 'demo' | 'start' | 'help' | 'chat';
const view = (): View => (/^#help(\/|$)/.test(location.hash) ? 'help' : (['shop', 'demo', 'start', 'chat'] as const).find((v) => location.hash === `#${v}`) ?? 'home');
// The demo was at #dashboard until 1.1. Links from then still work.
const moved = () => { if (location.hash === '#dashboard') location.replace('#demo'); };
moved();
addEventListener('hashchange', moved);
const watch = (on: () => void) => {
  addEventListener('hashchange', on);
  return () => removeEventListener('hashchange', on);
};

const shopStyle = document.createElement('style');
shopStyle.textContent = shopCss;
document.head.append(shopStyle);

const forget = () => {
  try { localStorage.removeItem('supportium:main'); } catch { /* storage may be blocked */ }
};

const Example = () => {
  const [round, setRound] = useState(0);
  return <Stage key={round} again={() => { forget(); setRound(round + 1); }} />;
};

const SAID: Record<View, string> = {
  home: '', shop: 'An example shop, the way its customers see it.', demo: 'The shop owner’s side, with sample data.', start: 'What a new owner sees first.', help: 'The public help center, made from the shop’s articles.', chat: 'The shop’s chat as a page, for a mobile app.',
};
const NOBODY = { name: 'Rupa Akter', email: 'rupa@nouka.example', password: 'an example password' };

/** A Supportium that nobody has used yet: sign up, then the first steps. */
const Fresh = ({ away }: { away: boolean }) => {
  const [tab] = useState(() => openTab((store) => blank(store, new Date().toISOString(), DEFAULT_SETTINGS)));
  const [inside, setInside] = useState(false);
  const owner = useCallback((method: string, path: string, body?: unknown) => tab.call(method, `/api/owner/${path}`, body, undefined, true), [tab]);
  if (!inside) return <Gate me={{ ready: false, signedIn: false, kept: false, byEmail: false }} sample={NOBODY} send={async () => {}} done={() => setInside(true)} />;
  return <Dashboard call={owner} transport={tab.transport} base="" away={away} />;
};

const hash = () => location.hash;
/** The public help center. On a real server these are plain pages of their own. */
const HelpCenter = ({ tab }: { tab: Tab }) => {
  const at = useSyncExternalStore(watch, hash);
  const box = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  const here = /^#help(\/|$)/.test(at);
  useEffect(() => setQ(''), [at]);
  useEffect(() => {
    if (!here || !box.current) return;
    const root = box.current.shadowRoot ?? box.current.attachShadow({ mode: 'open' });
    const page = tab.help.page(at.replace(/^#help\/?/, ''), q);
    root.innerHTML = `<style>:host{display:block;height:100%;overflow:auto}${helpStyle}</style>${page?.html ?? '<div class="help"><main><div class="in"><div class="plain"><h1>This help center is switched off</h1><p class="about">Switch it on in the demo, under Settings, Help center.</p></div></div></main></div>'}`;
    box.current.scrollTop = 0;
    helpScript(root, tab.help.hits, tab.help.vote);
    root.querySelector('form')?.addEventListener('submit', (e) => { e.preventDefault(); setQ(root.querySelector('input')!.value); if (location.hash !== '#help') location.hash = 'help'; });
    for (const a of root.querySelectorAll<HTMLAnchorElement>('.toc a')) a.addEventListener('click', (e) => { e.preventDefault(); root.getElementById(decodeURIComponent(a.hash.slice(1)))?.scrollIntoView({ behavior: 'smooth' }); });
  }, [at, q, here, tab]);
  return <div ref={box} className="helpcenter" />;
};

/** The chat as a page, the way a mobile app of the shop would show it. */
const ChatPage = ({ tab }: { tab: Tab }) => {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let chat: Chat | undefined;
    let off = false;
    void mountChat({ door: 'main', transport: tab.transport, scope: box.current!, into: box.current!, fill: box.current! }).then((c) => { chat = c; if (off) c.destroy(); });
    return () => { off = true; chat?.destroy(); };
  }, [tab]);
  return <div className="phone"><div ref={box} /></div>;
};

const Stage = ({ again }: { again: () => void }) => {
  const at = useSyncExternalStore(watch, view);
  const [tab, setTab] = useState<Tab | null>(null);
  const [sample, setSample] = useState<Sample | null>(null);
  const [ai, setAi] = useState(false);
  const [tick, setTick] = useState(0);
  const shop = useRef<HTMLDivElement>(null);
  const chat = useRef<Chat | null>(null);
  const model = useRef<Model | null>(null);
  model.current = ai && sample ? sampleModel(sample) : null;

  useEffect(() => {
    let off = false;
    void openExample(() => model.current).then((t) => !off && setTab(t));
    void findSample().then((s) => !off && s && setSample(() => s));
    return () => { off = true; };
  }, []);

  useEffect(() => {
    if (!tab || !shop.current) return;
    const el = shop.current;
    const page = document.createElement('div');
    page.className = 'shoppage';
    el.replaceChildren(page);
    mountShop(page);
    forget();
    let off = false;
    void mountChat({ door: 'main', transport: tab.transport, scope: page, into: el, onChange: () => setTick((t) => t + 1) }).then((c) => {
      if (off) return c.destroy();
      chat.current = c;
      if (innerWidth > 700) c.open();
    });
    return () => { off = true; chat.current?.destroy(); chat.current = null; };
  }, [tab]);

  // On a real website the dashboard opens it in a new tab. Here the shop is next door.
  const record = useCallback((code: string) => { location.hash = 'shop'; void chat.current?.record(code); }, []);
  const openHelp = useCallback((path = '') => { location.hash = `help${path && `/${path}`}`; }, []);
  const openChat = useCallback(() => { location.hash = 'chat'; }, []);
  // The demo shows what each person of the shop sees. On a real server they log in.
  const [as, setAs] = useState('');
  const [crew, setCrew] = useState<Person[]>([]);
  useEffect(() => { void tab?.call('GET', '/api/owner/state', undefined, undefined, true).then((s) => setCrew(s.people.filter((p: Person) => p.role !== 'slack'))); }, [tab, tick]);
  const users = crew.map((p) => ({ id: p.id, name: p.name, about: p.position || (p.role === 'owner' ? 'Owner' : 'Answers visitors'), picture: <Avatar p={p} size={34} />, here: p.id === (as || 'per_owner'), open: () => setAs(p.role === 'owner' ? '' : p.id) }));
  const owner = useMemo(() => tab && ((method: string, path: string, body?: unknown) => tab.call(method, `/api/owner/${path}`, body, undefined, as || true).then((r) => { if (method === 'PUT' && path === 'brand') chat.current?.dye(r.color); return r; })), [tab, as]);
  return (
    <div className="stage">
      <div className="strip">
        <a className="back" href="#"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m14.5 5-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>Supportium</a>
        <b className="tag">Demo</b>
        <p>{SAID[at]} Nothing is saved.</p>
        {at !== 'start' && sample && <button type="button" className="ai" aria-pressed={ai} onClick={() => setAi(!ai)}><i />{ai ? 'AI answers on' : 'Turn on AI answers'}</button>}
        {at === 'demo' && <a href="#start">First steps</a>}
        {(at === 'help' || at === 'chat') && <a href="#demo">Back to the dashboard</a>}
        {at === 'start' && <a href="#demo">See a full one</a>}
        <button type="button" onClick={again}>Start over</button>
      </div>
      <div className="side" hidden={at !== 'shop'} ref={shop} />
      <div className="side" hidden={at !== 'demo'}>{tab && owner && <Dashboard key={as} users={users} call={owner} transport={tab.transport} base="" tick={tick} record={record} openHelp={openHelp} openChat={openChat} away={at !== 'demo'} />}</div>
      <div className="side" hidden={at !== 'help'}>{tab && <HelpCenter tab={tab} />}</div>
      {at === 'chat' && <div className="side">{tab && <ChatPage tab={tab} />}</div>}
      <div className="side" hidden={at !== 'start'}><Fresh away={at !== 'start'} /></div>
    </div>
  );
};

const landing = document.getElementById('landing')!;
const app = document.getElementById('app')!;
const live = startLanding(landing);
let root: Root | undefined;
let scrolled = 0;
let last: View = 'home';

const show = () => {
  const now = view();
  if (last === 'home' && now !== 'home') scrolled = scrollY;
  landing.hidden = now !== 'home';
  app.hidden = now === 'home';
  document.documentElement.dataset.view = now;
  document.title = now === 'shop' ? 'Example shop, Supportium' : now === 'demo' ? 'Demo, Supportium' : now === 'start' ? 'First steps, Supportium' : now === 'help' ? 'Example help center, Supportium' : now === 'chat' ? 'Example chat page, Supportium' : 'Supportium';
  if (now !== 'home' && !root) {
    root = createRoot(app);
    root.render(<StrictMode><Example /></StrictMode>);
  }
  if (now === 'home' && last !== 'home') {
    live.measure();
    if (!location.hash) scrollTo({ top: scrolled, behavior: 'instant' });
  }
  last = now;
};
addEventListener('hashchange', show);
show();
