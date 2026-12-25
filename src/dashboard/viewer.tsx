// Opens the files of a chat right here: pictures, PDF, Office files, tables, plain text and voice messages.
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { sizeOf } from '../core/attach.ts';
import { MOST_ROWS, readCsv, readOffice, type Piece } from '../core/office.ts';
import { sumOf } from '../core/sum.ts';
import type { Attached } from '../core/types.ts';
import { FilesContext, Voice } from './files.tsx';
import type { Paper } from './pages.ts';
import { Button, Delete, Icon } from './ui.tsx';

export interface Facts { sum: string; was: string; by: 'visitor' | 'person'; scanned: 'built-in' | 'scanner'; away: boolean; at: string; blocked: boolean }
interface Loaded { blob: Blob; data: Uint8Array; url: string }

const LINES = 2000;
const KINDS: Record<string, string> = { 'application/pdf': 'PDF', 'text/csv': 'Table (CSV)', 'text/plain': 'Text' };
const kindOf = (f: Attached) => KINDS[f.type] ?? (/wordprocessingml/.test(f.type) ? 'Word document' : /spreadsheetml/.test(f.type) ? 'Excel workbook' : /presentationml/.test(f.type) ? 'PowerPoint slides' : f.kind === 'voice' ? 'Voice message' : `${f.type.split('/')[1]?.toUpperCase()} picture`);

const Grid = ({ rows }: { rows: string[][] }) => {
  const wide = Math.max(...rows.map((r) => r.length));
  return <div className="vgrid"><table><tbody>{rows.map((r, i) => <tr key={i}><th scope="row">{i + 1}</th>{Array.from({ length: wide }, (_, j) => <td key={j}>{r[j] ?? ''}</td>)}</tr>)}</tbody></table></div>;
};
const Part = ({ note, children }: { note: string; children: ReactNode }) => <div className="vpaper">{note && <p className="vnote">{note}</p>}{children}</div>;

const Words = ({ data }: { data: Uint8Array }) => {
  const lines = useMemo(() => new TextDecoder().decode(data).replace(/^\ufeff/, '').split(/\r?\n/), [data]);
  const [most, setMost] = useState(LINES);
  return <Part note=""><ol className="vlines">{lines.slice(0, most).map((l, i) => <li key={i}>{l || '\u00a0'}</li>)}</ol>{lines.length > most && <Button onClick={() => setMost(most + LINES * 2)}>Show more of {lines.length.toLocaleString('en')} lines</Button>}</Part>;
};
const Table = ({ data }: { data: Uint8Array }) => {
  const { rows, more } = useMemo(() => readCsv(new TextDecoder().decode(data)), [data]);
  return <Part note={more ? `These are the first ${MOST_ROWS.toLocaleString('en')} rows. Download the file for all of it.` : ''}>{rows.length ? <Grid rows={rows} /> : <p>This table is empty.</p>}</Part>;
};
const Office = ({ f, data, fail }: { f: Attached; data: Uint8Array; fail: (why: string) => void }) => {
  const [got, setGot] = useState<{ pieces: Piece[]; more: boolean } | null>(null);
  useEffect(() => { let off = false; readOffice(data, f.type).then((r) => !off && setGot(r), () => !off && fail('This file could not be read here. You can still download it.')); return () => { off = true; }; }, [data]);
  if (!got) return <Loading />;
  return <Part note={`Only the words are shown here, without pictures and layout.${got.more ? ' This is the first part of a long file.' : ''}`}>
    {got.pieces.length ? got.pieces.map((p, i) => p.t === 'table' ? <Grid key={i} rows={p.rows} /> : p.t === 'part' ? <h3 key={i} className="vpart">{p.v}</h3> : p.t === 'head' ? <h4 key={i}>{p.v}</h4> : <p key={i} className={p.t === 'item' ? 'vitem' : ''}>{p.v}</p>) : <p>There are no words in this file.</p>}
  </Part>;
};
const Loading = () => <p className="vwait" role="status">Opening it</p>;

