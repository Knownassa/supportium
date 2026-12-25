import { useEffect, useRef, useState } from 'react';
import { asMany, asOne, wantsMany, type Part } from '../../core/paper.ts';
import { count, useDesk } from '../client.ts';
import { Button, Icon } from '../ui.tsx';

interface Doc { key: number; name: string; parts: Part[]; many: boolean; off: Set<number>; /** Which of its articles is open to read. */ open: number }

/** Turns PDF, Word, Excel, PowerPoint and text files into articles. The owner sees them before they are added. */
export const ReadFiles = ({ done }: { done?: () => void }) => {
  const { state: s, call, act } = useDesk();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [bad, setBad] = useState<{ name: string; why: string }[]>([]);
  const [reading, setReading] = useState('');
  const [at, setAt] = useState(-1);
  const [over, setOver] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const next = useRef(0);
  const gone = useRef(false);
  useEffect(() => () => { gone.current = true; }, []);
  const read = async (files: File[]) => {
    setBad([]);
    const { readPaper } = await import('../papers.ts');
    for (const f of files.slice(0, 20)) {
      setReading(f.name);
      try {
        const { name, parts } = await readPaper(f);
        if (gone.current) return;
        setDocs((all) => [...all, { key: ++next.current, name, parts, many: wantsMany(parts), off: new Set(), open: -1 }]);
      } catch (e) {
        if (gone.current) return;
        setBad((b) => [...b, { name: f.name, why: (e as Error).message }]);
      }
    }
    setReading('');
  };
  const set = (key: number, more: Partial<Doc>) => setDocs((all) => all.map((d) => (d.key === key ? { ...d, ...more } : d)));
  const made = (d: Doc) => (d.many ? asMany(d.name, d.parts) : asOne(d.name, d.parts));
  /** The same file again brings the article it made up to date. */
  const known = (p: Part) => s.articles.find((a) => a.source === 'imported' && !a.url && a.title === p.title);
  const picked = docs.flatMap((d) => made(d).filter((_, i) => !d.off.has(i)));
  const add = async () => {
    setAt(0);
    let failed = 0;
    // The last one first, so that the list of articles reads like the file.
    for (const [i, p] of [...picked].reverse().entries()) {
      const old = known(p);
      await (old ? call('PUT', `articles/${old.id}`, { ...old, body: p.body }) : call('POST', 'articles', { ...p, source: 'imported' })).catch(() => failed++);
      if (gone.current) return;
      setAt(i + 1);
    }
    setAt(-1);
    setDocs([]);
    await act(async () => ({}), failed ? `${count(failed, 'article')} could not be added` : `${count(picked.length, 'article')} added`);
    done?.();
  };
  return (
    <div className="readsite" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void read([...e.dataTransfer.files]); }}>
      <button type="button" className={`dropbox ${over ? 'over' : ''}`} disabled={!!reading || at >= 0} onClick={() => pick.current?.click()}>
        <Icon name="file" size={26} /><b aria-live="polite">{reading ? `Reading ${reading}` : docs.length ? 'Add another file' : 'Pick files, or drop them here'}</b><i>PDF, Word, Excel, PowerPoint, CSV and text. They are read right here in your browser, and only the articles are kept.</i>
      </button>
      <input ref={pick} type="file" id="files" accept=".pdf,.docx,.xlsx,.pptx,.csv,.md,.txt" multiple hidden onChange={(e) => { void read([...(e.target.files ?? [])]); e.target.value = ''; }} />
      {bad.map((b, i) => <p key={i} className="wrong" role="alert"><b>{b.name}</b> {b.why}</p>)}
      {docs.map((d) => {
        const all = made(d);
        return <div key={d.key} className="pages">
          <div className="paperhead"><b>{d.name}</b>
            {d.parts.length > 1 && <div className="sift" role="group" aria-label={`How ${d.name} is added`}>{[true, false].map((many) => <button key={String(many)} type="button" aria-pressed={d.many === many} disabled={at >= 0} onClick={() => set(d.key, { many, off: new Set(), open: -1 })}>{many ? count(asMany(d.name, d.parts).length, 'article') : 'All in one'}</button>)}</div>}
            <Button look="quiet" icon="x" aria-label={`Leave ${d.name} out`} disabled={at >= 0} onClick={() => setDocs((x) => x.filter((o) => o !== d))} /></div>
          <ul>{all.map((p, i) => <li key={i}>
            <label><input type="checkbox" checked={!d.off.has(i)} aria-label={p.title} disabled={at >= 0} onChange={() => { const off = new Set(d.off); if (!off.delete(i)) off.add(i); set(d.key, { off }); }} /><span>{p.title}</span>{known(p) && <i>updates the one you have</i>}<button type="button" className="link" aria-expanded={d.open === i} aria-label={`${d.open === i ? 'Close' : 'Read'} ${p.title}`} onClick={(e) => { e.preventDefault(); set(d.key, { open: d.open === i ? -1 : i }); }}>{d.open === i ? 'Close' : 'Read'}</button></label>
            {d.open === i && <pre className="peek">{p.body.slice(0, 3000)}{p.body.length > 3000 && '…'}</pre>}
          </li>)}</ul>
        </div>;
      })}
      {!!docs.length && <div className="row"><Button look="main" disabled={!picked.length || at >= 0 || !!reading} onClick={() => void add()}>{at >= 0 ? `Adding ${at} of ${picked.length}` : `Add ${count(picked.length, 'article')}`}</Button></div>}
    </div>
  );
};
