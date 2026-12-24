import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Article } from '../../core/types.ts';
import { articlePath } from '../../core/help.ts';
import { ago, count, useDesk } from '../client.ts';
import { Button, Delete, Icon, Text } from '../ui.tsx';

// Only whoever writes an article loads the editor.
const Writer = lazy(() => import('../writer.tsx'));

export type Reach = 'public' | 'bots' | 'draft';
export const reachOf = (a: Pick<Article, 'live' | 'public'>): Reach => (!a.live ? 'draft' : a.public ? 'public' : 'bots');
export const REACH: Record<Reach, { name: string; about: string; icon: string }> = {
  public: { name: 'Everyone', about: 'In the help center, and your bots use it', icon: 'globe' },
  bots: { name: 'Only your bots', about: 'They answer from it, and nobody else opens it', icon: 'bots' },
  draft: { name: 'Draft', about: 'Nobody sees it yet, bots included', icon: 'pencil' },
};
const HOW = { clear: ['Make it clearer', 'Short sentences, headings and steps'], short: ['Make it shorter', 'About half as long, with every fact kept'], fix: ['Fix spelling', 'And nothing else'] } as const;

/** What was written and not saved yet stays here while the owner looks at something else. */
const unsaved = new Map<string, Article>();

/** A line of text that grows, and never takes a new line. */
const Line = ({ value, set, next, max, ...p }: { value: string; set: (v: string) => void; next: () => void; max: number; className: string; placeholder: string; 'aria-label': string; autoFocus?: boolean }) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } };
  useEffect(fit, [value]);
  useEffect(() => { if (typeof ResizeObserver === 'undefined' || !ref.current) return; const w = new ResizeObserver(fit); w.observe(ref.current.parentElement!); return () => w.disconnect(); }, []);
  return <textarea ref={ref} rows={1} value={value} maxLength={max} onChange={(e) => set(e.target.value.replace(/\n/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); next(); } }} {...p} />;
};

