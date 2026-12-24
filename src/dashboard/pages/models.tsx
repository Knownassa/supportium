import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PlanState } from '../../core/api.ts';
import { isPlan, LOCAL, ONLINE, PLANS, type Place, type Plan } from '../../core/connect.ts';
import type { ModelInfo } from '../../core/model.ts';
import type { Connection, ModelPick, Models } from '../../core/types.ts';
import { useDesk } from '../client.ts';
import { Button, Icon, Text } from '../ui.tsx';

type PlanStates = Record<Plan, PlanState> & { here: boolean };

const same = (a?: ModelPick | null, b?: ModelPick | null) => a?.on === b?.on && a?.model === b?.model;
/** The apps for a subscription can choose a model by themselves. */
const picksItself = (c?: Connection) => c?.kind === 'codex' || c?.kind === 'claude-code';

/** The models of one connection, to search and press. */
const ModelList = ({ on, value, set }: { on: Connection; value?: string; set: (model: string) => void }) => {
  const { call } = useDesk();
  const [all, setAll] = useState<ModelInfo[] | null>(null);
  const [bad, setBad] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    let off = false;
    setAll(null);
    setBad('');
    call('POST', `connections/${on.id}/models`).then((r) => off || setAll(r.models), (e) => { if (!off) { setAll([]); setBad(e.message); } });
    return () => { off = true; };
  }, [call, on.id, on.baseUrl, on.hasKey]);
  const typed = q.trim();
  const found = (all ?? []).filter((m) => typed.toLowerCase().split(/\s+/).every((w) => `${m.name} ${m.id}`.toLowerCase().includes(w)));
  const row = (id: string, name: ReactNode, about = '') => (
    <button key={id || 'own'} type="button" aria-pressed={value === id} onClick={() => set(id)}><span><b>{name}</b>{about && <i>{about}</i>}</span>{value === id && <Icon name="check" size={18} />}</button>
  );
  return (
    <div className="modellist">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a model, or type its name" aria-label="Find a model" autoComplete="off" />
      {bad && <p className="hint warn" role="alert">{bad} You can still type a model’s name.</p>}
      <div>
        {!all && <p className="hint">Asking {on.name} for its models</p>}
        {picksItself(on) && !typed && row('', `What ${on.name} picks itself`)}
        {found.slice(0, 80).map((m) => row(m.id, m.name, m.name === m.id ? '' : m.id))}
        {found.length > 80 && <p className="hint">{found.length - 80} more. Type to find them.</p>}
        {!!typed && !found.some((m) => m.id === typed) && row(typed, `Use “${typed}”`)}
      </div>
    </div>
  );
};

/** Shows which model is picked, and opens the list to pick another. */
export const ModelField = ({ label, hint, none, value, set, plans, test }: { label: string; hint: string; none: string; value?: ModelPick | null; set: (p: ModelPick | null) => void; plans?: boolean; test?: boolean }) => {
  const { state: s, call, act } = useDesk();
  const able = s.settings.models.connections.filter((c) => plans || !isPlan(c.kind));
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('');
  const [busy, setBusy] = useState(false);
  const on = able.find((c) => c.id === (tab || value?.on)) ?? able[0];
  const now = value && s.settings.models.connections.find((c) => c.id === value.on);
  const pick = (p: ModelPick | null) => { setOpen(false); setTab(''); if (!same(p, value)) set(p); };
  const check = async () => { setBusy(true); await act(() => call('POST', 'settings/test', value), 'It answered, and used its tools'); setBusy(false); };
  return (
    <div className="field pickfield">
      <span className="label">{label}</span>
      <p className="hint">{hint}</p>
      <div className="rowline">
        <button type="button" className="picked" aria-expanded={open} aria-label={`${label}: ${now ? `${now.name}, ${value.model || 'its own choice'}` : none}`} onClick={() => setOpen(!open)}>
          {now ? <><b>{value.model || 'Its own choice'}</b><i>{now.name}</i></> : <b className="calm">{none}</b>}<Icon name="setup" size={18} />
        </button>
        {test && now && <Button disabled={busy} onClick={check}>{busy ? 'Asking it' : 'Test'}</Button>}
      </div>
      {open && (
        <div className="picker">
          <div className="row">
            {able.map((c) => <button key={c.id} type="button" className="pill" aria-pressed={c.id === on?.id} onClick={() => setTab(c.id)}>{c.name}</button>)}
            {value && <Button look="quiet" onClick={() => pick(null)}>{none}</Button>}
          </div>
          {on ? <ModelList key={on.id} on={on} value={value?.on === on.id ? value.model : undefined} set={(model) => pick({ on: on.id, model })} /> : <p className="hint">Connect an online provider or a model on your computer first.</p>}
        </div>
      )}
    </div>
  );
};

