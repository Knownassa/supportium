import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeskContext, count, type Call, type Desk, type PageName, type State } from './client.ts';
import { Face, Icon } from './ui.tsx';
import { mountChat, type Chat, type Transport } from '../widget/chat.ts';
import { Home } from './pages/home.tsx';
import { Inbox } from './pages/inbox.tsx';
import { Learning } from './pages/learning.tsx';
import { Knowledge } from './pages/knowledge.tsx';
import { Bots } from './pages/bots.tsx';
import { Skills } from './pages/skills.tsx';
import { Setup } from './pages/setup.tsx';

const PAGES: [PageName, string][] = [
  ['home', 'Home'], ['inbox', 'Inbox'], ['learning', 'Learning'], ['knowledge', 'Knowledge'], ['bots', 'Bots'], ['skills', 'Skills'], ['setup', 'Settings'],
];
const VIEWS = { home: Home, inbox: Inbox, learning: Learning, knowledge: Knowledge, bots: Bots, skills: Skills, setup: Setup };

export interface DashboardProps {
  call: Call;
  transport: Transport;
  base: string;
  /** Keep the page in the address bar. Off inside the demo. */
  hash?: boolean;
  signOut?: () => void;
  /** Changes when something outside the dashboard changed the data. */
  tick?: number;
  start?: PageName;
}

const fromHash = (): [PageName, string?] => {
  const [p, id] = location.hash.slice(1).split('/');
  return p in VIEWS ? [p as PageName, id] : ['home'];
};

export const Dashboard = ({ call, transport, base, hash, signOut, tick, start = 'home' }: DashboardProps) => {
  const [state, setState] = useState<State | null>(null);
  const [[page, id], setPlace] = useState<[PageName, string?]>(() => (hash ? fromHash() : [start]));
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const [trying, setTrying] = useState<string | null>(null);
  const sheet = useRef<HTMLElement>(null);

  const load = useCallback(async () => setState(await call('GET', 'state')), [call]);
  useEffect(() => {
    load().catch((e) => setToast({ text: e.message, bad: true }));
    const t = setInterval(() => document.visibilityState === 'visible' && load().catch(() => {}), 8000);
    return () => clearInterval(t);
  }, [load, tick]);
  useEffect(() => {
    if (!hash) return;
    const on = () => setPlace(fromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, [hash]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.bad ? 7000 : 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const go = useCallback((p: PageName, to?: string) => {
    if (hash) location.hash = to ? `${p}/${to}` : p;
    setPlace([p, to]);
    sheet.current?.scrollTo(0, 0);
  }, [hash]);

  // The real chat, on top of the dashboard, for trying a bot before it goes on a website.
  useEffect(() => {
    if (!trying || !sheet.current) return;
    let chat: Chat | undefined;
    let off = false;
    mountChat({ door: trying, transport, scope: sheet.current.parentElement!, onChange: () => void load() }).then((c) => {
      if (off) return c.destroy();
      chat = c;
      c.reset();
      c.open();
    }).catch((e) => setToast({ text: e.message, bad: true }));
    return () => {
      off = true;
      chat?.destroy();
    };
  }, [trying, transport, load]);

  const desk = useMemo<Desk | null>(() => state && ({
    state, call, go, id, base, transport, signOut,
    tryBot: (door) => { setTrying(null); setTimeout(() => setTrying(door)); },
    act: async (what, said) => {
      try {
        const r = await what();
        await load();
        if (said) setToast({ text: said });
        return r ?? {};
      } catch (e) {
        setToast({ text: (e as Error).message, bad: true });
        return null;
      }
    },
  }), [state, call, go, id, base, transport, signOut, load]);

  if (!desk || !state) return <div className="boot">{toast ? toast.text : <Face color="#c6de41" size={72} />}</div>;
  const waiting = state.conversations.filter((c) => c.status === 'waiting').length;
  const badge: Partial<Record<PageName, number>> = { inbox: waiting, learning: state.suggestions.length };
  const View = VIEWS[page];

  return (
    <DeskContext.Provider value={desk}>
      <div className="desk">
        <nav aria-label="Main">
          {PAGES.map(([p, label]) => (
            <button key={p} type="button" aria-current={p === page ? 'page' : undefined} onClick={() => go(p)}>
              <Icon name={p} size={22} /><span>{label}</span>{!!badge[p] && <b aria-label={count(badge[p], 'item')}>{badge[p]}</b>}
            </button>
          ))}
          <div className="brand"><Face color="#c6de41" size={42} /><span>Supportium</span></div>
        </nav>
        <header><div className="biz">{state.settings.company || 'Your support desk'}</div><Finder state={state} go={go} /></header>
        <main ref={sheet}><View key={page} /></main>
        {toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role={toast.bad ? 'alert' : 'status'}><Icon name={toast.bad ? 'x' : 'check'} />{toast.text}</div>}
      </div>
    </DeskContext.Provider>
  );
};

const Finder = ({ state: s, go }: { state: State; go: Desk['go'] }) => {
  const [q, setQ] = useState('');
  const words = q.trim().toLowerCase();
  const hit = (t: string) => t.toLowerCase().includes(words);
  const found: [PageName, string, string, string][] = words ? [
    ...s.articles.filter((a) => hit(a.title) || hit(a.body)).map((a) => ['knowledge', a.id, a.title, 'Article'] as [PageName, string, string, string]),
    ...s.bots.filter((b) => hit(b.name) || hit(b.role)).map((b) => ['bots', b.id, b.name, 'Bot'] as [PageName, string, string, string]),
    ...s.groups.filter((b) => hit(b.name)).map((b) => ['bots', b.id, b.name, 'Group'] as [PageName, string, string, string]),
    ...s.skills.filter((b) => hit(b.name) || hit(b.when)).map((b) => ['skills', b.id, b.name, 'Skill'] as [PageName, string, string, string]),
    ...s.conversations.filter((c) => hit(c.visitor) || hit(c.last)).map((c) => ['inbox', c.id, `${c.visitor}: ${c.last}`, 'Chat'] as [PageName, string, string, string]),
  ].slice(0, 8) : [];
  const pick = (f: (typeof found)[number]) => { setQ(''); go(f[0], f[1]); };
  return (
    <search className="find">
      <Icon name="search" />
      <input id="find" type="search" placeholder="Search" aria-label="Search everything" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) pick(found[0]); if (e.key === 'Escape') setQ(''); }} />
      {words && <ul>{found.length ? found.map((f) => <li key={f[0] + f[1]}><button type="button" onClick={() => pick(f)}><span>{f[2]}</span><i>{f[3]}</i></button></li>) : <li className="none">Nothing matches “{q}”.</li>}</ul>}
    </search>
  );
};
