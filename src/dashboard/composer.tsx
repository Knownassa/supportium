import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Attached } from '../core/types.ts';
import { LARGEST, smaller } from '../widget/post.ts';
import { canRecord, clock, startVoice, type Recording } from '../widget/voice.ts';
import { PanelBox, Rows, sift, useRows, type Item, type Panel, type Writing } from './palette.tsx';
import { Area, Icon } from './ui.tsx';

export interface Sending {
  send(data: Blob, name: string, secs?: number): Promise<Attached>;
  drop(id: string): void;
}
interface Going { key: number; name: string; look?: string; why?: string; file?: Attached }
let next = 1;
const MOST = 5;

/** What was half written in each chat, until the page is closed. */
const drafts = new Map<string, string>();

interface ComposerProps {
  label: string;
  hint?: ReactNode;
  before?: ReactNode;
  /** Told now and then while something is being written. */
  typing?: () => void;
  /** Lets files and voice messages be sent too. */
  files?: Sending;
  send: (text: string, files: Attached[]) => Promise<boolean>;
  /** Where the words wait when another chat is opened. */
  keep?: string;
  /** What "/" offers. */
  commands?: Item[];
  /** What "@" offers. */
  names?: Item[];
  /** Lists behind buttons. */
  panels?: Panel[];
  /** Above the field, while it is empty. */
  above?: (w: Writing) => ReactNode;
  /** Only the team reads this. */
  aside?: boolean;
  /** Runs after a message that was sent with Ctrl or Command and Enter. */
  then?: () => void;
  most?: number;
}

