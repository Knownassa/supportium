import { useEffect, useRef, useState } from 'react';
import type { Conversation } from '../../core/types.ts';
import { ago, useDesk } from '../client.ts';
import { Area, Button, Delete, Empty, Face, Icon, Rich } from '../ui.tsx';

const STATUS: Record<Conversation['status'], string> = { waiting: 'Waiting for you', person: 'With you', bot: 'With the bot', solved: 'Solved' };
const BASIS: Record<string, string> = { knowledge: 'From your knowledge base', skill: 'From a skill', page: 'Found on the page', general: 'General knowledge', none: 'No answer' };

export const Inbox = () => {
  const { state: s, call, act, go, id } = useDesk();
  const [chat, setChat] = useState<Conversation | null>(null);
  const [reply, setReply] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const rank = { waiting: 0, person: 1, bot: 2, solved: 3 };
  const rows = [...s.conversations].sort((a, b) => Math.min(2, rank[a.status]) - Math.min(2, rank[b.status]) || b.updatedAt.localeCompare(a.updatedAt));
  const wide = typeof matchMedia === 'function' && matchMedia('(min-width: 900px)').matches;
  const now = id ?? (wide ? rows[0]?.id : undefined);
  const stamp = s.conversations.find((c) => c.id === now)?.updatedAt;
  useEffect(() => {
    if (!now) return setChat(null);
    let off = false;
    call('GET', `conversations/${now}`).then((c) => !off && setChat(c)).catch(() => !off && setChat(null));
    return () => { off = true; };
  }, [now, stamp, call]);
  useEffect(() => setReply(''), [now]);
  useEffect(() => end.current?.scrollIntoView({ block: 'nearest' }), [chat?.messages.length]);
  const bot = (b?: string) => s.bots.find((x) => x.id === b);
  const change = (verb: string, said: string, body?: unknown) => act(async () => setChat(await call('POST', `conversations/${now}/${verb}`, body ?? {})), said);

  if (!rows.length) return <div className="page"><h1>Inbox</h1><Empty title="No chats yet">Try your bot from Home, or add it to your website under Bots.</Empty></div>;
  return (
    <div className={`panes ${id ? 'picked' : ''}`}>
      <section className="list" aria-label="Chats">
        <h1>Inbox</h1>
        {rows.map((c) => (
          <button key={c.id} type="button" className={`chatrow ${c.status}`} aria-current={c.id === now} onClick={() => go('inbox', c.id)}>
            <Face color={bot(c.botId)?.color ?? '#c6de41'} size={40} />
            <span><b>{c.visitor}{c.status === 'waiting' && <em>Waiting</em>}</b><i>{c.last}</i></span><time>{ago(c.updatedAt)}</time>
          </button>
        ))}
      </section>
      {chat && chat.id === now ? <>
        <section className="thread" aria-label={`Chat with ${chat.visitor}`}>
          <div className="bar"><Button className="narrow" icon="back" look="quiet" aria-label="Back to all chats" onClick={() => go('inbox')} /><h2>{chat.visitor}</h2><span className={`state ${chat.status}`}>{STATUS[chat.status]}</span></div>
          <div className="log">
            {chat.messages.map((m) => m.from === 'note' ? <p key={m.id} className="note">{m.text}</p> : (
              <div key={m.id} className={`msg ${m.from}`}>
                {m.from === 'bot' && <Face color={bot(m.botId)?.color ?? '#c6de41'} size={34} />}
                <div><div className="bubble">{m.pin && <span className="pin"><Icon name="point" size={14} />{m.pin.label}</span>}<Rich text={m.text} /></div>
                  {m.from === 'bot' && m.basis && BASIS[m.basis] && <p className="hint">{BASIS[m.basis]}{m.sources?.length ? `: ${m.sources.map((x) => x.title).join(', ')}` : ''}{m.guide ? ', with a guide' : ''}{m.helped === true ? '. The visitor said it worked' : m.helped === false ? '. The visitor was still stuck' : ''}</p>}
                </div>
              </div>
            ))}
            <div ref={end} />
          </div>
          <form className="reply" onSubmit={async (e) => { e.preventDefault(); if (reply.trim() && (await change('reply', 'Sent', { text: reply }))) setReply(''); }}>
            <Area id="reply" rows={2} value={reply} placeholder={chat.status === 'person' ? 'Write a reply' : 'Write a reply. The bot steps back once you do.'} aria-label="Your reply" onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit(); }} />
            <Button look="main" type="submit" icon="send" disabled={!reply.trim()}>Reply</Button>
          </form>
        </section>
        <aside>
          <h2>Details</h2>
          <dl><dt>Answered by</dt><dd>{chat.status === 'person' ? 'You' : bot(chat.botId)?.name}</dd><dt>Page</dt><dd>{chat.page || 'Unknown'}</dd><dt>Started</dt><dd>{new Date(chat.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</dd></dl>
          <div className="stack">
            {chat.status !== 'solved' && <Button look="main" icon="check" onClick={() => change('solve', 'Marked as solved')}>Mark as solved</Button>}
            {(chat.status === 'person' || chat.status === 'waiting') && <Button onClick={() => change('bot', `${bot(chat.botId)?.name} is back`)}>Give back to {bot(chat.botId)?.name}</Button>}
            <Delete what="chat" run={() => act(() => call('DELETE', `conversations/${now}`), 'Deleted').then(() => go('inbox'))} />
          </div>
          {chat.messages.some((m) => m.from === 'person') && chat.status !== 'solved' && <p className="hint">Marking it as solved also turns your reply into a draft for the knowledge base.</p>}
        </aside>
      </> : <section className="thread none"><p>Pick a chat to read it.</p></section>}
    </div>
  );
};