export const ArticlePage = ({ saved }: { saved: Article }) => {
  const { state: s, call, act, go, base, openHelp } = useDesk();
  const isNew = saved.id === 'new';
  const [d, setD] = useState<Article>(() => unsaved.get(saved.id) ?? saved);
  const [busy, setBusy] = useState('');
  const [menu, setMenu] = useState<'' | 'reach' | 'improve'>('');
  const [before, setBefore] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const page = useRef<HTMLElement>(null);
  const set = <K extends keyof Article>(k: K) => (v: Article[K]) => setD((was) => ({ ...was, [k]: v }));
  const own = (a: Article) => JSON.stringify([a.title, a.body, a.about ?? '', a.url, a.live, !!a.public, a.collectionId ?? '']);
  const changed = own(d) !== own(saved);
  const ready = !!d.title.trim() && !!d.body.trim();
  const last = useRef({ d, changed });
  last.current = { d, changed };
  const over = useRef(false);
  // Saved, here or in another tab.
  const stamp = useRef(saved.updatedAt);
  useEffect(() => { if (stamp.current !== saved.updatedAt) { stamp.current = saved.updatedAt; if (!last.current.changed || busy) setD(saved); } }, [saved.updatedAt]);
  useEffect(() => () => { if (last.current.changed && !over.current) unsaved.set(saved.id, last.current.d); else unsaved.delete(saved.id); }, []);
  const save = async () => {
    if (!changed || !ready || busy) return;
    setBusy('save');
    const a = await act(() => call(isNew ? 'POST' : 'PUT', isNew ? 'articles' : `articles/${saved.id}`, d), !d.live ? 'Draft saved' : d.public && !saved.public ? 'Saved. Everyone can read it now' : 'Saved');
    setBusy('');
    if (!a) return;
    unsaved.delete(saved.id);
    setBefore(null);
    if (isNew) { over.current = true; go('knowledge', a.id); }
    else { stamp.current = a.updatedAt; setD(a); }
  };
  const polish = async (how: keyof typeof HOW) => {
    setMenu('');
    setBusy('polish');
    const was = d.body;
    const r = await act(() => call('POST', 'articles/polish', { title: d.title, body: d.body, how }));
    setBusy('');
    if (r && r.body !== was) { setBefore(was); set('body')(r.body); }
  };
  const focus = () => page.current?.querySelector<HTMLElement>('.prose')?.focus();
  const add = async (name: string) => { const c = await act(() => call('POST', 'collections', { name })); if (c) { set('collectionId')(c.id); setNaming(null); } };
  const reach = reachOf(d);
  const pickReach = (r: Reach) => setD({ ...d, live: r !== 'draft', public: r === 'public' });
  const help = s.settings.help?.on;
  const status = busy === 'save' ? 'Saving' : busy === 'polish' ? 'Your model is writing' : changed ? (ready ? 'Not saved yet' : d.title.trim() ? 'Write the answer to save it' : 'Give it a title to save it') : isNew ? 'New article' : `Saved ${ago(saved.updatedAt) === 'now' ? 'just now' : /\d (min|h|d)$/.test(ago(saved.updatedAt)) ? `${ago(saved.updatedAt)} ago` : ago(saved.updatedAt)}`;
  const model = s.settings.models.main || s.settings.models.desk;
  return (
    <section className="editor paper" ref={page} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); void save(); } if (e.key === 'Escape') setMenu(''); }} onClick={(e) => { if (menu && !(e.target as Element).closest('.improve')) setMenu(''); }}>
      <div className="bar">
        <Button className="narrow" icon="back" look="quiet" aria-label="Back to all articles" onClick={() => go('knowledge')} />
        <h2 className="sr">{isNew ? 'New article' : 'Edit article'}</h2>
        <span className={`stand ${changed ? 'new' : ''}`} role="status">{status}</span>
        <div className="improve slim">
          <Button icon={REACH[reach].icon} aria-expanded={menu === 'reach'} aria-label={`Who can read it: ${REACH[reach].name}`} onClick={() => setMenu(menu === 'reach' ? '' : 'reach')}><span>{REACH[reach].name}</span></Button>
          {menu === 'reach' && <div className="menu">{(['public', 'bots', 'draft'] as const).map((r) => <button key={r} type="button" aria-pressed={reach === r} onClick={() => { pickReach(r); setMenu(''); }}><Icon name={REACH[r].icon} size={19} /><span><b>{REACH[r].name}</b><i>{REACH[r].about}</i></span></button>)}</div>}
        </div>
        <div className="improve">
          <Button icon="spark" aria-label="Improve it" aria-expanded={menu === 'improve'} disabled={!d.body.trim() || !!busy} onClick={() => setMenu(menu === 'improve' ? '' : 'improve')}><span>Improve</span></Button>
          {menu === 'improve' && <div className="menu">{model ? (Object.keys(HOW) as (keyof typeof HOW)[]).map((k) => <button key={k} type="button" onClick={() => polish(k)}><span><b>{HOW[k][0]}</b><i>{HOW[k][1]}</i></span></button>) : <button type="button" onClick={() => go('setup', 'models')}><span><b>Connect an AI model first</b><i>Then it can make an article clearer, shorter or free of mistakes</i></span></button>}</div>}
        </div>
        <Button look="main" disabled={!changed || !ready || !!busy} onClick={save}>Save</Button>
      </div>
      <div className="sheet">
        <div className={`canvas ${busy === 'polish' ? 'thinks' : ''}`}>
          {before !== null && <div className="compare" role="status"><span>This is the new version. Nothing is saved yet.</span><Button look="quiet" onClick={() => { set('body')(before); setBefore(null); }}>Take the old one back</Button><Button onClick={() => setBefore(null)}>Keep it</Button></div>}
          <Line className="bigtitle" aria-label="Title" placeholder="Title, the way a visitor would ask" value={d.title} set={set('title')} max={160} autoFocus={isNew && !d.title} next={() => page.current?.querySelector<HTMLElement>('.sumline')?.focus()} />
          <Line className="sumline" aria-label="Short description" placeholder="One line about it, for the help center" value={d.about ?? ''} set={set('about')} max={200} next={focus} />
          <Suspense fallback={<div className="writer"><div className="prose calm">Opening the editor</div></div>}>
            <Writer value={d.body} change={set('body')} problem={(e) => void act(() => Promise.reject(e))} keep={async (data) => (await act(() => call('POST', 'media', { data })))?.url ?? null} />
          </Suspense>
        </div>
        <aside className="about2" aria-label="About this article">
          <fieldset className="reach"><legend>Who can read it</legend>
            {(['public', 'bots', 'draft'] as const).map((r) => <button key={r} type="button" aria-pressed={reach === r} onClick={() => pickReach(r)}><Icon name={REACH[r].icon} size={19} /><span><b>{REACH[r].name}</b><i>{REACH[r].about}</i></span></button>)}
            {reach === 'public' && !help && <p className="hint">Your help center is off, so nobody finds it there yet. <button type="button" className="link" onClick={() => go('setup', 'help')}>Switch it on</button></p>}
          </fieldset>
          <div className="field"><label htmlFor="incollection">Collection</label>
            {naming === null ? <select id="incollection" value={d.collectionId ?? ''} onChange={(e) => (e.target.value === '+' ? setNaming('') : set('collectionId')(e.target.value))}><option value="">None</option>{s.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="+">New collection</option></select>
              : <form className="pull" onSubmit={(e) => { e.preventDefault(); void add(naming); }}><input id="incollection" autoFocus value={naming} maxLength={60} placeholder="Name of the collection" onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setNaming(null); }} /><Button type="submit" look="main" disabled={!naming.trim()}>Add</Button></form>}
          </div>
          <Text label="Source" hint="Optional. A page on your website that says the same." value={d.url} set={set('url')} placeholder="https://" />
          {!isNew && <dl className="doing">
            <div><dt>Answers from it</dt><dd>{saved.used}</dd></div>
            <div><dt>It helped</dt><dd>{saved.votes ? `${saved.votes.yes} of ${saved.votes.yes + saved.votes.no}` : 'No votes yet'}</dd></div>
          </dl>}
          {saved.read && <p className="hint">Read from your website {ago(saved.read.at) === 'now' ? 'just now' : `${ago(saved.read.at)} ago`}. {saved.read.mark ? 'It follows the page once a week, until you change the words here.' : 'You changed the words, so it stays as it is.'}</p>}
          {!isNew && help && saved.public && saved.live && (openHelp ? <Button icon="eye" onClick={() => openHelp(articlePath(saved))}>Open in the help center</Button> : <a className="btn plain" href={`${base}/help/${articlePath(saved)}`} target="_blank" rel="noopener noreferrer"><Icon name="eye" size={18} />Open in the help center</a>)}
          {!isNew && changed && <Button look="quiet" onClick={() => { setD(saved); setBefore(null); }}>Go back to what is saved</Button>}
          {!isNew && <Delete what="article" run={() => act(() => call('DELETE', `articles/${saved.id}`), 'Deleted').then((r) => { if (r) { over.current = true; go('knowledge'); } })} />}
        </aside>
      </div>
    </section>
  );
};