/** Asks for what a provider needs, in place of the tile that was pressed. */
const ConnectForm = ({ place, saved, done, cancel }: { place: Place; saved?: Connection; done: (c: Connection) => void; cancel: () => void }) => {
  const { state: s, call, act, base } = useDesk();
  const demo = !base;
  const local = LOCAL.some((p) => p.name === place.name);
  const open = local || !place.baseUrl && place.kind === 'openai' || !!saved?.baseUrl && !ONLINE.some((p) => p.baseUrl === saved.baseUrl);
  const [baseUrl, setUrl] = useState(saved?.baseUrl ?? place.baseUrl);
  const [key, setKey] = useState('');
  const has = place.kind === 'anthropic' ? !baseUrl && s.serverKeys.includes('anthropic') : baseUrl === 'https://api.openai.com/v1' && s.serverKeys.includes('openai');
  const ready = demo ? !!baseUrl.trim() || !open : saved ? !!key || baseUrl !== saved.baseUrl : open ? !!baseUrl.trim() : !!key || has;
  const save = async () => {
    const c = await act(() => call(saved ? 'PUT' : 'POST', saved ? `connections/${saved.id}` : 'connections', { kind: place.kind, baseUrl, key }), saved ? 'Saved' : 'Connected');
    if (c) done(c);
  };
  return (
    <form className="connect" onSubmit={(e) => { e.preventDefault(); if (ready) void save(); }}>
      <h3>{saved?.name ?? place.name}</h3>
      {open && <Text label="Address" hint={local ? 'In Docker, use the address of your computer instead of localhost, such as http://host.docker.internal:11434/v1.' : 'The part before /chat/completions.'} value={baseUrl} set={setUrl} placeholder="https://" />}
      {demo && <p className="hint">On your own server, {local ? 'it answers from that computer, with no key' : 'you paste your key here. This demo asks for none'}.</p>}
      {!local && !demo && <Text label="Key" type="password" value={key} set={setKey} hint={saved?.hasKey ? 'A key is saved. A new one replaces it.' : has ? 'Your server already has one. Leave this empty to use it.' : <>Kept encrypted and never shown again.{place.keys && <> <a href={place.keys} target="_blank" rel="noopener noreferrer">Get a key</a></>}</>} />}
      <div className="row"><Button look="main" type="submit" disabled={!ready}>{saved ? 'Save' : 'Connect'}</Button><Button look="quiet" onClick={cancel}>Cancel</Button></div>
    </form>
  );
};