/** Where the owner writes. Keeps the words and the files if sending fails. */
export const Composer = ({ label, hint, before, send, typing, files, keep, commands, names, panels, above, aside, then, most = 6000 }: ComposerProps) => {
  const [text, setText] = useState(() => (keep && drafts.get(keep)) || '');
  const [caret, setCaret] = useState(0);
  const [shut, setShut] = useState(-1);
  const [panel, setPanel] = useState('');
  const [undo, setUndo] = useState<{ was: string; now: string; said: string } | null>(null);
  const [thinks, setThinks] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const place = useRef<[number, number] | null>(null);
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

  useEffect(() => { if (keep) text ? drafts.set(keep, text) : drafts.delete(keep); }, [keep, text]);
  const field = () => form.current?.querySelector('textarea');
  // After words were put in for them, the cursor stands behind them, or on the first gap to fill in.
  useLayoutEffect(() => {
    const el = field();
    if (!place.current || !el) return;
    el.focus();
    el.setSelectionRange(...place.current);
    setCaret(place.current[1]);
    place.current = null;
  }, [text, thinks]);

  /** The "/" or "@" before the cursor, and what was typed after it. */
  const typed = text.slice(0, caret);
  const mark = (commands && /(?:^|\s)(\/)([^\s/]{0,24})$/.exec(typed)) || (names && /(?:^|\s)(@)([^@\n]{0,30})$/.exec(typed)) || null;
  const from = mark ? caret - mark[2].length - 1 : -1;
  // A name that is written out needs no list any more.
  const whole = mark?.[1] === '@' && names!.some((n) => mark[2].toLowerCase().startsWith(`${n.name.toLowerCase()} `));
  const found = mark && !whole && from !== shut && !panel ? sift(mark[1] === '/' ? commands! : names!, mark[2]).slice(0, mark[2] ? 7 : 40) : [];
  useEffect(() => { if (from < 0) setShut(-1); }, [from]);

  /** Puts words in place of a part of the text, and the cursor behind them. */
  const put = (all: string, start: number, words: string) => {
    const gap = /\[[^\]\n]{2,80}\](?!\()/.exec(words);
    place.current = gap ? [start + gap.index, start + gap.index + gap[0].length] : [start + words.length, start + words.length];
    write(all);
  };
  const tools = (all: string, start: number, end: number): Writing => ({
    text: all.trim(),
    insert: (words) => {
      const lead = start > 0 && !/\s$/.test(all.slice(0, start)) ? ' ' : '';
      put(all.slice(0, start) + lead + words + all.slice(end), start + lead.length, words);
    },
    rewrite: async (work, said) => {
      setThinks(true);
      setBad('');
      try {
        const now = await work();
        if (!here.current) return;
        setUndo({ was: all, now, said });
        put(now, 0, now);
      } catch (e) {
        setBad((e as Error).message);
      }
      if (here.current) setThinks(false);
    },
    // The panel has a field of its own, so the cursor goes there.
    open: (p) => { place.current = null; setPanel(p); },
    clear: () => { setText(''); setUndo(null); },
  });
  const pick = (i: Item, do_ = i.run) => {
    // The command itself is not part of the message.
    const rest = text.slice(0, from) + text.slice(caret);
    place.current = [from, from];
    setText(rest);
    setCaret(from);
    do_(tools(rest, from, from));
  };
  const rows = useRows(found, pick, () => setShut(from));
  const now = () => { const el = field(); return tools(text, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length); };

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
  // Files wait here while something is written that takes none.
  const tray = files ? going : [];
  const ready = tray.flatMap((g) => g.file ?? []);
  const waits = tray.some((g) => !g.file && !g.why);
  const able = (!!text.trim() || !!ready.length) && !waits && !busy && !thinks;
  const go = async (more = false) => {
    const said = text.trim();
    if (!able) return;
    setBusy(true);
    setText('');
    setUndo(null);
    const was = tray;
    if (files) setGoing([]);
    if (!(await send(said, ready))) {
      setText((now) => now || said);
      if (keep && !here.current) drafts.set(keep, said);
      setGoing((now) => [...was, ...now]);
    } else if (more) then?.();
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
  /** Bold with a key, and an address pasted over words makes them a link. */
  const wrap = (a: string, b: string) => {
    const el = field()!;
    const [s, e] = [el.selectionStart, el.selectionEnd];
    if (s === e) return false;
    place.current = [s + a.length, e + a.length];
    write(text.slice(0, s) + a + text.slice(s, e) + b + text.slice(e));
    return true;
  };
  const full = !!(before || panels || commands);
  const shown = panels?.find((p) => p.id === panel);
  const menu = !!found.length;
  return (
    <div className={`compose ${aside ? 'aside' : ''}`}>
      {bad && <p className="hint warn" role="alert">{bad}</p>}
      {undo && undo.now === text ? <p className="hunch"><Icon name="spark" size={18} /><span>{undo.said}</span><button type="button" onClick={() => { const { was } = undo; setUndo(null); put(was, 0, was); }}>{undo.was.trim() ? 'Take mine back' : 'Remove it'}</button></p> : !text && !tray.length && !voice && !thinks && above?.(now())}
      {menu && <div className="palette"><Rows id="cmd" label={mark![1] === '/' ? 'Commands' : 'Names'} items={found} at={rows.at} hover={rows.setAt} pick={pick} also={(i) => pick(i, i.also!.run)} /></div>}
      {shown && <PanelBox key={shown.id} panel={shown} w={now()} close={() => { setPanel(''); field()?.focus(); }} />}
      <form ref={form} className={`${over ? 'over' : ''} ${thinks ? 'thinks' : ''}`} onSubmit={(e) => { e.preventDefault(); void go(); }}
        onDragOver={(e) => { if (carries(e)) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (!carries(e)) return; e.preventDefault(); setOver(false); add([...e.dataTransfer.files]); }}>
        {!!tray.length && !voice && <div className="tray">{tray.map((g) => (
          <div key={g.key} className={g.why ? 'bad' : ''} title={g.name}>{g.look ? <img src={g.look} alt="" /> : <span><Icon name="file" size={19} /></span>}<div><b>{g.name}</b><i role={g.why ? 'alert' : 'status'}>{g.why ?? (g.file ? 'Checked' : 'Checking it')}</i></div><button type="button" aria-label={`Remove ${g.name}`} onClick={() => off(g)}><Icon name="x" size={16} /></button></div>))}</div>}
        {voice ? <div className="talking"><button type="button" aria-label="Throw it away" disabled={busy} onClick={quiet}><Icon name="bin" /></button><i className="lit" /><b role="timer">{clock(voice.secs)}</b><span aria-hidden="true">{busy ? 'Checking it' : voice.wave.map((l, i) => <s key={i} style={{ height: `${Math.round(12 + l * 88)}%` }} />)}</span><button type="button" className="sendit" aria-label="Send the voice message" disabled={busy} onClick={say}><Icon name="send" size={20} /></button></div> : <div className={`writeline ${full ? 'full' : ''}`}>
          {before}
          {files && <><input ref={picker} type="file" multiple hidden onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }} /><button type="button" className="tool" aria-label="Add a file" title="Add a file" onClick={() => picker.current?.click()}><Icon name="clip" /></button></>}
          {panels?.map((p) => <button key={p.id} type="button" className={`tool ${p.signs ? 'roomy' : ''}`} aria-label={p.label} title={p.label} aria-expanded={panel === p.id} disabled={thinks} onClick={() => setPanel(panel === p.id ? '' : p.id)}><Icon name={p.icon} /></button>)}
          {commands && <button type="button" className="tool roomy" aria-label="Commands" title="Commands, or type /" aria-expanded={menu && mark![1] === '/'} onClick={() => { if (menu) return setShut(from); setPanel(''); setShut(-1); const el = field(); const [s, e] = [el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length]; const lead = s && !/\s$/.test(text.slice(0, s)) ? ' /' : '/'; put(text.slice(0, s) + lead + text.slice(e), s, lead); }}><Icon name="slash" /></button>}
          <Area id="say" rows={1} value={text} placeholder={label} aria-label={label} maxLength={most} readOnly={thinks} onChange={(e) => { setCaret(e.target.selectionStart); write(e.target.value); }}
            {...((commands || names) && { 'aria-autocomplete': 'list' as const })} {...(menu && { 'aria-controls': 'cmd', 'aria-activedescendant': `cmd-${rows.at}` })}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
            onPaste={(e) => {
              const got = [...e.clipboardData.files];
              const words = e.clipboardData.getData('text/plain').trim();
              if (files && got.length && !words) { e.preventDefault(); add(got); } else if (/^https?:\/\/[^\s()]+$/.test(words) && wrap('[', `](${words})`)) e.preventDefault();
            }}
            onKeyDown={(e) => {
              if (menu && rows.keys(e)) return;
              const mod = e.ctrlKey || e.metaKey;
              if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); wrap('**', '**'); }
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void go(mod); }
            }} />
          {files && canRecord() && !text.trim() && !going.length ? <button type="button" className="sendit soft" aria-label="Record a voice message" title="Record a voice message" disabled={busy} onClick={talk}><Icon name="mic" size={20} /></button>
            : <button type="submit" className="sendit" aria-label={aside ? 'Save the note' : 'Send'} disabled={!able}><Icon name="send" size={20} /></button>}
        </div>}
      </form>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
};