/** The names and the order of the collections. */
export const Collections = () => {
  const { state: s, call, act, go } = useDesk();
  const [name, setName] = useState('');
  const list = s.collections;
  const move = (i: number, by: number) => act(async () => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    await Promise.all(next.map((c, order) => (c.order === order ? null : call('PUT', `collections/${c.id}`, { order }))));
    return true;
  });
  return (
    <section className="editor">
      <div className="bar"><Button className="narrow" icon="back" look="quiet" aria-label="Back to all articles" onClick={() => go('knowledge')} /><h2>Collections</h2></div>
      <div className="form">
        <p className="hint">Articles that belong together, in the order that your help center shows them.</p>
        {list.map((c, i) => <CollectionRow key={c.id + c.updatedAt} c={c} n={s.articles.filter((a) => a.collectionId === c.id).length} up={i ? () => move(i, -1) : undefined} down={i < list.length - 1 ? () => move(i, 1) : undefined} />)}
        <form className="pull" onSubmit={(e) => { e.preventDefault(); void act(() => call('POST', 'collections', { name }), `${name.trim()} added`).then((r) => r && setName('')); }}><Text label={list.length ? 'Another one' : 'The first one'} value={name} set={setName} max={60} placeholder="Orders and delivery" /><Button type="submit" look="main" disabled={!name.trim()}>Add</Button></form>
      </div>
    </section>
  );
};
const CollectionRow = ({ c, n, up, down }: { c: { id: string; name: string; about: string }; n: number; up?: () => void; down?: () => void }) => {
  const { call, act } = useDesk();
  const [f, setF] = useState({ name: c.name, about: c.about });
  const changed = f.name !== c.name || f.about !== c.about;
  return (
    <div className="connect col">
      <div className="colhead"><b>{c.name}</b><i>{count(n, 'article')}</i><Button icon="up" look="quiet" aria-label={`Move ${c.name} up`} disabled={!up} onClick={up} /><Button icon="down" look="quiet" aria-label={`Move ${c.name} down`} disabled={!down} onClick={down} /></div>
      <Text label="Name" value={f.name} set={(name) => setF({ ...f, name })} max={60} />
      <Text label="One line about it" value={f.about} set={(about) => setF({ ...f, about })} max={200} />
      <div className="row">{changed && <Button look="main" disabled={!f.name.trim()} onClick={() => act(() => call('PUT', `collections/${c.id}`, f), 'Saved')}>Save</Button>}<Delete what="" word="Remove" run={() => act(() => call('DELETE', `collections/${c.id}`), 'Removed. Its articles are still here')} /></div>
    </div>
  );
};