const LOGIN = { codex: 'codex login', 'claude-code': 'claude auth login' };
/** The owner's own subscription: is it here, and what is still to do? */
const PlanForm = ({ place, done, cancel }: { place: Place & { kind: Plan }; done: (c: Connection) => void; cancel: () => void }) => {
  const { call, act } = useDesk();
  const [all, setAll] = useState<PlanStates | null>(null);
  const [bad, setBad] = useState('');
  const look = () => { setAll(null); setBad(''); call('GET', 'plans').then(setAll, (e) => setBad(e.message)); };
  useEffect(look, [call]);
  const p = all?.[place.kind];
  const add = async () => { const c = await act(() => call('POST', 'connections', { kind: place.kind }), 'Connected'); if (c) done(c); };
  const chatgpt = async () => { const r = await act(() => call('POST', 'plans/chatgpt')); if (r) location.assign(r.url); };
  return (
    <div className="connect">
      <h3>{place.name}</h3>
      {bad ? <p className="hint warn" role="alert">{bad}</p> : !p ? <p className="hint">Looking for it</p> : p.signedIn ? <p className="hint">{p.note}. It will answer you in this dashboard.</p> : place.kind === 'chatgpt'
        ? <p className="hint">{all.here ? 'You sign in at OpenAI and allow Supportium to use your Plus or Pro plan. Supportium never sees your password.' : 'This sign-in only works on the computer that runs Supportium. Open the dashboard there, at http://localhost, and come back to this page.'}</p>
        : <><p className="hint">{p.note}</p>{p.found && <pre>{LOGIN[place.kind]}</pre>}</>}
      <div className="row">
        {p?.signedIn ? <Button look="main" onClick={add}>Use it</Button> : place.kind === 'chatgpt' ? <Button look="main" disabled={!all?.here} onClick={chatgpt}>Continue with ChatGPT</Button> : <Button look="main" disabled={!all && !bad} onClick={look}>Look again</Button>}
        <Button look="quiet" onClick={cancel}>Cancel</Button>
      </div>
    </div>
  );
};

const Tiles = ({ title, hint, places, press, off }: { title: string; hint?: string; places: Place[]; press: (p: Place) => void; off?: (p: Place) => boolean }) => (
  <div className="tiles"><h3>{title}</h3>{hint && <p className="hint">{hint}</p>}
    <div>{places.map((p) => <button key={p.name} type="button" disabled={off?.(p)} onClick={() => press(p)}><b>{p.name}</b><i>{off?.(p) ? 'Connected' : p.about}</i></button>)}</div></div>
);

const BACK: Record<string, string> = {
  stopped: 'You did not finish signing in to ChatGPT.',
  refused: 'OpenAI did not accept the sign-in. Try once more.',
  plan: 'ChatGPT did not allow Supportium to use your plan. It needs Plus or Pro, and your yes on that page.',
  unsure: 'The sign-in could not be checked. Try once more.',
};

