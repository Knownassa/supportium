import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DeskContext, ago, broken, count, left, mainOf, moment, oldGroups, waits, type Call, type Desk, type Look, type PageName, type Row, type State } from './client.ts';
import type { Bot } from '../core/types.ts';
import { Switcher, type Place } from './switcher.tsx';
import { Avatar, Button, Empty, Face, Faces, Icon, useGlide } from './ui.tsx';
import { mountChat, type Chat, type Transport } from '../widget/chat.ts';
import { Home } from './pages/home.tsx';
import { Inbox } from './pages/inbox.tsx';
import { Knowledge } from './pages/knowledge.tsx';
import { Bots } from './pages/bots.tsx';
import { Skills } from './pages/skills.tsx';
import { Analytics } from './pages/analytics.tsx';
import { Me } from './pages/me.tsx';
import { Setup } from './pages/setup.tsx';
import { freshOne } from './pages/updates.tsx';
import { Start } from './pages/start.tsx';

const VIEWS = { home: Home, inbox: Inbox, knowledge: Knowledge, bots: Bots, skills: Skills, analytics: Analytics, setup: Setup, me: Me };

export interface DashboardProps {
  call: Call;
  transport: Transport;
  base: string;
  /** Keep the page in the address bar. Off inside the demo. */
  hash?: boolean;
  signOut?: () => void;
  /** The workspaces this person can open. Without them there is only this one. */
  places?: Place[];
  /** Others who use this dashboard on this device. */
  users?: Place[];
  /** The address a teammate opens with their code. */
  joinAt?: (code: string) => string;
  /** Shown above everything else on the first page. */
  notice?: ReactNode;
  /** Shown at the end of Settings. */
  account?: ReactNode;
  /** How this place shows a website to record on. Without it, the owner's own website opens. */
  record?: (code: string) => void;
  /** How this place shows the help center. Without it, its own address opens. */
  openHelp?: (path?: string) => void;
  openChat?: () => void;
  /** Changes when something outside the dashboard changed the data. */
  tick?: number;
  start?: PageName;
  /** Off screen for now, as in the demo while the shop is open. A chat being tried closes with it. */
  away?: boolean;
}

/** When one page fails, the rest of the dashboard stays. */
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render = () => (this.state.failed ? <Empty title="This page could not be shown"><Button onClick={() => this.setState({ failed: false })}>Try again</Button></Empty> : this.props.children);
}

const LOOK = 'supportium:look';
const savedLook = (): Look => {
  try {
    const v = localStorage.getItem(LOOK);
    if (v === 'light' || v === 'auto') return v;
  } catch { /* storage may be blocked */ }
  return 'dark';
};
const roomy = () => matchMedia('(min-width: 1200px)').matches;

const fromHash = (): [PageName, string?] => {
  const [p, id] = location.hash.slice(1).split('/');
  return p in VIEWS ? [p as PageName, id] : ['home'];
};

