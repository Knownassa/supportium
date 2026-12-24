import { useState } from 'react';
import type { Article } from '../../core/types.ts';
import { ago, count, useDesk } from '../client.ts';
import { Button, Delete, Empty, Switch, Text, Top, useDraft } from '../ui.tsx';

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

export const Knowledge = () => {
  const { state: s, call, act, go, id } = useDesk();
  const [q, setQ] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = s.articles.filter((a) => `${a.title} ${a.body}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const picked = id === 'new' ? BLANK : s.articles.find((a) => a.id === id);
  return (
    <div className={`panes two ${picked ? 'picked' : ''}`}>
      <section className="list" aria-label="Articles">
        <Top title="Knowledge" />
        <div className="row tools">
          <Button look="main" icon="plus" onClick={() => go('knowledge', 'new')}>Write</Button>
          <Button icon="link" onClick={() => setLink(link === null ? '' : null)}>Web page</Button>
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
      {picked ? <Editor key={picked.id} saved={picked} /> : <section className="editor"><Empty title="Pick an article, or write a new one">Short articles that answer one question each work best. Bots search them before every reply.</Empty></section>}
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
        <Switch label="Bots can use this" on={d.live} set={set('live')} />
        {!isNew && <Delete what="article" run={() => act(() => call('DELETE', `articles/${saved.id}`), 'Deleted').then(() => go('knowledge'))} />}
      </div>
    </section>
  );
};
