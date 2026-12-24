// The website in one page: the landing page, the example shop as a customer sees it,
// and the owner's dashboard. The address decides which one shows.

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans/index.css';
import '../dashboard/styles.css';
import './site.css';
import './landing.css';
import type { Model } from '../core/model.ts';
import { Dashboard } from '../dashboard/app.tsx';
import { mountChat, type Chat } from '../widget/chat.ts';
import { openExample } from './example-data.ts';
import { startLanding } from './landing-live.ts';
import { findSample, sampleModel, type Sample } from './sample.ts';
import { mountShop, shopCss } from './shop.ts';
import type { Tab } from './tab.ts';

type View = 'home' | 'shop' | 'demo';
const view = (): View => (location.hash === '#shop' ? 'shop' : location.hash === '#demo' ? 'demo' : 'home');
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
  try { localStorage.removeItem('supportium:grp_front'); } catch { /* storage may be blocked */ }
};

const Example = () => {
  const [round, setRound] = useState(0);
  return <Stage key={round} again={() => { forget(); setRound(round + 1); }} />;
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
    void mountChat({ door: 'grp_front', transport: tab.transport, scope: page, into: el, onChange: () => setTick((t) => t + 1) }).then((c) => {
      if (off) return c.destroy();
      chat.current = c;
      if (innerWidth > 700) c.open();
    });
    return () => { off = true; chat.current?.destroy(); chat.current = null; };
  }, [tab]);

  // On a real website the dashboard opens it in a new tab. Here the shop is next door.
  const record = useCallback((code: string) => { location.hash = 'shop'; void chat.current?.record(code); }, []);
  const owner = useMemo(() => tab && ((method: string, path: string, body?: unknown) => tab.call(method, `/api/owner/${path}`, body, undefined, true)), [tab]);
  return (
    <div className="stage">
      <div className="strip">
        <a className="back" href="#"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m14.5 5-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>Supportium</a>
        <b className="tag">Demo</b>
        <p>{at === 'shop' ? 'An example shop, the way its customers see it.' : 'The shop owner’s side, with sample data.'} Nothing is saved.</p>
        {sample && <button type="button" className="ai" aria-pressed={ai} onClick={() => setAi(!ai)}><i />{ai ? 'AI answers on' : 'Turn on AI answers'}</button>}
        <button type="button" onClick={again}>Start over</button>
      </div>
      <div className="side" hidden={at === 'demo'} ref={shop} />
      <div className="side" hidden={at !== 'demo'}>{tab && owner && <Dashboard call={owner} transport={tab.transport} base="" tick={tick} record={record} />}</div>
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
  document.title = now === 'shop' ? 'Example shop, Supportium' : now === 'demo' ? 'Demo, Supportium' : 'Supportium';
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
