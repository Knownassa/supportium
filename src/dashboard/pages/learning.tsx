import { useState } from 'react';
import type { Suggestion } from '../../core/types.ts';
import { count, useDesk } from '../client.ts';
import { Area, Button, Choice, Empty } from '../ui.tsx';

const HOW: Record<Suggestion['basis'], string> = {
  page: 'found it on the page', general: 'used general knowledge', none: 'had no answer', person: 'your team answered', knowledge: '', skill: '', chat: '',
};

/** One thing the knowledge base is missing, ready to approve. */
export const Draft = ({ s }: { s: Suggestion }) => {
  const { act, call, go, state } = useDesk();
  const [title, setTitle] = useState(s.title);
  const [body, setBody] = useState(s.body);
  const bot = state.bots.find((b) => b.id === s.botId);
  const facts = [
    s.basis === 'person' ? 'Your team answered this' : `${bot?.name ?? 'A bot'} ${HOW[s.basis]}`,
    s.asked > 1 && `asked ${s.asked} times`,
    s.confirmed > 0 && `${count(s.confirmed, 'visitor')} said it worked`,
    s.confirmed < 0 && 'a visitor said it did not help',
  ].filter(Boolean);
  return (
    <article className={`draft ${s.kind}`}>
      <p className="said">“{s.question}”</p>
      <p className="hint">{facts.join(', ')}. <button type="button" className="link" onClick={() => go('inbox', s.conversationIds.at(-1))}>See the chat</button></p>
      <label><span>Title</span><input id={`t-${s.id}`} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} /></label>
      <label><span>Answer</span><Area id={`b-${s.id}`} rows={3} value={body} placeholder="Write the answer once, and every bot knows it." onChange={(e) => setBody(e.target.value)} /></label>
      <div className="row">
        <Button look="main" disabled={!title.trim() || !body.trim()} onClick={() => act(() => call('POST', `suggestions/${s.id}/add`, { title, body }), 'Added to your knowledge base')}>Add to knowledge base</Button>
        <Button look="quiet" onClick={() => act(() => call('POST', `suggestions/${s.id}/dismiss`), 'Dismissed')}>Dismiss</Button>
      </div>
    </article>
  );
};

export const Learning = () => {
  const { state } = useDesk();
  const [kind, setKind] = useState<'all' | 'answer' | 'gap'>('all');
  const all = [...state.suggestions].sort((a, b) => b.confirmed - a.confirmed || b.asked - a.asked || b.updatedAt.localeCompare(a.updatedAt));
  const seen = all.filter((s) => kind === 'all' || s.kind === kind);
  const n = (k: Suggestion['kind']) => all.filter((s) => s.kind === k).length;
  return (
    <div className="page">
      <div className="head"><div><h1>Learning</h1><p className="sub">What your bots solved without the knowledge base, and what nobody could answer. Approve a draft and every bot uses it from the next question.</p></div></div>
      {all.length ? <>
        <Choice label="Show" value={kind} set={setKind} options={[['all', `Everything (${all.length})`], ['answer', `Solved without it (${n('answer')})`], ['gap', `No answer (${n('gap')})`]]} />
        <div className="drafts">{seen.map((s) => <Draft key={s.id} s={s} />)}</div>
      </> : <Empty title="Your knowledge base covers everything so far">When a bot solves something you have not written down, the draft lands here for you to approve.</Empty>}
    </div>
  );
};
