import { useEffect, useState } from 'react';
import { OWN, type OwnSkill } from '../../core/own.ts';
import { upTo } from '../../core/careful.ts';
import { STARTERS } from '../../core/starters.ts';
import { hasSkill, MAIN } from '../../core/crew.ts';
import type { FormField, Skill, WalkStep } from '../../core/types.ts';
import { broken, count, mainOf, owns, useDesk } from '../client.ts';
import { Area, Button, Delete, Empty, Face, Icon, Switch, Text, Top, useDraft, useGlide } from '../ui.tsx';

const BLANK: Skill = { id: 'new', name: '', when: '', steps: '', walkthrough: [], form: [], action: null, on: true, createdAt: '', updatedAt: '' };
const can = (k: Skill) => [k.walkthrough.length && 'shows the way', k.form.length && 'collects details', k.action && 'does it for real'].filter(Boolean).join(', ') || 'explains';

const ICON: Record<OwnSkill['key'], string> = { tour: 'eye', form: 'form', explain: 'point', stuck: 'learning', team: 'bots', brief: 'inbox', record: 'record', keep: 'check', mend: 'link' };

/** One of Supportium's own skills: what it does, and its switch. */
const Own = ({ o }: { o: OwnSkill }) => {
  const { state: s, act, call, go, tryBot } = useDesk();
  const on = owns(s, o.key);
  return (
    <section className="editor">
      <div className="bar"><Button className="narrow" icon="back" look="quiet" aria-label="Back to all skills" onClick={() => go('skills')} /><h2>{o.name}</h2></div>
      <div className="form builtin">
        <dl><div><dt>When</dt><dd>{o.when}</dd></div><div><dt>What happens</dt><dd>{o.what}</dd></div></dl>
        <Switch label={o.for === 'visitors' ? 'Bots can use this' : 'Use this'} hint={o.guide && o.for === 'visitors' ? 'Only bots that may show visitors around use it.' : undefined} on={on} set={(v) => void act(() => call('PUT', `own/${o.key}`, { on: v }), v ? 'Switched on' : 'Switched off')} />
        {o.key === 'tour' && on && <div><Button icon="eye" onClick={() => tryBot(MAIN, 'Show me around this page')}>Try it on this dashboard</Button></div>}
      </div>
    </section>
  );
};

