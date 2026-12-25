import { useState } from 'react';
import type { Blocked } from '../../core/types.ts';
import { ago, count, useDesk } from '../client.ts';
import { Button, Field, Icon } from '../ui.tsx';

interface Round { done: number; first: number; bad: { name: string; conversationId: string; why: string }[]; after: string; left: number }

/** Looks at every file again, and keeps the list of files that nobody can send. */
export const SumsPart = ({ total }: { total: number }) => {
  const { state: { settings: s }, call, act, go } = useDesk();
  const [run, setRun] = useState<Round | null>(null);
  const [busy, setBusy] = useState(false);
  const [sum, setSum] = useState('');
  const check = async () => {
    setBusy(true);
    let all: Round = { done: 0, first: 0, bad: [], after: '', left: 1 };
    setRun(all);
    while (all.left) {
      const r: Round | null = await act(() => call('POST', 'safety/verify', { after: all.after }));
      if (!r) { setRun(null); break; }
      all = { done: all.done + r.done, first: all.first + r.first, bad: [...all.bad, ...r.bad], after: r.after, left: r.done ? r.left : 0 };
      setRun(all);
    }
    setBusy(false);
  };
  const add = async () => { if (await act(() => call('POST', 'blocked', { sum }), 'Blocked')) setSum(''); };
  const blocked: Blocked[] = s.blocked ?? [];
  const fine = run && !busy && !run.bad.length;
  return <>
    <section className="form">
      <h2>Checksums</h2>
      <p className="hint under-title">Every file gets a checksum (SHA-256) when it is checked. Supportium compares it each time someone opens the file, so a file that was changed or swapped on your server or in your storage stays closed.</p>
      <div className="stored"><Icon name={run?.bad.length ? 'x' : 'shield'} size={26} /><span role="status"><b>{busy ? `Looking at ${run!.done} of ${run!.done + run!.left}` : run?.bad.length ? `${count(run.bad.length, 'file')} ${run.bad.length === 1 ? 'is' : 'are'} not right` : fine ? (run.done ? `${run.done === 1 ? 'The one file is' : `All ${run.done} files are`} as they were` : 'There are no files yet') : `${count(total, 'file')} in your chats`}</b><i>{fine && run.first ? `${count(run.first, 'older file')} got a checksum for the first time.` : run?.bad.length ? 'They stay closed for everyone.' : 'Look at all of them whenever you like, such as after moving to another server.'}</i></span><Button disabled={busy || !total} onClick={check}>Check all files</Button></div>
      {!!run?.bad.length && <ul className="stops">{run.bad.map((b, i) => <li key={i}><span><b>{b.name}</b><i>{b.why}</i></span><button type="button" className="link" onClick={() => go('inbox', b.conversationId)}>See the chat</button></li>)}</ul>}
    </section>
    <section className="form">
      <h2>Blocked files</h2>
      <p className="hint under-title">A blocked file cannot be sent or opened here, whatever it is called. Open a file in a chat to block it, or paste a checksum that someone warned you about.</p>
      {!!blocked.length && <ul className="stops">{blocked.map((b) => <li key={b.sum}><span><b>{b.name || 'A checksum you added'}</b><i className="sumline">{b.sum}</i></span><time>{ago(b.at)}</time><button type="button" className="link" onClick={() => act(() => call('DELETE', `blocked/${b.sum}`), 'It can be sent again')}>Unblock</button></li>)}</ul>}
      <form className="addsum" onSubmit={(e) => { e.preventDefault(); void add(); }}><Field label="SHA-256 checksum">{(x) => <input id={x} value={sum} onChange={(e) => setSum(e.target.value)} spellCheck={false} autoComplete="off" placeholder="64 characters" />}</Field><Button type="submit" disabled={!/^\s*[0-9a-f]{64}\s*$/i.test(sum)}>Block it</Button></form>
    </section>
  </>;
};