/** One page of a PDF. It is drawn once it comes near. */
const Sheet = ({ paper, n, scale }: { paper: Paper; n: number; scale: number }) => {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(n === 1);
  const [words, setWords] = useState('');
  const { width, height } = paper.sizes[n - 1];
  useEffect(() => {
    if (near || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) setNear(true); }, { root: box.current!.closest('.vbody'), rootMargin: '900px 0px' });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [near]);
  useEffect(() => {
    if (!near) return;
    const t = setTimeout(() => void paper.draw(n, canvas.current!, scale).catch(() => {}), 60);
    return () => clearTimeout(t);
  }, [near, scale, paper, n]);
  useEffect(() => { if (near) void paper.words(n).then(setWords, () => {}); }, [near, paper, n]);
  return <div ref={box} className="vsheet" style={{ width: width * scale, height: height * scale }}><canvas ref={canvas} role="img" aria-label={`Page ${n}`} /><p className="sr">{words}</p></div>;
};
const Pdf = ({ data, zoom, fail }: { data: Uint8Array; zoom: number; fail: (why: string) => void }) => {
  const [paper, setPaper] = useState<Paper | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    let off = false;
    let open: Paper | null = null;
    // PDF.js takes the bytes for itself, so it gets a copy.
    import('./pdf.ts').then((m) => m.openPdf(data.slice())).then((p) => { open = p; if (off) p.close(); else setPaper(p); }, () => !off && fail('This PDF could not be opened here. You can still download it.'));
    return () => { off = true; open?.close(); };
  }, [data]);
  useEffect(() => {
    const see = () => setRoom(box.current?.clientWidth ?? 0);
    see();
    addEventListener('resize', see);
    return () => removeEventListener('resize', see);
  }, [paper]);
  const widest = paper ? Math.max(...paper.sizes.map((s) => s.width)) : 1;
  const scale = Math.min(1.5, Math.max(0.2, ((room || 800) - 4) / widest)) * zoom;
  return <div className="vpages" ref={box}>{paper ? paper.sizes.map((_, i) => <Sheet key={i} paper={paper} n={i + 1} scale={scale} />) : <Loading />}</div>;
};

const Sum = ({ label, value }: { label: string; value: string }) => {
  const [said, setSaid] = useState(false);
  const copy = () => void navigator.clipboard?.writeText(value).then(() => { setSaid(true); setTimeout(() => setSaid(false), 1600); }, () => {});
  return <div className="vsum"><span>{label}</span><code>{value}</code><Button look="quiet" icon="copy" onClick={copy}>{said ? 'Copied' : 'Copy'}</Button></div>;
};