/** Connects models, and says which one answers whom. */
export const ModelsPart = ({ limit }: { limit: ReactNode }) => {
  const { state: s, call, act, base, id } = useDesk();
  const top = useRef<HTMLElement>(null);
  const m = s.settings.models;
  const demo = !base;
  const [adding, setAdding] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [editing, setEditing] = useState('');
  const [fresh, setFresh] = useState('');
  const [sure, setSure] = useState('');
  const picks = (x: Partial<Models>) => act(() => call('PUT', 'models', { main: m.main, backup: m.backup, desk: m.desk, ...x }), 'Saved');
  // The new one gets the first empty place. When there is none, the owner decides below.
  const added = (c: Connection) => { setPlace(null); setAdding(false); if (isPlan(c.kind) ? !m.desk : !m.main || !m.backup) setFresh(c.id); };
  useEffect(() => {
    const back = new URLSearchParams(location.search).get('chatgpt');
    if (demo || !back) return;
    history.replaceState(null, '', location.pathname + location.hash);
    if (back === 'ok') setFresh('chatgpt');
    else void act(() => Promise.reject(new Error(BACK[back] ?? BACK.unsure)));
  }, []);
  // From the home page, straight to this part.
  useEffect(() => { if (id === 'models') top.current?.scrollIntoView?.(); }, [id]);
  const next = m.connections.find((c) => c.id === fresh);
  const plan = !!next && isPlan(next.kind);
  const choose = (model: string) => void picks({ [plan ? 'desk' : m.main ? 'backup' : 'main']: { on: next!.id, model } }).then((r) => r && setFresh(''));
  const tiles = <>
    <Tiles title="Online, with your own key" places={ONLINE} press={setPlace} />
    {s.plans && <Tiles title="Your own subscription" hint="These plans are for one person, so they answer you in this dashboard. Your visitors get an online or local model." places={PLANS} press={setPlace} off={(p) => m.connections.some((c) => c.kind === p.kind)} />}
    {s.plans && <Tiles title="On the computer that runs Supportium" places={LOCAL} press={setPlace} />}
  </>;
  return (
    <section className="form" ref={top}>
      <h2>AI model</h2>
      <p className="hint">Without one, bots quote your articles, run skills and point at the page. With one, they understand any wording, solve new problems and draft the articles you are missing.</p>
      {demo && <p className="notice">Try it: pick any of these. In this demo nothing is really connected, so no key is asked for, and the bots go on without AI.</p>}
      {!!m.connections.length && <div className="connections">{m.connections.map((c) => editing === c.id
        ? <ConnectForm key={c.id} saved={c} place={[...ONLINE, ...LOCAL].find((p) => p.kind === c.kind && p.baseUrl === c.baseUrl) ?? { kind: c.kind, name: c.name, baseUrl: c.baseUrl, about: '' }} done={() => setEditing('')} cancel={() => setEditing('')} />
        : <div key={c.id}>
          <span className={`dot ${s.trouble[c.id] ? 'bad' : ''}`} />
          <span><b>{c.name}</b><i className={s.trouble[c.id] ? 'warn' : ''}>{s.trouble[c.id] ?? (isPlan(c.kind) ? 'Answers only you' : demo ? 'Example, not really connected' : c.hasKey ? 'Key saved' : s.serverKeys.length && (c.kind === 'anthropic' || c.baseUrl === 'https://api.openai.com/v1') ? 'Key from your server' : 'No key')}</i></span>
          {!isPlan(c.kind) && <Button look="quiet" onClick={() => setEditing(c.id)}>Change</Button>}
          <Button look="quiet" onClick={() => { if (sure !== c.id) return setSure(c.id); setSure(''); void act(() => call('DELETE', `connections/${c.id}`), `${c.name} is disconnected`); }}>{sure === c.id ? 'Press again' : 'Disconnect'}</Button>
        </div>)}</div>}
      {next && <div className="connect"><h3>Pick a model from {next.name}</h3><p className="hint">{plan ? 'It answers you when you talk to your bots here.' : m.main ? 'It steps in when your first model fails. You can change that below.' : 'It answers your visitors. You can change it at any time.'}</p>
        <ModelList on={next} set={choose} /><div><Button look="quiet" onClick={() => setFresh('')}>Later</Button></div></div>}
      {!!m.connections.length && !next && <>
        <ModelField test={!demo} label="Your visitors" hint="Answers in the chat on your website." none="No model" value={m.main} set={(main) => picks({ main })} />
        <ModelField test={!demo} label="When that one fails" hint="Steps in, so that nobody waits." none="Go on without a model" value={m.backup} set={(backup) => picks({ backup })} />
        <ModelField test={!demo} plans label="You, in this dashboard" hint="Answers when you talk to your bots here." none="The same as your visitors get" value={m.desk} set={(desk) => picks({ desk })} />
      </>}
      {place ? isPlan(place.kind)
        ? <PlanForm key={place.name} place={place as Place & { kind: Plan }} done={added} cancel={() => setPlace(null)} />
        : <ConnectForm key={place.name} place={place} done={added} cancel={() => setPlace(null)} />
        : adding || !m.connections.length ? tiles : !next && <Button icon="plus" onClick={() => setAdding(true)}>Connect another</Button>}
      {!!m.connections.length && limit}
    </section>
  );
};