export const Dashboard = ({ call, transport, base, hash, signOut, places, users, joinAt, notice, account, record, openHelp, openChat, tick, start = 'home', away }: DashboardProps) => {
  const [state, setState] = useState<State | null>(null);
  const [[page, id], setPlace] = useState<[PageName, string?]>(() => (hash ? fromHash() : [start]));
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const [trying, setTrying] = useState<{ door: string; ask?: string } | null>(null);
  const [look, chooseLook] = useState(savedLook);
  const [panel, setPanel] = useState(roomy);
  // On a phone, the list and the open page take turns.
  const [inside, setInside] = useState(() => !!hash && location.hash.length > 1);
  const sheet = useRef<HTMLElement>(null);

  const load = useCallback(async () => setState(await call('GET', 'state')), [call]);
  useEffect(() => {
    load().catch((e) => setToast({ text: e.message, bad: true }));
    const t = setInterval(() => document.visibilityState === 'visible' && load().catch(() => {}), 8000);
    return () => clearInterval(t);
  }, [load, tick]);
  useEffect(() => {
    if (!hash) return;
    const on = () => { setPlace(fromHash()); setInside(location.hash.length > 1); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, [hash]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.bad ? 7000 : 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // On the owner's own server, the browser tab wears the business's icon.
  const icon = state?.settings.brand?.icon;
  useEffect(() => {
    if (!base) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel=icon]');
    const was = link?.href;
    if (link && icon) link.href = icon;
    return () => { if (link && was) link.href = was; };
  }, [icon, base]);

  const go = useCallback((p: PageName, to?: string) => {
    if (hash) location.hash = to ? `${p}/${to}` : p;
    setPlace([p, to]);
    setInside(true);
    if (!roomy()) setPanel(false);
    sheet.current?.scrollTo(0, 0);
  }, [hash]);

  useEffect(() => { if (away) setTrying(null); }, [away]);

  // The real chat, on top of the dashboard, for trying a bot before it goes on a website.
  useEffect(() => {
    if (!trying || !sheet.current) return;
    let chat: Chat | undefined;
    let off = false;
    mountChat({ door: trying.door, transport, scope: sheet.current.parentElement!, onChange: () => void load() }).then((c) => {
      if (off) return c.destroy();
      chat = c;
      c.reset();
      if (trying.ask) void c.ask(trying.ask);
      else c.open();
    }).catch((e) => setToast({ text: e.message, bad: true }));
    return () => {
      off = true;
      chat?.destroy();
    };
  }, [trying, transport, load]);

  const desk = useMemo<Desk | null>(() => state && ({
    state, call, go, id, base, transport, signOut, places, users, notice, account, record, openHelp, openChat, panel, joinAt: joinAt ?? ((code) => `${base}/?join=${code}`), setPanel, look,
    leave: () => { setInside(false); if (hash) history.replaceState(null, '', location.pathname); },
    setLook: (v) => {
      chooseLook(v);
      try { localStorage.setItem(LOOK, v); } catch { /* it still holds until the page is closed */ }
    },
    tryBot: (door, ask) => { setTrying(null); setTimeout(() => setTrying({ door, ask })); },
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
  }), [state, call, go, id, base, transport, signOut, places, users, joinAt, notice, account, record, openHelp, openChat, load, panel, look, hash]);

  if (!desk || !state) return <div className="boot">{toast ? toast.text : <Face color="#c6de41" size={72} />}</div>;
  // A teammate has visitors to answer, and a page about themselves.
  const agent = state.me.role !== 'owner';
  const place = !agent ? page : page === 'setup' || page === 'me' ? 'me' : 'inbox';
  const View = VIEWS[place];
  const first = state.settings.onboarding?.done === false;
  return (
    <DeskContext.Provider value={desk}>
      <div className={`desk ${look} ${inside ? 'inside' : ''}`}>
        {first ? <Start /> : <>
          <Roster state={state} go={go} page={place} id={id} />
          <main ref={sheet}><Safe key={place}><View /></Safe></main>
        </>}
        {toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role={toast.bad ? 'alert' : 'status'}><Icon name={toast.bad ? 'x' : 'check'} />{toast.text}</div>}
      </div>
    </DeskContext.Provider>
  );
};

interface Line { key: string; page: PageName; id?: string; picture: React.ReactNode; name: string; tag?: string; text: string; time?: string; badge?: number; strong?: boolean }

/** The main bot, the other bots and the visitors, listed the way a messaging app lists people. */
const Roster = ({ state: s, go, page, id }: { state: State; go: Desk['go']; page: PageName; id?: string }) => {
  const agent = s.me.role !== 'owner';
  const [tab, setTab] = useState<'team' | 'visitors' | 'tickets'>(agent ? 'tickets' : page === 'inbox' ? 'visitors' : 'team');
  const lines = useGlide<HTMLDivElement>(`${page}/${id}/${tab}`);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (page === 'inbox') setTab((t) => (t === 'team' ? 'visitors' : t)); else if (page === 'bots' || page === 'home') setTab('team'); }, [page]);
  const bot = (b: string) => s.bots.find((x) => x.id === b);
  const who = (p: string) => s.people.find((x) => x.id === p);
  const waiting = s.conversations.filter(waits);
  const need = waiting.length + s.suggestions.length + broken(s).length;

  const line = (b: Bot | undefined, door: string, inGroup?: string[]): Pick<Line, 'text' | 'time' | 'badge'> => {
    const mine = s.conversations.filter((c) => (inGroup ? c.door === door : c.botId === door));
    const now = mine[0];
    return {
      text: now ? `${now.visitor}: ${now.last}` : (b?.role ?? 'No visitors yet'),
      time: now && ago(now.updatedAt),
      badge: inGroup ? 0 : mine.filter(waits).length + s.suggestions.filter((d) => d.botId === door).length,
    };
  };
  const main = mainOf(s);
  const home: Line = { key: 'home', page: 'home', picture: <Face color={main?.color ?? '#c6de41'} size={46} />, name: main?.name ?? 'Supportium', tag: 'Main bot', text: need ? `${count(need, 'thing')} ${need === 1 ? 'needs' : 'need'} you` : 'Nothing needs you right now', badge: need };
  const groups: Line[] = oldGroups(s).map((g) => ({ key: g.id, page: 'bots', id: g.id, name: g.name, tag: 'Group', picture: <Faces bots={g.memberIds.map((m) => bot(m)!).filter(Boolean)} />, ...line(undefined, g.id, g.memberIds) }));
  const bots: Line[] = s.bots.filter((b) => b.id !== main?.id).map((b) => ({ key: b.id, page: 'bots', id: b.id, name: b.name, tag: b.off ? 'Resting' : '', picture: <Face color={b.color} size={46} />, ...line(b, b.id) }));
  const rank = { waiting: 0, person: 1, bot: 2, solved: 2 };
  const visitors: Line[] = [...s.conversations].sort((a, b) => (a.snoozed ? 2 : rank[a.status]) - (b.snoozed ? 2 : rank[b.status]) || b.updatedAt.localeCompare(a.updatedAt)).map((c) => ({
    key: c.id, page: 'inbox', id: c.id, name: c.visitor, picture: c.status === 'person' && who(c.personId) ? <Avatar p={who(c.personId)!} size={46} /> : <Face color={bot(c.botId)?.color ?? '#c6de41'} size={46} />, tag: c.snoozed ? 'Snoozed' : c.calls.includes(s.me.id) ? 'Needs you' : c.status === 'waiting' ? `Ticket #${c.ticket}${c.until && Date.parse(c.until) - Date.now() < 864e5 ? `, ${left(c.until)} left` : ''}` : c.expired ? 'Expired' : c.status === 'person' ? (c.personId === s.me.id ? 'With you' : `With ${who(c.personId)?.name.split(' ')[0] ?? 'your team'}`) : '', text: c.last, time: ago(c.updatedAt), strong: waits(c) || c.calls.includes(s.me.id),
  }));

  // The same chats, listed by what they are about and who has them.
  const open = s.conversations.filter((c) => c.ticket && (c.status === 'waiting' || c.status === 'person'));
  const ticket = (c: Row): Line => ({
    key: c.id, page: 'inbox', id: c.id, name: c.about || c.last || 'They asked for a person',
    picture: c.status === 'person' && who(c.personId) ? <Avatar p={who(c.personId)!} size={46} /> : <span className={`sq tick ${c.status}`}><Icon name="ticket" size={22} /></span>,
    text: [c.snoozed && `Until ${moment(c.snoozed)}`, c.calls.includes(s.me.id) && 'Needs you', c.back && (c.calls.includes(s.me.id) ? 'back from snooze' : 'Back from snooze'), `#${c.ticket}`, c.visitor, c.status === 'person' && c.personId !== s.me.id && `with ${who(c.personId)?.name.split(' ')[0] ?? 'your team'}`, c.until && `${left(c.until)} left`, c.expired && 'expired'].filter(Boolean).join(', '), time: ago(c.updatedAt),
  });
  const tickets: [string, Row[]][] = [['Waiting for a person', waiting.filter((c) => c.ticket)], ['With you', open.filter((c) => !c.snoozed && c.status === 'person' && c.personId === s.me.id)], ['With your team', open.filter((c) => !c.snoozed && c.status === 'person' && c.personId !== s.me.id)], ['Snoozed', open.filter((c) => c.snoozed).sort((a, b) => a.snoozed.localeCompare(b.snoozed))], ['Closed', s.conversations.filter((c) => c.ticket && !open.includes(c))]];

  const words = q.trim().toLowerCase();
  const hit = (...t: string[]) => t.some((x) => x.toLowerCase().includes(words));
  const small = (name: string) => <span className="sq"><Icon name={name} size={22} /></span>;
  const found: Line[] = words ? [
    ...(agent ? [] : [...[home].filter((l) => hit(l.name)), ...groups.filter((l) => hit(l.name)), ...bots.filter((l) => hit(l.name, bot(l.id!)!.role))]),
    ...s.articles.filter((a) => hit(a.title, a.body)).map((a): Line => ({ key: a.id, page: 'knowledge', id: a.id, name: a.title, text: 'Article', picture: small('knowledge') })),
    ...s.skills.filter((k) => hit(k.name, k.when)).map((k): Line => ({ key: k.id, page: 'skills', id: k.id, name: k.name, text: 'Skill', picture: small('skills') })),
    ...visitors.filter((l) => hit(l.name, l.text, l.tag ?? '')),
  ].slice(0, 14) : [];

  const row = (l: Line) => (
    <button key={l.key} type="button" className="line" aria-current={(l.key === 'home' ? page === 'home' || (page === 'bots' && id === s.mainId) : l.page === page && l.id === id) ? 'page' : undefined} onClick={() => { setQ(''); go(l.page, l.id); }}>
      {l.picture}
      <span><b><span>{l.name}</span>{l.tag && <em className={l.strong ? 'strong' : ''}>{l.tag}</em>}</b><i>{l.text}</i></span>
      <small>{l.time && <time>{l.time}</time>}{!!l.badge && <strong key={l.badge} aria-label={`${count(l.badge, 'thing')} to look at`}>{l.badge}</strong>}</small>
    </button>
  );
  const add = (page: PageName) => { setAdding(false); go(page, page === 'home' ? `new${Date.now() % 1e6}` : 'new'); };
  return (
    <nav className="roster" aria-label="Bots and visitors">
      <div className="rhead">
        <search className="find"><Icon name="search" size={19} /><input id="find" type="search" placeholder="Search" aria-label="Search everything" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) { setQ(''); go(found[0].page, found[0].id); } if (e.key === 'Escape') setQ(''); }} /></search>
        {!agent && <Button icon="plus" aria-label="New bot" aria-expanded={adding} onClick={() => setAdding(!adding)} />}
        {adding && <div className="menu"><button type="button" onClick={() => add('home')}><Face color={main?.color ?? '#c6de41'} size={30} /><span><b>{main?.name} writes it</b><i>You say what it is for</i></span></button>
          <button type="button" onClick={() => add('bots')}><span className="sq mini"><Icon name="pencil" size={17} /></span><span><b>Write it yourself</b><i>Every setting, one by one</i></span></button></div>}
      </div>
      {words ? <div className="lines found">{found.map(row)}{!found.length && <p className="calm">Nothing matches “{q}”.</p>}</div> : <>
        <div className="tabs" role="tablist" aria-label="What to list">
          {([['team', 'Bots'], ['visitors', 'Visitors'], ['tickets', 'Tickets']] as const).map(([t, label]) => (t !== 'team' || !agent) && <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{label}{t === 'tickets' && !!waiting.length && <strong>{waiting.length}</strong>}</button>)}
        </div>
        <div className="lines glide" ref={lines} key={tab}>
          {tab === 'team' && !agent ? <>{row(home)}<h2>{main?.name ?? 'It'} brings in</h2>{bots.map(row)}{!bots.length && <p className="calm">No other bots yet. Tell {main?.name} what a new one should look after.</p>}{!!groups.length && <h2>Older groups</h2>}{groups.map(row)}</> : tab === 'tickets' ? tickets.some(([, l]) => l.length) ? tickets.map(([title, l]) => !!l.length && [<h2 key={title}>{title}</h2>, ...l.map((c) => row(ticket(c)))]) : <p className="calm">No tickets yet. When a visitor asks for a person, their ticket shows up here.</p> : visitors.length ? visitors.map(row) : <p className="calm">No visitors yet. {agent ? 'When someone asks for a person, their ticket shows up here.' : 'Every chat from your website shows up here.'}</p>}
        </div>
      </>}
      <div className="rfoot">
        {!agent && <div className="dock">{([['knowledge', 'Knowledge'], ['skills', 'Skills'], ['analytics', 'Analytics'], ['setup', 'Settings']] as [PageName, string][]).map(([p, label]) => <button key={p} type="button" aria-current={page === p ? 'page' : undefined} onClick={() => go(p)}><Icon name={p} size={21} />{p === 'setup' && freshOne(s) && <i className="fresh" title="A newer Supportium is out" />}{label}</button>)}</div>}
        <Switcher page={page} />
      </div>
    </nav>
  );
};
