import { useEffect, useMemo, useRef, useState } from 'react';
import { guessTokens, type Analytics as Numbers, type Listed, type Totals } from '../../core/analytics.ts';
import type { Price } from '../../core/types.ts';
import { DOCS, count, useDesk } from '../client.ts';
import { Button, Empty, Face, Field, Icon, Top } from '../ui.tsx';

type Shown = Numbers & { look: boolean };

export const money = (n: number) => (n === 0 ? '$0' : n < 0.01 ? `$${n.toPrecision(1)}` : n >= 1000 ? `$${Math.round(n).toLocaleString('en')}` : `$${n.toFixed(2)}`);
export const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n >= 1e4 ? 0 : 1)}K` : String(Math.round(n)));
const tokens = (t: { in: number; out: number; read: number; write: number }) => t.in + t.out + t.read + t.write;
const part = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const METRICS = {
  chats: { name: 'Chats', a: 'Bots alone', b: 'With a person', of: (t: Totals) => [t.chats - t.person, t.person], say: (n: number) => String(n) },
  tokens: { name: 'Tokens', a: 'Read', b: 'Written', of: (t: Totals) => [t.in + t.read + t.write, t.out], say: short },
  cost: { name: 'Cost', a: 'Cost', b: '', of: (t: Totals) => [t.cost, 0], say: money },
} as const;
type Metric = keyof typeof METRICS;

/** The next round number above the highest day. */
const roof = (n: number) => {
  if (!n) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 10].map((k) => k * p).find((k) => k >= n)!;
};

const Chart = ({ days, metric }: { days: Numbers['days']; metric: Metric }) => {
  const m = METRICS[metric];
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const values = days.map((d) => m.of(d));
  const top = Math.max(metric === 'chats' ? 4 : 0, roof(Math.max(...values.map(([a, b]) => a + b))));
  const every = Math.ceil(days.length / 6);
  const now = at !== null ? days[at] : undefined;
  if (table) return <><div className="daytable"><table><thead><tr><th>Day</th><th>{m.a}</th>{m.b && <th>{m.b}</th>}</tr></thead><tbody>{days.map((d, i) => <tr key={d.day}><td>{dayName(d.day)}</td><td>{m.say(values[i][0])}</td>{m.b && <td>{m.say(values[i][1])}</td>}</tr>).reverse()}</tbody></table></div><Button look="quiet" onClick={() => setTable(false)}>Show the chart</Button></>;
  return <>
    <figure className="days" aria-label={`${m.name} for each day`} tabIndex={0} onMouseLeave={() => setAt(null)} onBlur={() => setAt(null)}
      onKeyDown={(e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); setAt((i) => Math.min(days.length - 1, Math.max(0, (i ?? days.length) + by))); } }}>
      <div className="grid" aria-hidden="true">{[1, 0.5, 0].map((k) => <span key={k} style={{ bottom: `${k * 100}%` }}><i>{m.say(top * k)}</i></span>)}</div>
      <div className="cols" key={metric}>{days.map((d, i) => {
        const [a, b] = values[i];
        return <div key={d.day} className={at === i ? 'on' : ''} onMouseEnter={() => setAt(i)}>{!!b && <i className="two" style={{ height: `${(b / top) * 100}%` }} />}{!!a && <i style={{ height: `${(a / top) * 100}%` }} />}</div>;
      })}</div>
      <div className="when" aria-hidden="true">{days.map((d, i) => <span key={d.day}>{i % every === 0 && <i>{dayName(d.day)}</i>}</span>)}</div>
      {now && <div className="tipbox" role="status" style={{ left: `clamp(80px, ${((at! + 0.5) / days.length) * 100}%, calc(100% - 80px))` }}><b>{dayName(now.day)}</b>{m.b ? <><span><i className="key" />{m.a}<em>{m.say(values[at!][0])}</em></span><span><i className="key two" />{m.b}<em>{m.say(values[at!][1])}</em></span></> : <span>{m.a}<em>{m.say(values[at!][0])}</em></span>}</div>}
    </figure>
    <div className="legend">{m.b && <><span><i className="key" />{m.a}</span><span><i className="key two" />{m.b}</span></>}<button type="button" onClick={() => setTable(true)}>As a table</button></div>
  </>;
};

const Tile = ({ name, value, was, now, note, worse }: { name: string; value: string; was?: number; now?: number; note?: string; worse?: boolean }) => {
  const by = was && now !== undefined ? Math.round(((now - was) / was) * 100) : null;
  return <div className="tile"><span>{name}</span><b>{value}</b><i className={by && worse !== undefined ? ((by > 0) === worse ? 'down' : 'up') : ''}>{note ?? (by === null ? 'Nothing to compare yet' : by === 0 ? 'Same as before' : `${Math.abs(by)}% ${by > 0 ? 'more' : 'less'} than before`)}</i></div>;
};

const SOURCES = [['knowledge', 'Your knowledge base'], ['skill', 'Your skills'], ['page', 'What was on the page'], ['general', 'General knowledge'], ['person', 'Your team'], ['none', 'No answer yet']] as const;

const Models = ({ a, reload, list, setList }: { a: Shown; reload: () => Promise<unknown>; list: Listed[]; setList: (l: Listed[]) => void }) => {
  const { call, act } = useDesk();
  const [open, setOpen] = useState('');
  const [f, setF] = useState({ in: '', out: '', read: '' });
  const [busy, setBusy] = useState(false);
  const find = async () => {
    setBusy(true);
    const r = await act(() => call('POST', 'prices/find'));
    setBusy(false);
    if (r) { setList(r.list); await reload(); }
  };
  const save = async (model: string, price: Price | { [k: string]: string } | null) => { if (await act(() => call('PUT', 'prices', { model, price }), 'Saved')) { setOpen(''); await reload(); } };
  const edit = (model: string, p: Price | null) => { setOpen(model); setF({ in: p ? String(p.in) : '', out: p ? String(p.out) : '', read: p?.read !== undefined ? String(p.read) : '' }); };
  const unknown = a.models.some((m) => !m.plan && !m.price);
  return (
    <section className="block">
      <header><h2>What each model used</h2>{a.look && <Button icon="get" disabled={busy} onClick={find}>{busy ? 'Looking' : 'Look up prices'}</Button>}</header>
      {unknown && <p className="hint">{a.look ? 'Some models have no price yet. Look them up in OpenRouter’s public list, or type what your provider charges.' : 'Type what your provider charges, and the cost shows up here.'}</p>}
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
      {!!list.length && <p className="hint">{list.length} prices are ready for the calculator below. They come from OpenRouter, and your provider may charge something else.</p>}
    </section>
  );
};

interface Compared { model: string; in: string; out: string; read: string }
const text = (p?: Price) => ({ in: p ? String(p.in) : '', out: p ? String(p.out) : '', read: p?.read !== undefined ? String(p.read) : '' });

/** What a month would cost, with other models side by side. */
const Calculator = ({ a, list }: { a: Shown; list: Listed[] }) => {
  const { state: s } = useDesk();
  const known = useMemo(() => new Map<string, Price>([...list.map((x): [string, Price] => [x.id, x]), ...Object.entries(s.settings.prices ?? {})]), [list, s.settings.prices]);
  const read = a.reply && a.reply.in + a.reply.read + a.reply.write;
  const [f, setF] = useState(() => ({ chats: Math.max(100, Math.round((a.total.chats / a.days.length) * 30)) || 1000, replies: a.total.chats && a.total.replies ? Math.max(1, Math.round((a.total.replies / a.total.chats) * 10) / 10) : 3, read: read || 4000, out: a.reply?.out || 250, cache: a.reply && read ? part(a.reply.read, read) : 0 }));
  const [rows, setRows] = useState<Compared[]>(() => {
    const first = Object.entries(s.settings.prices ?? {}).slice(0, 2).map(([model, p]) => ({ model, ...text(p) }));
    return first.length ? first : [{ model: '', in: '', out: '', read: '' }];
  });
  const [words, setWords] = useState('');
  const monthly = f.chats * f.replies;
  const each = (r: Compared) => {
    const [i, o] = [Number(r.in), Number(r.out)];
    if (r.in === '' || r.out === '' || !(i >= 0) || !(o >= 0)) return null;
    const c = r.read === '' ? i : Number(r.read);
    return (f.read * (1 - f.cache / 100) * i + f.read * (f.cache / 100) * c + f.out * o) / 1e6;
  };
  const costs = rows.map(each);
  const most = Math.max(...costs.map((c) => c ?? 0));
  const change = (at: number, more: Partial<Compared>) => setRows(rows.map((r, i) => (i === at ? { ...r, ...more } : r)));
  const num = (k: keyof typeof f, label: string, max: number, step = 1, bend = 2) => (
    <label className="dial"><span>{label}<input type="number" aria-label={label} min={0} max={max} step={step} value={f[k]} onChange={(e) => setF({ ...f, [k]: Math.max(0, Math.min(max * 100, Number(e.target.value))) })} /></span>
      <input type="range" aria-label={label} min={0} max={1000} value={Math.round(Math.min(1, f[k] / max) ** (1 / bend) * 1000)} onChange={(e) => { const v = (Number(e.target.value) / 1000) ** bend * max; setF({ ...f, [k]: v < 20 ? Math.round(v / step) * step : Number(v.toPrecision(2)) }); }} /></label>);
  const limit = costs[0] !== null && costs[0] !== undefined ? costs[0] * s.settings.dailyLimit * 30 : null;
  const guessed = guessTokens(words);
  return (
    <section className="block calc">
      <header><h2>Token calculator</h2></header>
      <p className="hint">{a.reply ? 'It starts from what your own bots used per reply. Change anything to see what happens.' : 'It starts from a typical support bot. Once yours has answered with a model, it starts from your own numbers.'}</p>
      <div className="calcgrid">
        <div className="dials">
          {num('chats', 'Chats in a month', 50000)}
          {num('replies', 'AI replies in a chat', 12, 0.5)}
          {num('read', 'Tokens read for a reply', 40000)}
          {num('out', 'Tokens written in a reply', 4000)}
          {num('cache', 'Read from cache, in %', 100, 1, 1)}
        </div>
        <div className="versus">
          {rows.map((r, i) => (
            <div key={i} className="rival">
              <div className="name"><input list="priced" aria-label="Model" placeholder="Any name, or pick a model" value={r.model} onChange={(e) => { const p = known.get(e.target.value); change(i, { model: e.target.value, ...(p && text(p)) }); }} />{rows.length > 1 && <Button icon="x" look="quiet" aria-label={`Take ${r.model || 'this model'} away`} onClick={() => setRows(rows.filter((_, k) => k !== i))} />}</div>
              <div className="rates">{([['in', 'Read'], ['out', 'Written'], ['read', 'Cache']] as const).map(([k, label]) => <label key={k}>{label}<span>$<input type="number" min={0} step="any" value={r[k]} onChange={(e) => change(i, { [k]: e.target.value })} /></span></label>)}</div>
              {costs[i] === null ? <p className="hint">Fill in what a million tokens cost.</p> : <><p className="sum"><b>{money(costs[i]! * monthly)}</b> a month<i>{money(costs[i]! * f.replies)} for a chat</i></p><div className="gauge"><i style={{ width: `${most ? (costs[i]! / most) * 100 : 0}%` }} /></div></>}
            </div>))}
          <datalist id="priced">{[...known.keys()].map((id) => <option key={id} value={id}>{list.find((x) => x.id === id)?.name}</option>)}</datalist>
          {rows.length < 4 && <div><Button icon="plus" onClick={() => setRows([...rows, { model: '', in: '', out: '', read: '' }])}>Compare another</Button></div>}
          {limit !== null && <p className="hint">Your limit of {count(s.settings.dailyLimit, 'AI reply', 'AI replies')} a day keeps the first one under {money(limit)} a month, whatever happens.</p>}
        </div>
      </div>
      <div className="counter"><Field label="How many tokens is a text?" hint="Paste an article or an instruction. Bots read what fits the question, with every reply.">{(id) => <textarea id={id} rows={3} value={words} onChange={(e) => setWords(e.target.value)} />}</Field><p className="sum"><b>{guessed ? `About ${guessed.toLocaleString('en')}` : '0'}</b> {guessed === 1 ? 'token' : 'tokens'}{!!guessed && costs[0] !== null && rows[0].in !== '' && <i>{money((guessed * Number(rows[0].in) * monthly) / 1e6)} a month if it went along with every reply</i>}</p></div>
    </section>
  );
};

export const Analytics = () => {
  const { state: s, call, go, base } = useDesk();
  const [days, setDays] = useState(30);
  const [a, setA] = useState<Shown | null>(null);
  const [bad, setBad] = useState('');
  const [metric, setMetric] = useState<Metric>('chats');
  const [list, setList] = useState<Listed[]>([]);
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
  const most = Math.max(1, ...SOURCES.map(([k]) => a.by[k]));
  const said = t.yes + t.no;
  return (
    <div className="page stats">
      <div className="statshead"><Top title="Analytics" /><div className="tabs" role="group" aria-label="How far back">{[7, 30, 90].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}</div></div>
      {!base && <p className="notice">These are sample numbers, so you can see how it looks after a few weeks.</p>}
      <div className="tilerow">
        <Tile name="Chats" value={t.chats.toLocaleString('en')} now={t.chats} was={was.chats} />
        <Tile name="Bots did alone" value={`${part(alone, t.chats)}%`} note={t.chats ? `${count(t.person, 'chat')} went to a person` : 'No chats yet'} />
        <Tile name="Visitors said it helped" value={said ? `${part(t.yes, said)}%` : 'None yet'} note={said ? `From ${count(said, 'visitor')}` : 'They can say so under an answer'} />
        <Tile name="Tokens" value={short(used)} now={used} was={tokens(was)} worse />
        <Tile name="Cost" value={priced ? money(t.cost) : used ? 'No price' : '$0'} now={t.cost} was={was.cost} worse note={priced ? (t.chats ? `${money(t.cost / t.chats)} for a chat` : undefined) : used ? 'Set your model’s price below' : 'No AI model has answered yet'} />
      </div>
      <section className="block">
        <header><div className="tabs" role="group" aria-label="What to show">{(Object.keys(METRICS) as Metric[]).map((k) => <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}>{METRICS[k].name}</button>)}</div></header>
        <Chart days={a.days} metric={metric} />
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
      <Models a={a} reload={() => load()} list={list} setList={setList} />
      <Calculator key={a.reply ? 'own' : 'typical'} a={a} list={list} />
      <p className="hint">Days begin at midnight UTC. Deleted chats stay in these numbers, without anything a visitor wrote. <a href={`${DOCS}analytics/`} target="_blank" rel="noopener noreferrer">How it is counted</a></p>
    </div>
  );
};
