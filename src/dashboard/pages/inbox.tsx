import { useEffect, useRef, useState } from 'react';
import type { Brief } from '../../core/brief.ts';
import type { Conversation } from '../../core/types.ts';
import { useDesk } from '../client.ts';
import { Bubble, Room, Said } from '../feed.tsx';
import { Button, Delete, Empty, Face } from '../ui.tsx';
import { Composer } from '../composer.tsx';

type Chat = Conversation & { notes: Brief | null };

/** What the bot would tell a colleague before leaving the room. */
const Notes = ({ b, chat }: { b: Brief; chat: Chat }) => {
  const { state } = useDesk();
  return (
    <Said wide bot={state.bots.find((x) => x.id === chat.botId)}>
      <p><strong>Before you answer</strong></p>
      {b.said && <p>{b.said}</p>}
      <dl className="notes">
        <dt>They asked</dt><dd>{b.asked}</dd>
        {!!b.tried.length && <><dt>Already tried</dt><dd>{b.tried.map((t) => <span key={t}>{t}</span>)}</dd></>}
        {b.page && <><dt>On the page</dt><dd>{b.page}{b.pointed && `, pointing at “${b.pointed}”`}</dd></>}
      </dl>
    </Said>
  );
};

const STATUS: Record<Conversation['status'], string> = { waiting: 'Waiting for you', person: 'With you', bot: 'With the bot', solved: 'Solved' };

/** One visitor's chat, and a place to step in. */
export const Inbox = () => {
  const { state: s, call, act, go, id } = useDesk();
  const [chat, setChat] = useState<Chat | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const stamp = s.conversations.find((c) => c.id === id)?.updatedAt;
  useEffect(() => {
    if (!id) return setChat(null);
    let off = false;
    call('GET', `conversations/${id}`).then((c) => !off && setChat(c)).catch(() => !off && setChat(null));
    return () => { off = true; };
  }, [id, stamp, call]);
  // In braces: newer browsers return a promise here, and React would take it for a cleanup.
  useEffect(() => { void end.current?.scrollIntoView({ block: 'nearest' }); }, [chat?.id, chat?.messages.length, chat?.status]);
  if (!chat || chat.id !== id) return <Empty title={s.conversations.length ? 'Pick a visitor to read their chat' : 'No visitors yet'}>{!s.conversations.length && 'Add a bot to your website, and every chat shows up here.'}</Empty>;
  const bot = s.bots.find((b) => b.id === chat.botId);
  const change = (verb: string, said: string, body?: unknown) => act(async () => setChat(await call('POST', `conversations/${id}/${verb}`, body ?? {})), said);
  return (
    <Room picture={<Face color={bot?.color ?? '#c6de41'} size={34} />} title={chat.visitor} tag={<span className={`state ${chat.status}`}>{STATUS[chat.status]}</span>}
      tools={chat.status !== 'solved' && <Button className="wide" look={chat.status === 'bot' ? 'plain' : 'main'} icon="check" onClick={() => change('solve', 'Marked as solved')}>Mark as solved</Button>}
      side={<div className="form">
        <dl><dt>Answered by</dt><dd>{chat.status === 'person' ? 'You' : bot?.name}</dd><dt>Page</dt><dd>{chat.page || 'Unknown'}</dd><dt>Started</dt><dd>{new Date(chat.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</dd></dl>
        {chat.status !== 'solved' && <Button icon="check" onClick={() => change('solve', 'Marked as solved')}>Mark as solved</Button>}
        {(chat.status === 'person' || chat.status === 'waiting') && <Button onClick={() => change('bot', `${bot?.name} is back`)}>Give back to {bot?.name}</Button>}
        {chat.messages.some((m) => m.from === 'person') && chat.status !== 'solved' && <p className="hint">Marking it as solved also turns your reply into a draft for the knowledge base.</p>}
        <Delete what="chat" run={() => act(() => call('DELETE', `conversations/${id}`), 'Deleted').then(() => go('home'))} />
      </div>}
      foot={<Composer key={id} label={`Reply to ${chat.visitor}`} hint={chat.status === 'person' ? '' : `${bot?.name} steps back once you reply.`} send={async (text) => !!(await change('reply', 'Sent', { text }))} />}>
      {chat.messages.map((m) => <Bubble key={m.id} m={m} bots={s.bots} />)}
      {chat.notes && chat.status === 'waiting' && <Notes b={chat.notes} chat={chat} />}
      <div ref={end} />
    </Room>
  );
};
