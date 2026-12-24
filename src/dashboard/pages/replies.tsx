import { useState } from 'react';
import { fillIn } from '../../core/assist.ts';
import type { Saved } from '../../core/types.ts';
import { count, useDesk } from '../client.ts';
import { Button, Delete, Icon, Text } from '../ui.tsx';

const FIRST = { name: '', text: '' };

/** One saved reply, open for changes. */
const Edit = ({ saved, done }: { saved?: Saved; done: () => void }) => {
  const { state: s, call, act } = useDesk();
  const [f, setF] = useState({ name: saved?.name ?? FIRST.name, text: saved?.text ?? FIRST.text });
  const save = () => act(() => call(saved ? 'PUT' : 'POST', saved ? `replies/${saved.id}` : 'replies', f), 'Saved for your whole team').then((r) => r && done());
  const add = (word: string) => setF({ ...f, text: `${f.text}${f.text && !/\s$/.test(f.text) ? ' ' : ''}{${word}}` });
  return (
    <div className="invite form">
      <Text label="Name" hint="What you type after / to find it." value={f.name} set={(name) => setF({ ...f, name })} max={40} />
      <Text label="Reply" value={f.text} set={(text) => setF({ ...f, text })} rows={3} max={4000} />
      <div className="fills"><span>Fills itself in:</span>{([['name', 'Visitor’s name'], ['me', 'Your name'], ['company', 'Business'], ['ticket', 'Ticket number']] as const).map(([w, l]) => <button key={w} type="button" onClick={() => add(w)}>{l}</button>)}</div>
      {/\{(name|me|company|ticket)\}/i.test(f.text) && <p className="hint">For Mitu it reads: {fillIn(f.text, { name: 'Mitu', me: s.me.name, company: s.settings.company, ticket: 12 })}</p>}
      <div className="row"><Button look="main" disabled={!f.name.trim() || !f.text.trim()} onClick={save}>Save</Button><Button look="quiet" onClick={done}>Close</Button>{saved && <Delete what="reply" run={() => act(() => call('DELETE', `replies/${saved.id}`), 'Deleted').then(done)} />}</div>
    </div>
  );
};

/** Words the team sends again and again. */
export const RepliesPart = () => {
  const { state: s } = useDesk();
  const [open, setOpen] = useState('');
  const close = () => setOpen('');
  return (
    <section className="form">
      <h2>Saved replies</h2>
      <p className="hint under-title">Type / in a visitor’s chat and pick one. Everyone who answers can use them, and save new ones from the message field.</p>
      {open === 'new' ? <Edit done={close} /> : <div><Button icon="plus" onClick={() => setOpen('new')}>New reply</Button></div>}
      <ul className="people replies">{s.replies.map((r) => open === r.id ? <li key={r.id} className="open"><Edit saved={r} done={close} /></li> : (
        <li key={r.id}><span className="setmark"><Icon name="saved" size={18} /></span><span><b>{r.name}</b><i>{r.text}</i></span>{!!r.used && <small>{count(r.used, 'time')}</small>}<Button look="quiet" onClick={() => setOpen(r.id)}>Change</Button></li>))}</ul>
      {!s.replies.length && <p className="calm">None yet. Start with what you typed twice this week.</p>}
    </section>
  );
};
