import { useRef, useState, type ReactNode } from 'react';
import { Area, Icon } from './ui.tsx';

/** Where the owner writes. Keeps the words if sending fails. */
export const Composer = ({ label, hint, before, send, typing }: { label: string; hint?: string; before?: ReactNode; /** Told now and then while something is being written. */ typing?: () => void; send: (text: string) => Promise<boolean> }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const told = useRef(0);
  const write = (v: string) => {
    setText(v);
    if (!typing || !v.trim() || Date.now() - told.current < 3000) return;
    told.current = Date.now();
    typing();
  };
  const go = async () => {
    const said = text.trim();
    if (!said || busy) return;
    setBusy(true);
    setText('');
    if (!(await send(said))) setText((now) => now || said);
    setBusy(false);
  };
  return (
    <div className="compose">
      <form ref={form} onSubmit={(e) => { e.preventDefault(); void go(); }}>
        {before}
        <Area id="say" rows={1} value={text} placeholder={label} aria-label={label} maxLength={6000} onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void go(); } }} />
        <button type="submit" className="sendit" aria-label="Send" disabled={!text.trim() || busy}><Icon name="send" size={20} /></button>
      </form>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
};
