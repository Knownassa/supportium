// Files in a chat, the way the team sees them.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { sizeOf } from '../core/attach.ts';
import type { Attached } from '../core/types.ts';
import { clock } from '../widget/voice.ts';
import { Button, Icon } from './ui.tsx';

/** Opens a file of the chat that is shown. */
export const FilesContext = createContext<((id: string) => Promise<Blob>) | null>(null);

const useFile = () => {
  const open = useContext(FilesContext);
  const kept = useRef('');
  useEffect(() => () => { if (kept.current) URL.revokeObjectURL(kept.current); }, []);
  return async (id: string) => (kept.current ||= open ? URL.createObjectURL(await open(id)) : '');
};

const Picture = ({ f }: { f: Attached }) => {
  const get = useFile();
  const [src, setSrc] = useState('');
  const [gone, setGone] = useState(false);
  const [large, setLarge] = useState(false);
  const shut = useRef<HTMLButtonElement>(null);
  useEffect(() => { let off = false; get(f.id).then((s) => !off && setSrc(s), () => !off && setGone(true)); return () => { off = true; }; }, [f.id]);
  useEffect(() => {
    if (!large) return;
    shut.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setLarge(false);
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [large]);
  if (gone) return <span className="filed"><Icon name="file" /><span><b>{f.name}</b><i>Not here any more</i></span></span>;
  return <>
    <button type="button" className="pictured" aria-label={`Open ${f.name}`} style={f.width ? { aspectRatio: `${f.width} / ${f.height}` } : undefined} onClick={() => setLarge(true)}>{src && <img src={src} alt={f.name} />}</button>
    {large && <div className="large" role="dialog" aria-label={f.name} onClick={(e) => e.target === e.currentTarget && setLarge(false)}><img src={src} alt={f.name} /><button ref={shut} type="button" className="btn only" aria-label="Close" onClick={() => setLarge(false)}><Icon name="x" /></button></div>}
  </>;
};
const Voice = ({ f }: { f: Attached }) => {
  const get = useFile();
  const audio = useRef<HTMLAudioElement | null>(null);
  const [at, setAt] = useState(0);
  const [on, setOn] = useState(false);
  useEffect(() => () => audio.current?.pause(), []);
  const long = f.secs ?? 1;
  const press = async () => {
    if (!audio.current) {
      const a = (audio.current = new Audio(await get(f.id)));
      a.ontimeupdate = () => setAt(a.currentTime);
      a.onplay = () => setOn(true);
      a.onpause = () => setOn(false);
      a.onended = () => setAt(0);
    }
    if (audio.current.paused) await audio.current.play().catch(() => setOn(false));
    else audio.current.pause();
  };
  return <div className="spoken"><div><Button icon={on ? 'pause' : 'play'} look="main" aria-label={on ? 'Pause' : 'Play the voice message'} onClick={press} /><progress max={long} value={at} aria-label="How far it has played" /><time>{clock(at || long)}</time></div>{f.words ? <p>{f.words}</p> : null}</div>;
};
const Row = ({ f }: { f: Attached }) => {
  const get = useFile();
  const save = async () => { const a = Object.assign(document.createElement('a'), { href: await get(f.id), download: f.name }); a.click(); };
  return <button type="button" className="filed" onClick={() => void save().catch(() => {})}><Icon name="file" /><span><b>{f.name}</b><i>{sizeOf(f.size)}</i></span><Icon name="get" size={18} /></button>;
};
export const FileList = ({ files }: { files?: Attached[] }) => <>{files?.map((f) => <div className="afile" key={f.id}>{f.kind === 'picture' ? <Picture f={f} /> : f.kind === 'voice' ? <Voice f={f} /> : <Row f={f} />}</div>)}</>;