const About = ({ f, facts, now }: { f: Attached; facts: Facts | null; now: string }) => {
  const box = useContext(FilesContext)!;
  if (!facts) return <Loading />;
  const same = now && facts.sum ? now === facts.sum : null;
  const sent = facts.was || facts.sum;
  return <>
    <dl>
      <dt>Kind</dt><dd>{kindOf(f)}</dd>
      <dt>Size</dt><dd>{sizeOf(f.size)}{f.width ? `, ${f.width} × ${f.height}` : ''}</dd>
      <dt>Sent by</dt><dd>{facts.by === 'visitor' ? 'The visitor' : 'Your team'}</dd>
      <dt>When</dt><dd>{new Date(facts.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</dd>
      <dt>Checked by</dt><dd>{facts.scanned === 'scanner' ? 'The built-in checks and your scanner' : 'The built-in checks'}</dd>
    </dl>
    <h3>Checksum</h3>
    {same !== null && <p className={`vsame ${same ? '' : 'no'}`}><Icon name={same ? 'check' : 'x'} size={18} />{same ? 'This is exactly the file that was checked.' : 'This is not the file that was checked. Don’t open it elsewhere.'}</p>}
    {facts.sum ? <Sum label={facts.was ? 'As it is kept here' : 'SHA-256'} value={facts.sum} /> : <p className="hint">This file is from before checksums. It gets one the next time your files are checked.</p>}
    {facts.was && <><Sum label="As it was sent" value={facts.was} /><p className="hint">The two differ because hidden notes, such as where a photo was taken, were removed.</p></>}
    {sent && (f.kind === 'document' || f.kind === 'text') && facts.by === 'visitor' && <a className="btn plain" href={`https://www.virustotal.com/gui/file/${sent}`} target="_blank" rel="noopener noreferrer">Look it up on VirusTotal</a>}
    {sent && (f.kind === 'document' || f.kind === 'text') && facts.by === 'visitor' && <p className="hint">Only the checksum goes there, never the file.</p>}
    {box.block && facts.by === 'visitor' && sent && !facts.blocked && <div className="vblock"><Delete what="this file" word="Block" run={() => void box.block!(f)} /><p className="hint">Nobody can open it here any more, and nobody can send it again. You can undo this in Settings, Files and safety.</p></div>}
  </>;
};

export const Viewer = ({ id, show, close }: { id: string; show: (id: string) => void; close: () => void }) => {
  const box = useContext(FilesContext)!;
  const files = box.files;
  const at = files.findIndex((f) => f.id === id);
  const f = files[at];
  const [got, setGot] = useState<Loaded | null>(null);
  const [why, setWhy] = useState('');
  const [facts, setFacts] = useState<Facts | null>(null);
  const [now, setNow] = useState('');
  const [zoom, setZoom] = useState(1);
  const [side, setSide] = useState(() => matchMedia('(min-width: 1000px)').matches);
  const el = useRef<HTMLDivElement>(null);
  const zooms = f?.kind === 'picture' || f?.type === 'application/pdf';
  useEffect(() => {
    if (!f) return;
    let off = false;
    let url = '';
    setGot(null); setWhy(''); setFacts(null); setNow(''); setZoom(1);
    box.open(f.id).then(async (blob) => {
      const data = new Uint8Array(await blob.arrayBuffer());
      if (off) return;
      url = URL.createObjectURL(blob);
      setGot({ blob, data, url });
      const sum = await sumOf(data);
      if (!off) setNow(sum);
    }).catch((e) => !off && setWhy((e as Error).message));
    box.facts(f.id).then((x) => !off && setFacts(x), () => {});
    return () => { off = true; if (url) URL.revokeObjectURL(url); };
  }, [f?.id]);
  const go = (by: number) => files.length > 1 && show(files[(at + by + files.length) % files.length].id);
  const near = (by: number) => setZoom((z) => Math.min(5, Math.max(0.5, Math.round(z * by * 100) / 100)));
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    el.current?.querySelector<HTMLElement>('[data-first]')?.focus();
    return () => from?.focus?.();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
      else if (zooms && (e.key === '+' || e.key === '=')) near(1.25);
      else if (zooms && e.key === '-') near(0.8);
      else if (zooms && e.key === '0') setZoom(1);
      else if (e.key === 'Tab') {
        // The page behind it waits until this is closed.
        const all = [...el.current!.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],[tabindex="0"]')];
        const edge = e.shiftKey ? all[0] : all.at(-1);
        if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0])?.focus(); }
      }
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  });
  if (!f) return null;
  const save = () => Object.assign(document.createElement('a'), { href: got!.url, download: f.name }).click();
  return <div className="viewer" role="dialog" aria-modal="true" aria-label={f.name} ref={el}>
    <header>
      <span className="vname"><b>{f.name}</b><i>{kindOf(f)}, {sizeOf(f.size)}{files.length > 1 && `, ${at + 1} of ${files.length}`}</i></span>
      {zooms && got && !why && <span className="vzoom"><button type="button" aria-label="Smaller" onClick={() => near(0.8)}>−</button><button type="button" aria-label="Back to the size that fits" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button><button type="button" aria-label="Larger" onClick={() => near(1.25)}>+</button></span>}
      <Button icon="panel" className="only" aria-label="Details" aria-pressed={side} onClick={() => setSide(!side)} />
      <Button icon="get" className="only" aria-label={`Download ${f.name}`} disabled={!got} onClick={save} />
      <Button icon="x" className="only" aria-label="Close" data-first onClick={close} />
    </header>
    <div className="vmain">
      <div className={`vbody ${f.kind}`} tabIndex={0} aria-label="What is in the file" key={f.id}>
        {why ? <div className="vwhy"><Icon name="shield" size={34} /><p>{why}</p>{got && <Button icon="get" onClick={save}>Download it</Button>}</div>
          : !got ? <Loading />
          : f.kind === 'picture' ? <div className="vpic"><img src={got.url} alt={f.name} style={zoom === 1 ? undefined : { maxWidth: 'none', maxHeight: 'none', width: `${zoom * 100}%` }} onDoubleClick={() => setZoom(zoom === 1 ? 2 : 1)} /></div>
          : f.kind === 'voice' ? <div className="vvoice"><Voice f={f} /></div>
          : f.type === 'application/pdf' ? <Pdf data={got.data} zoom={zoom} fail={setWhy} />
          : f.type === 'text/csv' ? <Table data={got.data} />
          : f.kind === 'text' ? <Words data={got.data} />
          : <Office f={f} data={got.data} fail={setWhy} />}
      </div>
      {side && <aside aria-label="About this file"><About f={f} facts={facts} now={now} /></aside>}
      {files.length > 1 && <><button type="button" className="vgo" aria-label="The file before" onClick={() => go(-1)}><Icon name="back" /></button><button type="button" className="vgo next" aria-label="The next file" onClick={() => go(1)}><Icon name="back" /></button></>}
    </div>
  </div>;
};
