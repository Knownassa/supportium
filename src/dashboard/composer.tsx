import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Attached } from '../core/types.ts';
import { LARGEST, smaller } from '../widget/post.ts';
import { canRecord, clock, startVoice, type Recording } from '../widget/voice.ts';
import { Area, Icon } from './ui.tsx';

export interface Sending {
  send(data: Blob, name: string, secs?: number): Promise<Attached>;
  drop(id: string): void;
}
interface Going { key: number; name: string; look?: string; why?: string; file?: Attached }
let next = 1;
const MOST = 5;

/** Where the owner writes. Keeps the words and the files if sending fails. */
export const Composer = ({ label, hint, before, send, typing, files }: { label: string; hint?: string; before?: ReactNode; /** Told now and then while something is being written. */ typing?: () => void; /** Lets files and voice messages be sent too. */ files?: Sending; send: (text: string, files: Attached[]) => Promise<boolean> }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [going, setGoing] = useState<Going[]>([]);
  const [over, setOver] = useState(false);
  const [voice, setVoice] = useState<{ secs: number; wave: number[] } | null>(null);
  const [bad, setBad] = useState('');
  const told = useRef(0);
  const picker = useRef<HTMLInputElement>(null);
  const recording = useRef<Recording | null>(null);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; recording.current?.cancel(); }; }, []);

  const write = (v: string) => {
    setText(v);
    if (!typing || !v.trim() || Date.now() - told.current < 3000) return;
    told.current = Date.now();
    typing();
  };
  const change = (key: number, now: Partial<Going>) => setGoing((all) => all.map((g) => (g.key === key ? { ...g, ...now } : g)));
  const add = (list: File[]) => {
    if (!files) return;
    const room = MOST - going.filter((g) => !g.why).length;
    const fresh = list.slice(0, Math.max(0, room)).map((f) => ({ f, key: next++ }));
    setBad(list.length > room ? 'Five files is the most for one message.' : '');
    setGoing((all) => [...all, ...fresh.map(({ f, key }) => ({ key, name: f.name || 'Picture', ...(/^image\/(png|jpeg|gif|webp)$/.test(f.type) && { look: URL.createObjectURL(f) }) }))]);
    for (const { f, key } of fresh)
      void smaller(f).then((data) => {
        if (data.size > LARGEST) throw new Error('This file is too large. The most is 10 MB.');
        return files.send(data, f.name || 'picture.png');
      }).then((file) => change(key, { file, name: file.name }), (e) => change(key, { why: (e as Error).message }));
  };
  const off = (g: Going) => {
    if (g.look) URL.revokeObjectURL(g.look);
    if (g.file) files?.drop(g.file.id);
    setGoing((all) => all.filter((x) => x.key !== g.key));
  };
  const ready = going.flatMap((g) => g.file ?? []);
  const waits = going.some((g) => !g.file && !g.why);
  const able = (!!text.trim() || !!ready.length) && !waits && !busy;
  const go = async () => {
    const said = text.trim();
    if (!able) return;
    setBusy(true);
    setText('');
    const was = going;
    setGoing([]);
    if (!(await send(said, ready))) {
      setText((now) => now || said);
      setGoing((now) => [...was, ...now]);
    }
    if (here.current) setBusy(false);
  };
  const quiet = () => { recording.current?.cancel(); recording.current = null; setVoice(null); };
  const talk = async () => {
    setBad('');
    try {
      const r = await startVoice((secs, loud) => setVoice((v) => ({ secs, wave: [...(v?.wave ?? []), loud].slice(-56) })), () => void say());
      if (!here.current) return r.cancel();
      recording.current = r;
      setVoice({ secs: 0, wave: [] });
    } catch {
      setBad('The microphone is not allowed. Your browser can allow it, beside the address of this page.');
    }
  };
  const say = async () => {
    const r = recording.current;
    if (!r || !files) return;
    recording.current = null;
    setBusy(true);
    try {
      const { data, secs, name } = await r.stop();
      await send('', [await files.send(data, name, secs)]);
    } catch (e) {
      setBad((e as Error).message);
    }
    if (!here.current) return;
    setVoice(null);
    setBusy(false);
  };
  const carries = (e: React.DragEvent) => !!files && e.dataTransfer.types.includes('Files');
  return (
    <div className="compose">
      {bad && <p className="hint warn" role="alert">{bad}</p>}
      <form className={over ? 'over' : ''} onSubmit={(e) => { e.preventDefault(); void go(); }}
        onDragOver={(e) => { if (carries(e)) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (!carries(e)) return; e.preventDefault(); setOver(false); add([...e.dataTransfer.files]); }}>
        {!!going.length && !voice && <div className="tray">{going.map((g) => (
          <div key={g.key} className={g.why ? 'bad' : ''} title={g.name}>{g.look ? <img src={g.look} alt="" /> : <span><Icon name="file" size={19} /></span>}<div><b>{g.name}</b><i role={g.why ? 'alert' : 'status'}>{g.why ?? (g.file ? 'Checked' : 'Checking it')}</i></div><button type="button" aria-label={`Remove ${g.name}`} onClick={() => off(g)}><Icon name="x" size={16} /></button></div>))}</div>}
        {voice ? <div className="talking"><button type="button" aria-label="Throw it away" disabled={busy} onClick={quiet}><Icon name="bin" /></button><i className="lit" /><b role="timer">{clock(voice.secs)}</b><span aria-hidden="true">{busy ? 'Checking it' : voice.wave.map((l, i) => <s key={i} style={{ height: `${Math.round(12 + l * 88)}%` }} />)}</span><button type="button" className="sendit" aria-label="Send the voice message" disabled={busy} onClick={say}><Icon name="send" size={20} /></button></div> : <div className="writeline">
          {before}
          {files && <><input ref={picker} type="file" multiple hidden onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }} /><button type="button" className="tool" aria-label="Add a file" title="Add a file" onClick={() => picker.current?.click()}><Icon name="clip" /></button></>}
          <Area id="say" rows={1} value={text} placeholder={label} aria-label={label} maxLength={6000} onChange={(e) => write(e.target.value)}
            onPaste={(e) => { const got = [...e.clipboardData.files]; if (files && got.length && !e.clipboardData.getData('text/plain')) { e.preventDefault(); add(got); } }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void go(); } }} />
          {files && canRecord() && !text.trim() && !going.length ? <button type="button" className="sendit soft" aria-label="Record a voice message" title="Record a voice message" disabled={busy} onClick={talk}><Icon name="mic" size={20} /></button>
            : <button type="submit" className="sendit" aria-label="Send" disabled={!able}><Icon name="send" size={20} /></button>}
        </div>}
      </form>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
};
