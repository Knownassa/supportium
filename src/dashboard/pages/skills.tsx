import { useState } from 'react';
import type { FormField, Skill, WalkStep } from '../../core/types.ts';
import { useDesk } from '../client.ts';
import { Area, Button, Delete, Empty, Icon, Switch, Text, Top, useDraft } from '../ui.tsx';

const BLANK: Skill = { id: 'new', name: '', when: '', steps: '', walkthrough: [], form: [], action: null, on: true, createdAt: '', updatedAt: '' };
const can = (k: Skill) => [k.walkthrough.length && 'shows the way', k.form.length && 'collects details', k.action && 'does it for real'].filter(Boolean).join(', ') || 'explains';

export const Skills = () => {
  const { state: s, go, id, act, call } = useDesk();
  const picked = id === 'new' ? BLANK : s.skills.find((k) => k.id === id);
  const upload = async (f?: File) => {
    if (!f) return;
    const file = await f.text();
    const k = await act(() => call('POST', 'skills/import', { file }), 'Skill added');
    if (k) go('skills', k.id);
  };
  return (
    <div className={`panes two ${picked ? 'picked' : ''}`}>
      <section className="list" aria-label="Skills">
        <Top title="Skills" />
        <div className="row tools"><Button look="main" icon="plus" onClick={() => go('skills', 'new')}>Skill</Button>
          <label className="btn plain">Import<input type="file" id="skillfile" accept=".md,text/markdown" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label></div>
        {s.skills.map((k) => (
          <button key={k.id} type="button" className={`artrow ${k.on ? '' : 'off'}`} aria-current={k.id === id} onClick={() => go('skills', k.id)}><span><b>{k.name}</b><i>{k.on ? can(k) : 'Off'}</i></span></button>
        ))}
        {!s.skills.length && <p className="calm">Nothing here yet.</p>}
      </section>
      {picked ? <Editor key={picked.id} saved={picked} /> : <section className="editor"><Empty title="Teach your bots how you do things" color="#ff8a5c">A skill is a job written down once: when to use it and what to do. It can also walk visitors through the page, collect details, or call another system.</Empty></section>}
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

const Editor = ({ saved }: { saved: Skill }) => {
  const { call, act, go } = useDesk();
  const { draft: d, set, changed } = useDraft(saved, saved.id + saved.updatedAt);
  const [file, setFile] = useState('');
  const isNew = saved.id === 'new';
  const save = async () => {
    const k = await act(() => call(isNew ? 'POST' : 'PUT', isNew ? 'skills' : `skills/${saved.id}`, d), 'Saved');
    if (k && isNew) go('skills', k.id);
  };
  return (
    <section className="editor">
      <div className="bar"><Button className="narrow" icon="back" look="quiet" aria-label="Back to all skills" onClick={() => go('skills')} /><h2>{isNew ? 'New skill' : saved.name}</h2>
        {!isNew && <Button onClick={async () => setFile(file ? '' : (await call('GET', `skills/${saved.id}/file`)).file)}>{file ? 'Hide file' : 'As a file'}</Button>}
        <Button look="main" disabled={!changed || !d.name.trim() || !d.when.trim()} onClick={save}>Save</Button></div>
      <div className="form">
        {file && <section className="install"><h3>SKILL.md</h3><p className="hint">Copy this into a file to share the skill or move it to another Supportium.</p><pre tabIndex={0}>{file}</pre></section>}
        <Text label="Name" value={d.name} set={set('name')} max={60} />
        <Text label="When to use it" hint="Describe the situation in the words visitors use." value={d.when} set={set('when')} rows={2} max={300} />
        <Text label="What to do" hint="Write it the way you would brief a new teammate." value={d.steps} set={set('steps')} rows={5} max={8000} />
        <fieldset className="part"><legend><Icon name="point" />Show the way</legend>
          <p className="hint">The bot’s cursor visits each thing and leaves your comment beside it. Name the thing by its visible label, or give a CSS selector.</p>
          <Rows<WalkStep> rows={d.walkthrough} set={set('walkthrough')} blank={{ target: '', say: '' }} add="Add a stop">
            {(r, change, i) => <><b className="num">{i + 1}</b><input aria-label={`Stop ${i + 1}: what to point at`} placeholder="Point at, such as Settings" value={r.target} onChange={(e) => change({ target: e.target.value })} /><Area rows={1} aria-label={`Stop ${i + 1}: comment`} placeholder="Comment" value={r.say} onChange={(e) => change({ say: e.target.value })} /></>}
          </Rows></fieldset>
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
