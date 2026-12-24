import { useEffect, useRef, useState } from 'react';
import type { Article } from '../../core/types.ts';
import { ago, count, useDesk } from '../client.ts';
import { Button, Delete, Empty, Switch, Text, Top, useDraft, useGlide } from '../ui.tsx';

const BLANK = { id: 'new', title: '', body: '', url: '', live: true, source: 'written' } as Article;
const SOURCE = { written: 'Written by you', imported: 'Imported', learned: 'Learned from a chat' };

/** Text files become articles, each named by its first heading. */
export const Files = ({ label = 'Files' }: { label?: string }) => {
  const { call, act } = useDesk();
  const upload = async (files: File[]) => {
    for (const f of files.slice(0, 30)) {
      const text = await f.text();
      const head = text.match(/^#\s+(.+)$/m);
      await act(() => call('POST', 'articles', { title: (head?.[1] ?? f.name.replace(/\.\w+$/, '')).slice(0, 160), body: head ? text.replace(head[0], '').trim() : text, source: 'imported' }), `${f.name} added`);
    }
  };
  return <label className="btn plain">{label}<input type="file" id="files" accept=".md,.txt,text/plain,text/markdown" multiple hidden onChange={(e) => { void upload([...(e.target.files ?? [])]); e.target.value = ''; }} /></label>;
};

/** Reads a whole website: shows the pages that were found, then turns the picked ones into articles. */
export const ReadSite = ({ start = '', done }: { start?: string; done?: () => void }) => {
  const { call, act, base } = useDesk();
  const [url, setUrl] = useState(base ? start : 'https://nouka.example');
  const [pages, setPages] = useState<{ url: string; have: boolean }[] | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [at, setAt] = useState(-1);
  const [looking, setLooking] = useState(false);
  const [end, setEnd] = useState<{ read: number; bad: string[] } | null>(null);
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);
  const picked = (pages ?? []).filter((p) => !off.has(p.url));
  const name = (u: string) => { const p = new URL(u).pathname.replace(/\/$/, ''); return p ? decodeURI(p) : 'Home page'; };
  const find = async () => {
    setLooking(true);
    setEnd(null);
    const r = await act(() => call('POST', 'articles/pages', { url }));
    if (r) { setPages(r.pages); setOff(new Set()); }
    setLooking(false);
  };
  const read = async () => {
    const bad: string[] = [];
    let i = 0;
    let finished = 0;
    // Three at a time, so that a small website is not hurried.
    await Promise.all([0, 1, 2].map(async () => {
      while (i < picked.length && !stop.current) {
        const p = picked[i++];
        await call('POST', 'articles/import', { url: p.url }).catch(() => bad.push(p.url));
        if (!stop.current) setAt(++finished);
      }
    }));
    if (stop.current) return;
    setAt(-1);
    setPages(null);
    setEnd({ read: picked.length - bad.length, bad });
    await act(async () => ({}), `${count(picked.length - bad.length, 'page')} read`);
    done?.();
  };
  return (
    <div className="readsite">
      <form className="pull" onSubmit={(e) => { e.preventDefault(); void find(); }}>
        <Text label="Read your whole website" hint={base ? 'It finds the pages, and you pick. Once a week it looks at them again.' : 'In this demo it reads an example website.'} value={url} set={base ? setUrl : () => {}} placeholder="https://" />
        <Button type="submit" look={pages ? 'plain' : 'main'} disabled={!url.trim() || looking || at >= 0}>{looking ? 'Looking' : pages ? 'Look again' : 'Find the pages'}</Button>
      </form>
      {pages && (pages.length ? <div className="pages">
        <ul>{pages.map((p) => <li key={p.url}><label><input type="checkbox" checked={!off.has(p.url)} disabled={at >= 0} onChange={() => setOff((o) => { const n = new Set(o); if (!n.delete(p.url)) n.add(p.url); return n; })} /><span>{name(p.url)}</span>{p.have && <i>read before</i>}</label></li>)}</ul>
        <div className="row"><Button look="main" disabled={!picked.length || at >= 0} onClick={() => { setAt(0); void read(); }}>{at >= 0 ? `Reading ${at} of ${picked.length}` : `Read ${count(picked.length, 'page')}`}</Button>
          {at < 0 && <Button look="quiet" onClick={() => setOff(picked.length ? new Set(pages.map((p) => p.url)) : new Set())}>{picked.length ? 'Pick none' : 'Pick all'}</Button>}</div>
        {at >= 0 && <progress max={picked.length} value={at} aria-label="Pages read" />}
      </div> : <p className="hint">No pages were found there.</p>)}
      {end && <p className="hint" role="status">{count(end.read, 'page')} read.{!!end.bad.length && ` ${count(end.bad.length, 'page')} had no text to read, or did not answer: ${end.bad.slice(0, 3).map(name).join(', ')}${end.bad.length > 3 ? ' and more' : ''}.`}</p>}
    </div>
  );
};

