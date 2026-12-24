import { useEffect, useRef, useState } from 'react';
import { allTokens as tokens, type Analytics as Numbers, type Totals } from '../../core/analytics.ts';
import type { Price } from '../../core/types.ts';
import { DOCS, count, useDesk } from '../client.ts';
import { Button, Empty, Face, Field, Icon, Top } from '../ui.tsx';

type Shown = Numbers & { look: boolean };

export const money = (n: number) => (n === 0 ? '$0' : n < 0.01 ? `$${n.toPrecision(1)}` : n >= 1000 ? `$${Math.round(n).toLocaleString('en')}` : `$${n.toFixed(2)}`);
export const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n >= 9950 ? 0 : 1)}K` : String(Math.round(n)));
const part = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

interface Part { name: string; look: '' | 'two' | 'old'; of: (t: Totals) => number }
/** What tokens were, from the bottom of a bar to its top. */
const KINDS: Part[] = [
  { name: 'Read from cache', look: 'old', of: (t) => t.read },
  { name: 'Read new', look: '', of: (t) => t.in + t.write },
  { name: 'Written', look: 'two', of: (t) => t.out },
];
const METRICS: Record<'chats' | 'tokens' | 'cost', { name: string; parts: Part[]; say: (n: number) => string }> = {
  chats: { name: 'Chats', parts: [{ name: 'Bots alone', look: '', of: (t) => t.chats - t.person }, { name: 'With a person', look: 'two', of: (t) => t.person }], say: String },
  tokens: { name: 'Tokens', parts: KINDS, say: short },
  cost: { name: 'Cost', parts: [{ name: 'Cost', look: '', of: (t) => t.cost }], say: money },
};
type Metric = keyof typeof METRICS;

/** The next round number above the highest day. */
const roof = (n: number) => {
  if (!n) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 10].map((k) => k * p).find((k) => k >= n)!;
};

const Chart = ({ days, metric, named }: { days: Numbers['days']; metric: Metric; /** The colours are explained above it already. */ named?: boolean }) => {
  const { name, parts, say } = METRICS[metric];
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const values = days.map((d) => parts.map((p) => p.of(d)));
  const sums = values.map((v) => v.reduce((a, b) => a + b, 0));
  const top = Math.max(metric === 'chats' ? 4 : 0, roof(Math.max(...sums)));
  const every = Math.ceil(days.length / 6);
  const now = at !== null ? days[at] : undefined;
  const many = parts.length > 1;
  if (table) return <><div className="daytable"><table><thead><tr><th>Day</th>{parts.map((p) => <th key={p.name}>{p.name}</th>)}{many && <th>Together</th>}</tr></thead><tbody>{days.map((d, i) => <tr key={d.day}><td>{dayName(d.day)}</td>{values[i].map((v, k) => <td key={k}>{say(v)}</td>)}{many && <td>{say(sums[i])}</td>}</tr>).reverse()}</tbody></table></div><div className="legend"><button type="button" onClick={() => setTable(false)}>As a chart</button></div></>;
  return <>
    <figure className="days" aria-label={`${name} for each day`} tabIndex={0} onMouseLeave={() => setAt(null)} onBlur={() => setAt(null)}
      onKeyDown={(e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); setAt((i) => Math.min(days.length - 1, Math.max(0, (i ?? days.length) + by))); } }}>
      <div className="grid" aria-hidden="true">{[1, 0.5, 0].map((k) => <span key={k} style={{ bottom: `${k * 100}%` }}><i>{say(top * k)}</i></span>)}</div>
      <div className="cols" key={metric}>{days.map((d, i) => <div key={d.day} className={at === i ? 'on' : ''} onMouseEnter={() => setAt(i)}>{parts.map((p, k) => !!values[i][k] && <i key={k} className={p.look} style={{ height: `${(values[i][k] / top) * 100}%` }} />).reverse()}</div>)}</div>
      <div className="when" aria-hidden="true">{days.map((d, i) => <span key={d.day}>{i % every === 0 && <i>{dayName(d.day)}</i>}</span>)}</div>
      {now && <div className="tipbox" role="status" style={{ left: `clamp(96px, ${((at! + 0.5) / days.length) * 100}%, calc(100% - 96px))` }}><b>{dayName(now.day)}</b>{parts.map((p, k) => <span key={k}>{many && <i className={`key ${p.look}`} />}{p.name}<em>{say(values[at!][k])}</em></span>).reverse()}{parts.length > 2 && <span>Together<em>{say(sums[at!])}</em></span>}</div>}
    </figure>
    <div className="legend">{many && !named && parts.map((p) => <span key={p.name}><i className={`key ${p.look}`} />{p.name}</span>)}<button type="button" onClick={() => setTable(true)}>As a table</button></div>
  </>;
};

/** Every token of this time: what kind it was, on which day, and how much a reply takes. */
const Usage = ({ a }: { a: Shown }) => {
  const { state: s, base } = useDesk();
  const [metric, setMetric] = useState<'tokens' | 'cost'>('tokens');
  const all = tokens(a.total);
  const today = a.days.at(-1)!;
  // The demo's visitors of today are only numbers, so there the numbers say it.
  const went = base ? s.aiToday : today.replies;
  const limit = s.settings.dailyLimit;
  const facts: [string, string, string][] = [
    ['Today', short(tokens(today)), a.models.some((m) => m.price) ? money(today.cost) : count(today.replies, 'reply', 'replies')],
    ['For a reply', a.reply ? short(tokens(a.reply)) : '0', a.reply ? `${short(a.reply.out)} of them written` : 'No replies yet'],
    ['For a chat', a.total.chats ? short(a.who.visitors / a.total.chats) : '0', a.total.chats ? `Over ${count(a.total.chats, 'chat')}` : 'No chats yet'],
    ['AI replies today', String(went), limit ? `Of ${limit.toLocaleString('en')} you allow a day` : 'None allowed, see Settings'],
  ];
  return (
    <section className="block usage">
      <header><h2>Token usage</h2>{!!a.total.cost && <div className="tabs" role="group" aria-label="What to show">{(['tokens', 'cost'] as const).map((k) => <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}>{METRICS[k].name}</button>)}</div>}</header>
      {all ? <>
        <div className="kinds">
          <p className="sum"><b>{all.toLocaleString('en')}</b> tokens in {a.days.length} days</p>
          <div className="split" aria-hidden="true">{KINDS.map((k) => !!k.of(a.total) && <i key={k.name} className={k.look} style={{ flexGrow: k.of(a.total) }} />)}</div>
          <ul>{KINDS.map((k) => <li key={k.name}><span><i className={`key ${k.look}`} />{k.name}</span><b>{short(k.of(a.total))}</b><em>{part(k.of(a.total), all)}%</em></li>)}</ul>
        </div>
        <Chart days={a.days} metric={metric} named />
        <dl className="facts">{facts.map(([name, value, note]) => <div key={name}><dt>{name}</dt><dd>{value}</dd><dd>{note}</dd></div>)}</dl>
      </> : <p className="hint">No AI model has answered in this time. Without one, your bots use no tokens and cost nothing.</p>}
    </section>
  );
};

const Tile = ({ name, value, was, now, note, worse }: { name: string; value: string; was?: number; now?: number; note?: string; worse?: boolean }) => {
  const by = was && now !== undefined ? Math.round(((now - was) / was) * 100) : null;
  return <div className="tile"><span>{name}</span><b>{value}</b><i className={by && worse !== undefined ? ((by > 0) === worse ? 'down' : 'up') : ''}>{note ?? (by === null ? 'Nothing to compare yet' : by === 0 ? 'Same as before' : `${Math.abs(by)}% ${by > 0 ? 'more' : 'less'} than before`)}</i></div>;
};

const SOURCES = [['knowledge', 'Your knowledge base'], ['skill', 'Your skills'], ['page', 'What was on the page'], ['general', 'General knowledge'], ['person', 'Your team'], ['none', 'No answer yet']] as const;

const WHO = [['visitors', 'Answers to visitors'], ['owner', 'Your own chats with bots'], ['writing', 'Help with writing']] as const;

const Models = ({ a, reload }: { a: Shown; reload: () => Promise<unknown> }) => {
  const { call, act } = useDesk();
  const [open, setOpen] = useState('');
  const [f, setF] = useState({ in: '', out: '', read: '' });
  const [busy, setBusy] = useState(false);
  const [looked, setLooked] = useState(false);
  const find = async () => {
    setBusy(true);
    const r = await act(() => call('POST', 'prices/find'));
    setBusy(false);
    if (r) { setLooked(true); await reload(); }
  };
  const save = async (model: string, price: Price | { [k: string]: string } | null) => { if (await act(() => call('PUT', 'prices', { model, price }), 'Saved')) { setOpen(''); await reload(); } };
  const edit = (model: string, p: Price | null) => { setOpen(model); setF({ in: p ? String(p.in) : '', out: p ? String(p.out) : '', read: p?.read !== undefined ? String(p.read) : '' }); };
  const unknown = a.models.some((m) => !m.plan && !m.price);
  return (
    <section className="block">
      <header><h2>What each model used</h2>{a.look && <Button icon="get" disabled={busy} onClick={find}>{busy ? 'Looking' : 'Look up prices'}</Button>}</header>
      {unknown && <p className="hint">{a.look && !looked ? 'Some models have no price yet. Look them up in OpenRouter’s public list, or type what your provider charges.' : `${looked ? 'Some are not in the list. ' : ''}Type what your provider charges, and the cost shows up here.`}</p>}
      {a.models.length ? <ul className="used">{a.models.map((m) => (
        <li key={`${m.on}|${m.model}`}>
          <div><b>{m.model}</b><i>{m.on}{m.plan && ', your own subscription'}</i></div>
          <dl><div><dt>Replies</dt><dd>{m.replies.toLocaleString('en')}</dd></div><div><dt>Read</dt><dd>{short(m.in + m.read + m.write)}{!!m.read && <small>{part(m.read, m.in + m.read + m.write)}% from cache</small>}</dd></div><div><dt>Written</dt><dd>{short(m.out)}</dd></div><div><dt>Cost</dt><dd>{m.plan ? 'In your plan' : m.price ? money(m.cost) : 'No price'}</dd></div></dl>
          {!m.plan && (open === m.model ? <form className="pricing" onSubmit={(e) => { e.preventDefault(); void save(m.model, f); }}>
            <p className="hint">In dollars, for a million tokens.</p>
            <div>{([['in', 'Read'], ['out', 'Written'], ['read', 'From cache']] as const).map(([k, label]) => <Field key={k} label={label}>{(id) => <input id={id} type="number" min={0} step="any" inputMode="decimal" value={f[k]} placeholder={k === 'read' ? 'Same' : ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>)}</div>
            <div className="row"><Button look="main" type="submit" disabled={!f.in || !f.out}>Save</Button><Button look="quiet" onClick={() => setOpen('')}>Cancel</Button>{m.price && <Button look="quiet" onClick={() => save(m.model, null)}>Remove the price</Button>}</div>
          </form> : <button type="button" className="price" onClick={() => edit(m.model, m.price)}><Icon name="pencil" size={16} />{m.price ? `${money(m.price.in)} read, ${money(m.price.out)} written, for a million tokens` : 'Set its price'}</button>)}
        </li>))}</ul> : <p className="hint">No AI model has answered yet. Without one, your bots cost nothing.</p>}
    </section>
  );
};

export const Analytics = () => {
  const { state: s, call, go, base } = useDesk();
  const [days, setDays] = useState(30);
  const [a, setA] = useState<Shown | null>(null);
  const [bad, setBad] = useState('');
  const asked = useRef(0);
  const load = async (length = days) => {
    const mine = ++asked.current;
    try { const r = await call('GET', `analytics/${length}`); if (mine === asked.current) { setA(r); setBad(''); } } catch (e) { setBad((e as Error).message); }
  };
  useEffect(() => { void load(days); const t = setInterval(() => document.visibilityState === 'visible' && void load(days), 30_000); return () => clearInterval(t); }, [days]);
  if (!a) return <div className="page"><Top title="Analytics" />{bad ? <Empty title={bad}><Button onClick={() => load()}>Try again</Button></Empty> : null}</div>;
  const t = a.total;
  const alone = t.chats - t.person;
  const was = a.before;
  const used = tokens(t);
  const priced = a.models.some((m) => m.price);
  const mostUsed = Math.max(1, ...WHO.map(([k]) => a.who[k]));
  const most = Math.max(1, ...SOURCES.map(([k]) => a.by[k]));
  const said = t.yes + t.no;
  return (
    <div className="page stats">
      <div className="statshead"><Top title="Analytics" /><div className="tabs" role="group" aria-label="How far back">{[7, 30, 90].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}</div></div>
      {!base && <p className="notice">These are sample numbers, so you can see how it looks after a few weeks.</p>}
      <div className="tilerow">
        <Tile name="Chats" value={t.chats.toLocaleString('en')} now={t.chats} was={was.chats} />
        <Tile name="Bots did alone" value={`${part(alone, t.chats)}%`} note={t.chats ? `${count(t.person, 'chat')} went to a person` : 'No chats yet'} />
        <Tile name="Said it helped" value={said ? `${part(t.yes, said)}%` : 'None yet'} note={said ? `From ${count(said, 'visitor')}` : 'They can say so under an answer'} />
        <Tile name="Tokens" value={short(used)} now={used} was={tokens(was)} worse />
        <Tile name="Cost" value={priced ? money(t.cost) : used ? 'No price' : '$0'} now={t.cost} was={was.cost} worse note={priced ? (t.chats ? `${money(t.cost / t.chats)} for a chat` : undefined) : used ? 'Set your model’s price below' : 'No AI model has answered yet'} />
      </div>
      <Usage a={a} />
      {!!used && <div className="pairs">
        <section className="block"><header><h2>What used them</h2></header>
          <table className="bars"><tbody>{WHO.map(([k, label]) => <tr key={k}><th scope="row">{label}</th><td><i style={{ width: `${(a.who[k] / mostUsed) * 100}%` }} /></td><td>{short(a.who[k])}</td></tr>)}</tbody></table>
        </section>
        <section className="block"><header><h2>Chats that used the most</h2></header>
          {a.top.length ? <ul className="most">{a.top.map((c) => <li key={c.id}><button type="button" onClick={() => go('inbox', c.id)}><Face color={s.bots.find((b) => b.id === c.botId)?.color ?? '#8ba3a6'} size={26} /><span><b>{c.visitor}</b><i>{c.asked}</i></span><em>{short(c.tokens)}</em></button></li>)}</ul> : <p className="hint">Chats from now on are listed here.</p>}
        </section>
      </div>}
      <Models a={a} reload={() => load()} />
      <section className="block">
        <header><h2>Chats</h2></header>
        <Chart days={a.days} metric="chats" />
      </section>
      <div className="pairs">
        <section className="block"><header><h2>Where answers came from</h2></header>
          <table className="bars"><tbody>{SOURCES.map(([k, label]) => <tr key={k}><th scope="row">{label}</th><td><i style={{ width: `${(a.by[k] / most) * 100}%` }} className={k === 'none' ? 'gap' : ''} /></td><td>{a.by[k].toLocaleString('en')}</td></tr>)}</tbody></table>
          {!!s.suggestions.length && <div><Button onClick={() => go('home')}>Fill {count(s.suggestions.length, 'gap')}</Button></div>}
        </section>
        <section className="block"><header><h2>Your bots</h2></header>
          <div className="wide"><table className="grid"><thead><tr><th>Bot</th><th>Chats</th><th>Alone</th><th>Tokens</th>{priced && <th>Cost</th>}</tr></thead><tbody>{a.bots.filter((b) => b.chats || tokens(b)).map((b) => {
            const x = s.bots.find((y) => y.id === b.id);
            return <tr key={b.id}><th scope="row"><Face color={x?.color ?? '#8ba3a6'} size={26} />{x?.name ?? 'Deleted bot'}</th><td>{b.chats}</td><td>{b.chats ? `${part(b.chats - b.person, b.chats)}%` : ''}</td><td>{short(tokens(b))}</td>{priced && <td>{money(b.cost)}</td>}</tr>;
          })}</tbody></table></div>
          {!a.bots.length && <p className="hint">Nobody has asked them anything in this time.</p>}
        </section>
      </div>
      <p className="hint">Days begin at midnight UTC. Deleted chats stay in these numbers, without anything a visitor wrote. <a href={`${DOCS}analytics/`} target="_blank" rel="noopener noreferrer">How it is counted</a></p>
    </div>
  );
};
