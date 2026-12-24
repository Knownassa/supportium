import { useCallback, useEffect, useRef, useState } from 'react';
import type { Brief } from '../../core/brief.ts';
import { allTokens } from '../../core/analytics.ts';
import type { Conversation } from '../../core/types.ts';
import { ago, left, useDesk } from '../client.ts';
import { Bubble, Room, Said } from '../feed.tsx';
import { Avatar, Button, Delete, Empty, Face, Field } from '../ui.tsx';
import { Composer } from '../composer.tsx';
import { FilesContext } from '../files.tsx';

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

/** One visitor's chat, and a place to step in. */
export const Inbox = () => {
  const { state: s, call, act, go, id, transport } = useDesk();
  const [chat, setChat] = useState<Chat | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const stamp = s.conversations.find((c) => c.id === id)?.updatedAt;
  const live = chat?.status === 'person' || chat?.status === 'waiting';
  useEffect(() => {
    if (!id) return setChat(null);
    let off = false;
    const look = () => call('GET', `conversations/${id}`).then((c) => !off && setChat((was) => (was?.updatedAt === c.updatedAt && was?.id === c.id ? was : c)));
    look().catch(() => !off && setChat(null));
    // Two people are talking now, so look more often.
    const t = live ? setInterval(() => document.visibilityState === 'visible' && look().catch(() => {}), 2500) : 0;
    return () => { off = true; clearInterval(t); };
  }, [id, stamp, call, live]);
  // In braces: newer browsers return a promise here, and React would take it for a cleanup.
  useEffect(() => { void end.current?.scrollIntoView({ block: 'nearest' }); }, [chat?.id, chat?.messages.length, chat?.status]);
  const at = `/api/owner/conversations/${id}/file`;
  const openFile = useCallback((file: string) => transport.open(`${at}/${file}`), [transport, at]);
  const agent = s.me.role !== 'owner';
  if (!chat || chat.id !== id) return <Empty title={s.conversations.length ? 'Pick a visitor to read their chat' : 'No visitors yet'}>{!s.conversations.length && (agent ? 'When someone asks for a person, their ticket shows up here.' : 'Add a bot to your website, and every chat shows up here.')}</Empty>;
  const bot = s.bots.find((b) => b.id === chat.botId);
  const who = chat.personId ? s.people.find((p) => p.id === chat.personId) : undefined;
  const mine = who?.id === s.me.id;
  const team = s.teams.find((x) => x.id === s.conversations.find((c) => c.id === id)?.teamId);
  const joined = chat.status === 'person';
  const change = (verb: string, said?: string, body?: unknown) => act(async () => setChat(await call('POST', `conversations/${id}/${verb}`, body ?? {})), said);
  const status = { waiting: 'Waiting for a person', person: mine ? 'With you' : `With ${who?.name ?? 'your team'}`, bot: 'With the bot', solved: chat.expired ? 'Expired' : 'Solved' }[chat.status];
  const until = s.conversations.find((c) => c.id === id)?.until;
  const t = chat.ticket;
  const join = <Button look={chat.status === 'waiting' ? 'main' : 'plain'} onClick={() => change('join')}>{joined ? 'Take over' : 'Join the chat'}</Button>;
  return (
    <Room picture={<span className="turning" key={joined ? chat.personId : 'bot'}>{joined && who ? <Avatar p={who} size={36} /> : <Face color={bot?.color ?? '#c6de41'} size={36} />}</span>} title={chat.visitor} tag={<span className={`state ${chat.status}`}>{status}</span>}
      tools={chat.status !== 'solved' && <>{!(joined && mine) && <span className="wide">{join}</span>}<Button className="wide" look={joined && mine ? 'main' : 'plain'} icon="check" onClick={() => change('solve', 'Marked as solved')}>Mark as solved</Button></>}
      side={<div className="form">
        <dl>{t && <><dt>Ticket</dt><dd>#{t.number}</dd></>}{until && <><dt>Expires</dt><dd>in {left(until)}</dd></>}{t?.email && <><dt>Email</dt><dd><a href={`mailto:${t.email}?subject=${encodeURIComponent(`Ticket #${t.number}: ${t.about.slice(0, 80)}`)}`}>{t.email}</a></dd></>}<dt>Answered by</dt><dd>{who && chat.status !== 'bot' && chat.status !== 'waiting' ? (mine ? 'You' : who.name) : bot?.name}</dd>{team && <><dt>Team</dt><dd>{team.name}</dd></>}<dt>Page</dt><dd>{chat.page || 'Unknown'}</dd><dt>Started</dt><dd>{new Date(chat.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</dd>{!agent && chat.used && <><dt>AI tokens</dt><dd>{allTokens(chat.used).toLocaleString('en')}</dd></>}</dl>
        {chat.status !== 'solved' && !(joined && mine) && join}
        {chat.status !== 'solved' && <Button icon="check" onClick={() => change('solve', 'Marked as solved')}>Mark as solved</Button>}
        {!!s.teams.length && chat.status !== 'solved' && t && <Field label="Move to another team" hint="They are told at once. Whoever answered steps back.">{(x) => <select id={x} value={team?.id ?? ''} onChange={(e) => change('team', `${s.teams.find((g) => g.id === e.target.value)?.name} has it now`, { teamId: e.target.value })}>{!team && <option value="">Everyone</option>}{s.teams.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}</Field>}
        {live && <Button onClick={() => change('bot', `${bot?.name} is back`)}>Give back to {bot?.name}</Button>}
        {chat.messages.some((m) => m.from === 'person') && chat.status !== 'solved' && <p className="hint">Marking it as solved also turns the reply into a draft for the knowledge base.</p>}
        {!agent && <Delete what="chat" run={() => act(() => call('DELETE', `conversations/${id}`), 'Deleted').then(() => go('home'))} />}
      </div>}
      foot={<Composer key={id} label={`Reply to ${chat.visitor}`} hint={joined ? (mine ? '' : `${who?.name ?? 'Someone'} is in this chat. You join it when you reply.`) : `${bot?.name} steps back once you reply.`} typing={() => joined && mine && void call('POST', `conversations/${id}/writing`).catch(() => {})} files={{ send: (data, name, secs) => transport.file(at, data, { name, secs }), drop: (file) => void call('POST', `conversations/${id}/drop`, { id: file }).catch(() => {}) }}
        send={async (text, files) => !!(await change('reply', '', { text, files: files.map((f) => f.id) }))} />}>
      {t && <div className={`stub ${chat.status}`}><b>#{t.number}</b><span><strong>{t.about || 'They asked for a person'}</strong><i>{[t.name || chat.visitor, t.email].filter(Boolean).join(', ')}</i></span><time>{until ? `${left(until)} left` : ago(t.at)}</time></div>}
      <FilesContext.Provider value={openFile}>{chat.messages.map((m) => <Bubble key={m.id} m={m} bots={s.bots} people={s.people} me={s.me.id} />)}</FilesContext.Provider>
      {chat.notes && chat.status === 'waiting' && <Notes b={chat.notes} chat={chat} />}
      <div ref={end} />
    </Room>
  );
};