export const Knowledge = () => {
  const { state: s, call, act, go, id } = useDesk();
  const [q, setQ] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useGlide<HTMLElement>(id);
  // The article opens from the row that was pressed.
  const [from, setFrom] = useState(120);
  const rows = s.articles.filter((a) => `${a.title} ${a.body}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const picked = id === 'new' ? BLANK : s.articles.find((a) => a.id === id);
  return (
    <div className={`panes two ${picked || id === 'website' ? 'showing' : ''}`} style={{ '--from': `${from}px` } as React.CSSProperties} onClickCapture={(e) => { const row = (e.target as Element).closest('.artrow')?.getBoundingClientRect(); if (row) setFrom(row.top + row.height / 2 - e.currentTarget.getBoundingClientRect().top); }}>
      <section className="list glide" aria-label="Articles" ref={list}>
        <Top title="Knowledge" />
        <div className="row tools">
          <Button look="main" icon="plus" onClick={() => go('knowledge', 'new')}>Write</Button>
          <Button icon="link" onClick={() => setLink(link === null ? '' : null)}>Web page</Button>
          <Button icon="search" onClick={() => go('knowledge', 'website')}>Website</Button>
          <Files />
        </div>
        {link !== null && <form className="row inline" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const a = await act(() => call('POST', 'articles/import', { url: link }), 'Page imported. Read it once before you rely on it'); setBusy(false); if (a) { setLink(null); go('knowledge', a.id); } }}>
          <input id="import" aria-label="Address of the page" type="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} autoFocus /><Button type="submit" look="main" disabled={!link || busy}>{busy ? 'Reading' : 'Import'}</Button></form>}
        <input id="filter" type="search" className="filter" placeholder="Filter articles" aria-label="Filter articles" value={q} onChange={(e) => setQ(e.target.value)} />
        {rows.map((a) => (
          <button key={a.id} type="button" className={`artrow ${a.live ? '' : 'off'}`} aria-current={a.id === id} onClick={() => go('knowledge', a.id)}>
            <span><b>{a.title}</b><i>{a.live ? SOURCE[a.source] : 'Hidden from bots'}{a.used ? `, used ${count(a.used, 'time')}` : ''}</i></span><time>{ago(a.updatedAt)}</time>
          </button>
        ))}
        {!rows.length && <p className="calm">{q ? 'No article matches.' : 'Nothing here yet.'}</p>}
      </section>
      {id === 'website' ? <section className="editor"><div className="bar"><Button className="narrow" icon="back" look="quiet" aria-label="Back to all articles" onClick={() => go('knowledge')} /><h2>Read a website</h2></div><div className="form"><ReadSite start={s.settings.origins[0]} /></div></section> : picked ? <Editor key={picked.id} saved={picked} /> : <section className="editor"><Empty title="Pick an article, or write a new one">Short articles that answer one question each work best. Bots search them before every reply.</Empty></section>}
    </div>
  );
};

const Editor = ({ saved }: { saved: Article }) => {
  const { call, act, go } = useDesk();
  const { draft: d, set, changed } = useDraft(saved, saved.id + saved.updatedAt);
  const isNew = saved.id === 'new';
  const save = async () => {
    const a = await act(() => call(isNew ? 'POST' : 'PUT', isNew ? 'articles' : `articles/${saved.id}`, d), 'Saved');
    if (a && isNew) go('knowledge', a.id);
  };
  return (
    <section className="editor">
      <div className="bar"><Button className="narrow" icon="back" look="quiet" aria-label="Back to all articles" onClick={() => go('knowledge')} /><h2>{isNew ? 'New article' : 'Edit article'}</h2><Button look="main" disabled={!changed || !d.title.trim() || !d.body.trim()} onClick={save}>Save</Button></div>
      <div className="form">
        <Text label="Title" hint="Write it the way a visitor would ask." value={d.title} set={set('title')} max={160} />
        <Text label="Article" value={d.body} set={set('body')} rows={12} />
        <Text label="Link" hint="Optional. Visitors see it as the source." value={d.url} set={set('url')} placeholder="https://" />
        {saved.read && <p className="hint">Read from your website {ago(saved.read.at) === 'now' ? 'just now' : `${ago(saved.read.at)} ago`}. {saved.read.mark ? 'It follows the page once a week, until you change the words here.' : 'You changed the words, so it stays as it is.'}</p>}
        <Switch label="Bots can use this" on={d.live} set={set('live')} />
        {!isNew && <Delete what="article" run={() => act(() => call('DELETE', `articles/${saved.id}`), 'Deleted').then(() => go('knowledge'))} />}
      </div>
    </section>
  );
};