/** Opens the owner's website so that they can show the path instead of typing it. */
const Record = ({ skill, dirty }: { skill: Skill; dirty: boolean }) => {
  const { state: s, call, act, record, go } = useDesk();
  const [open, setOpen] = useState(false);
  const [site, setSite] = useState(s.settings.origins[0] ?? '');
  const [on, setOn] = useState(false);
  if (skill.id === 'new' || dirty) return <p className="hint">{skill.id === 'new' ? 'Once the skill is saved, you can also record the path on your website.' : 'Save your changes, and you can record the path on your website.'}</p>;
  const begin = async () => {
    if (record) {
      const r = await act(() => call('POST', `skills/${skill.id}/record`));
      if (r) record(r.code);
      return;
    }
    let url: URL;
    try {
      url = new URL(/^https?:\/\//.test(site) ? site : `https://${site}`);
    } catch {
      return void act(async () => { throw new Error('That is not a website address.'); });
    }
    if (!s.settings.origins.includes(url.origin) && url.origin !== location.origin) return void act(async () => { throw new Error('Add this website in Settings first, so that it may show the chat.'); });
    // Opened before the wait, or the browser takes it for an unwanted window.
    const tab = window.open('about:blank');
    const r = await act(() => call('POST', `skills/${skill.id}/record`));
    if (!r || !tab) return void tab?.close();
    tab.opener = null;
    url.hash = `supportium-record=${r.code}`;
    tab.location.replace(url.href);
    setOn(true);
  };
  if (!open && !record) return <div><Button icon="record" onClick={() => setOpen(true)}>Record it on your website</Button></div>;
  return (
    <div className="stack">
      {!record && <div className="rowline"><input aria-label="Page to start on" placeholder="https://your-shop.com/account" value={site} onChange={(e) => setSite(e.target.value)} /></div>}
      <div className="row"><Button icon="record" look="main" onClick={begin}>{record ? 'Record it on the example shop' : 'Open it and record'}</Button>{!record && !s.settings.origins.length && <Button look="quiet" onClick={() => go('setup')}>Allow your website first</Button>}</div>
      <p className="hint">{on ? 'Recording in the other tab. The stops show up here once you save them there.' : 'The page needs your chat on it. Press what a visitor should press, and each press becomes a stop. This replaces the stops above.'}</p>
    </div>
  );
};

export const Skills = () => {
  const { state: s, go, id, act, call } = useDesk();
  const list = useGlide<HTMLElement>(id);
  const [from, setFrom] = useState(120);
  // new-bot_x is a new skill for one bot.
  const picked = id === 'new' || id?.startsWith('new-') ? BLANK : s.skills.find((k) => k.id === id);
  const own = OWN.find((o) => `own-${o.key}` === id);
  const lost = new Set(broken(s).map((l) => l.skill.id));
  const upload = async (f?: File) => {
    if (!f) return;
    const file = await f.text();
    const k = await act(() => call('POST', 'skills/import', { file }), 'Skill added');
    if (k) go('skills', k.id);
  };
  return (
    <div className={`panes two ${picked || own ? 'showing' : ''}`} style={{ '--from': `${from}px` } as React.CSSProperties} onClickCapture={(e) => { const row = (e.target as Element).closest('.artrow')?.getBoundingClientRect(); if (row) setFrom(row.top + row.height / 2 - e.currentTarget.getBoundingClientRect().top); }}>
      <section className="list glide" aria-label="Skills" ref={list}>
        <Top title="Skills" />
        <div className="row tools"><Button look="main" icon="plus" onClick={() => go('skills', 'new')}>Skill</Button>
          <label className="btn plain">Import<input type="file" id="skillfile" accept=".md,text/markdown" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label></div>
        <h2 className="group">Yours</h2>
        {s.skills.map((k) => (
          <button key={k.id} type="button" className={`artrow ${k.on ? '' : 'off'}`} aria-current={k.id === id} onClick={() => go('skills', k.id)}><span><b>{k.name}</b><i>{lost.has(k.id) ? <em>A stop is missing</em> : k.on ? can(k) : 'Off'}</i></span><Having id={k.id} /></button>
        ))}
        {!s.skills.length && <p className="calm">None yet. Start with a job your visitors ask about often.</p>}
        <h2 className="group">Built in, for every bot</h2>
        {OWN.map((o) => {
          const on = owns(s, o.key);
          return <button key={o.key} type="button" className={`artrow ${on ? '' : 'off'}`} aria-current={own === o} onClick={() => go('skills', `own-${o.key}`)}><span className="mark"><Icon name={ICON[o.key]} size={19} /></span><span><b>{o.name}</b><i>{on ? (o.for === 'visitors' ? 'For visitors' : 'For you') : 'Off'}</i></span></button>;
        })}
      </section>
      {picked ? <Editor key={id} saved={picked} only={id?.startsWith('new-') ? id.slice(4) : ''} /> : own ? <Own key={own.key} o={own} /> : <section className="editor"><Empty title="Teach your bots how you do things" color="#ff8a5c">A skill is a job written down once: when to use it and what to do. It can also walk visitors through the page, collect details, or call another system. The built in ones work from the first day.</Empty></section>}
    </div>
  );
};

const Rows = <T,>({ rows, set, blank, add, children }: { rows: T[]; set: (r: T[]) => void; blank: T; add: string; children: (row: T, change: (p: Partial<T>) => void, i: number) => React.ReactNode }) => (
  <div className="rows">
    {rows.map((r, i) => (
      <div key={i} className="rowline">{children(r, (p) => set(rows.map((x, j) => (j === i ? { ...x, ...p } : x))), i)}
        <Button icon="x" look="quiet" aria-label={`Remove ${i + 1}`} onClick={() => set(rows.filter((_, j) => j !== i))} /></div>
    ))}
    <Button icon="plus" onClick={() => set([...rows, blank])}>{add}</Button>
  </div>
);

/** Whose skill it is, in a list: nothing when every bot has it. */
const Having = ({ id }: { id: string }) => {
  const { state: s } = useDesk();
  const mine = s.bots.filter((b) => hasSkill(b, id));
  if (mine.length === s.bots.length) return null;
  return <span className="having" title={mine.length ? mine.map((b) => b.name).join(', ') : 'No bot has it'}>{mine.slice(0, 3).map((b) => <Face key={b.id} color={b.color} size={24} />)}{mine.length > 3 && <b>+{mine.length - 3}</b>}{!mine.length && <em>No bot</em>}</span>;
};

/** The bots that may use a skill. */
const Who = ({ who, set }: { who: string[]; set: (ids: string[]) => void }) => {
  const { state: s } = useDesk();
  const every = who.length === s.bots.length;
  return (
    <fieldset className="part"><legend><Icon name="bots" />Which bots have it</legend>
      <p className="hint">{every ? 'Every bot.' : who.length ? `${count(who.length, 'bot')} of ${s.bots.length}.` : 'None yet, so nobody uses it.'} {s.bots.length > 1 && `When a question needs it, ${mainOf(s)?.name} passes the chat to a bot that has it.`}</p>
      <div className="whohas">{s.bots.map((b) => { const on = who.includes(b.id); return <button key={b.id} type="button" role="checkbox" aria-checked={on} onClick={() => set(on ? who.filter((x) => x !== b.id) : [...who, b.id])}><Face color={b.color} size={34} /><span>{b.name}</span><i>{on && <Icon name="check" size={15} />}</i></button>; })}</div>
    </fieldset>
  );
};

const Editor = ({ saved, only }: { saved: Skill; /** A new skill for this bot alone. */ only?: string }) => {
  const { state, call, act, go } = useDesk();
  const { draft: d, set, setDraft, changed } = useDraft(saved, saved.id + saved.updatedAt);
  const lost = broken(state).filter((l) => l.skill.id === saved.id);
  const { stop } = upTo(d.walkthrough);
  const [file, setFile] = useState('');
  const isNew = saved.id === 'new';
  const had = only ? [only] : state.bots.filter((b) => (isNew ? !b.picks && !b.skillIds.length : hasSkill(b, saved.id))).map((b) => b.id);
  const [who, setWho] = useState(had);
  useEffect(() => setWho(had), [had.join()]);
  const moved = [...who].sort().join() !== [...had].sort().join();
  const save = async () => {
    const k = await act(async () => {
      const kept: Skill = changed || isNew ? await call(isNew ? 'POST' : 'PUT', isNew ? 'skills' : `skills/${saved.id}`, d) : saved;
      if (moved || only) await call('PUT', `skills/${kept.id}/bots`, { botIds: who });
      return kept;
    }, 'Saved');
    if (k && isNew) go('skills', k.id);
  };
  return (
    <section className="editor">
      <div className="bar"><Button className="narrow" icon="back" look="quiet" aria-label="Back to all skills" onClick={() => go('skills')} /><h2>{isNew ? 'New skill' : saved.name}</h2>
        {!isNew && <Button onClick={async () => setFile(file ? '' : (await call('GET', `skills/${saved.id}/file`)).file)}>{file ? 'Hide file' : 'As a file'}</Button>}
        <Button look="main" disabled={!(changed || moved) || !d.name.trim() || !d.when.trim()} onClick={save}>Save</Button></div>
      <div className="form">
        {file && <section className="install"><h3>SKILL.md</h3><p className="hint">Copy this into a file to share the skill or move it to another Supportium.</p><pre tabIndex={0}>{file}</pre></section>}
        {isNew && <fieldset className="choice"><legend>Start from</legend><p className="hint">Pick one and change the words, or write your own below.</p>
          <div className="starts">{STARTERS.map((k) => <button key={k.name} type="button" aria-pressed={d.name === k.name} onClick={() => setDraft({ ...BLANK, ...structuredClone(k) })}>{k.name}</button>)}</div></fieldset>}
        <Text label="Name" value={d.name} set={set('name')} max={60} />
        <Text label="When to use it" hint="Describe the situation in the words visitors use." value={d.when} set={set('when')} rows={2} max={300} />
        <Text label="What to do" hint="Write it the way you would brief a new teammate." value={d.steps} set={set('steps')} rows={5} max={8000} />
        <Who who={who} set={setWho} />
        <fieldset className="part"><legend><Icon name="point" />Show the way</legend>
          <p className="hint">The bot’s cursor visits each thing and leaves your comment beside it. Name the thing by its visible label, or give a CSS selector.</p>
          {lost.map((l) => <p key={l.target} className="warn">{l.times} times, visitors could not find “{l.target}”{l.page && ` on ${l.page}`}. Give it the name it has now, or record the path again.</p>)}
          <Rows<WalkStep> rows={d.walkthrough} set={set('walkthrough')} blank={{ target: '', say: '' }} add="Add a stop">
            {(r, change, i) => <><b className="num">{i + 1}</b><input aria-label={`Stop ${i + 1}: what to point at`} placeholder="Point at, such as Settings" value={r.target} onChange={(e) => change({ target: e.target.value })} /><Area rows={1} aria-label={`Stop ${i + 1}: comment`} placeholder="Comment" value={r.say} onChange={(e) => change({ say: e.target.value })} /></>}
          </Rows>
          {stop && <p className="warn">The cursor stops before “{stop}”, because it deletes or cancels something. The visitor is offered a person there.</p>}
          {owns(state, 'record') && <div className="after"><Record skill={saved} dirty={changed} /></div>}</fieldset>
        <fieldset className="part"><legend><Icon name="form" />Collect details</legend>
          <p className="hint">Shows a short form in the chat. What people send lands in your inbox.</p>
          <Rows<FormField> rows={d.form} set={set('form')} blank={{ name: '', label: '', type: 'text', required: true }} add="Add a question">
            {(r, change, i) => <><input aria-label={`Question ${i + 1}`} placeholder="Question, such as Order number" value={r.label} onChange={(e) => change({ label: e.target.value })} />
              <select aria-label={`Question ${i + 1}: kind`} value={r.type} onChange={(e) => change({ type: e.target.value as FormField['type'] })}><option value="text">Short text</option><option value="long">Long text</option><option value="email">Email</option><option value="number">Number</option></select>
              <label className="mini"><input type="checkbox" checked={r.required} onChange={(e) => change({ required: e.target.checked })} />Required</label></>}
          </Rows></fieldset>
        <fieldset className="part"><legend><Icon name="link" />Do it in another system</legend>
          <p className="hint">Calls an address of yours, such as an order lookup. This needs an AI model, which fills in the details from the chat.</p>
          {d.action ? <div className="stack">
            <div className="rowline"><select aria-label="Method" value={d.action.method} onChange={(e) => set('action')({ ...d.action!, method: e.target.value as 'GET' | 'POST' })}><option value="GET">Look up (GET)</option><option value="POST">Change (POST)</option></select>
              <input aria-label="Address" placeholder="https://your-shop.com/api/orders/{order}" value={d.action.url} onChange={(e) => set('action')({ ...d.action!, url: e.target.value })} /></div>
            <Rows rows={d.action.params} set={(params) => set('action')({ ...d.action!, params })} blank={{ name: '', about: '' }} add="Add a detail">
              {(r, change, i) => <><input aria-label={`Detail ${i + 1}: name`} placeholder="order" value={r.name} onChange={(e) => change({ name: e.target.value })} /><input aria-label={`Detail ${i + 1}: meaning`} placeholder="Order number, starts with N" value={r.about} onChange={(e) => change({ about: e.target.value })} /></>}
            </Rows>
            <Switch label="Ask the visitor before it runs" on={d.action.confirm} set={(confirm) => set('action')({ ...d.action!, confirm })} />
            <div><Button look="quiet" onClick={() => set('action')(null)}>Remove this part</Button></div>
          </div> : <Button icon="plus" onClick={() => set('action')({ method: 'GET', url: '', params: [], confirm: true })}>Add an address</Button>}</fieldset>
        <Switch label="Bots can use this" on={d.on} set={set('on')} />
        {!isNew && <Delete what="skill" run={() => act(() => call('DELETE', `skills/${saved.id}`), 'Deleted').then(() => go('skills'))} />}
      </div>
    </section>
  );
};
