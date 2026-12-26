import { useEffect, useMemo, useRef, useState } from 'react';
import type { Found } from '../../core/assist.ts';
import type { Brief } from '../../core/brief.ts';
import { allTokens } from '../../core/analytics.ts';
import type { Consent, Conversation } from '../../core/types.ts';
import { ConsentList } from './consents.tsx';
import { ago, left, moment, useDesk, waits } from '../client.ts';
import { Bubble, Draft, JotCard, Room, Said } from '../feed.tsx';
import type { Item } from '../palette.tsx';
import { Hunch, useChatTools, useNames } from '../quick.tsx';
import { Avatar, Button, Delete, Empty, Face, Field, Icon } from '../ui.tsx';
import { Composer } from '../composer.tsx';
import { FilesContext } from '../files.tsx';
import { Snoozer } from '../snooze.tsx';
import { Viewer } from '../viewer.tsx';

type Chat = Conversation & { notes: Brief | null; consents: Consent[] };
/** Chats where a note is half written. It must not come back as a reply. */
const noting = new Set<string>();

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
  const { state: s, call, act, go, id, transport, setPanel } = useDesk();
  const [chat, setChat] = useState<Chat | null>(null);
  const [aside, setAside] = useState(false);
  /** Picking when this ticket comes back. */
  const [picking, setPicking] = useState(false);
  const [hunch, setHunch] = useState<Found | null>(null);
  const { panels, saved } = useChatTools(chat?.id === id ? chat : null);
  const names = useNames();
  useEffect(() => { setAside(!!id && noting.has(id)); setPicking(false); }, [id]);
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
  // What the visitor asked last may have an answer already.
  const last = chat?.messages.findLast((m) => m.from !== 'note');
  const asks = chat?.id === id && chat?.status !== 'solved' && last?.from === 'visitor' ? last.id : '';
  useEffect(() => {
    setHunch(null);
    if (!asks) return;
    let off = false;
    call('POST', `conversations/${id}/find`, {}).then((r) => { const f = (r.found as Found[])[0]; if (!off && f?.sure) setHunch(f); }).catch(() => {});
    return () => { off = true; };
  }, [id, asks, call]);
  // In braces: newer browsers return a promise here, and React would take it for a cleanup.
  useEffect(() => { void end.current?.scrollIntoView({ block: 'nearest' }); }, [chat?.id, chat?.messages.length, chat?.jots?.length, chat?.status]);
  const at = `/api/owner/conversations/${id}/file`;
  const agent = s.me.role !== 'owner';
  const [shown, setShown] = useState('');
  useEffect(() => setShown(''), [id]);
  const files = useMemo(() => ({
    files: (chat?.messages ?? []).flatMap((m) => m.files ?? []),
    open: (file: string) => transport.open(`${at}/${file}`),
    facts: (file: string) => call('GET', `conversations/${id}/about/${file}`),
    show: setShown,
    ...(!agent && { block: (f: { id: string }) => act(() => call('POST', 'blocked', { file: f.id }), 'Blocked. Undo it in Settings, Files and safety').then((r) => r && setShown('')) }),
  }), [chat?.messages, transport, at, id, call, act, agent]);
  if (!chat || chat.id !== id) return <Empty title={s.conversations.length ? 'Pick a visitor to read their chat' : 'No visitors yet'}>{!s.conversations.length && (agent ? 'When someone asks for a person, their ticket shows up here.' : 'Add a bot to your website, and every chat shows up here.')}</Empty>;
  const bot = s.bots.find((b) => b.id === chat.botId);
  const who = chat.personId ? s.people.find((p) => p.id === chat.personId) : undefined;
  const mine = who?.id === s.me.id;
  const team = s.teams.find((x) => x.id === s.conversations.find((c) => c.id === id)?.teamId);
  const joined = chat.status === 'person';
  const change = (verb: string, said?: string, body?: unknown) => act(async () => setChat(await call('POST', `conversations/${id}/${verb}`, body ?? {})), said);
  const row = s.conversations.find((c) => c.id === id);
  const z = chat.snooze;
  const resting = live && !!z && !z.woke;
  const status = resting ? 'Snoozed' : { waiting: 'Waiting for a person', person: mine ? 'With you' : `With ${who?.name ?? 'your team'}`, bot: 'With the bot', solved: chat.expired ? 'Expired' : 'Solved' }[chat.status];
  const until = row?.until;
  const t = chat.ticket;
  const write = (note: boolean) => { setAside(note); note ? noting.add(chat.id) : noting.delete(chat.id); setTimeout(() => document.getElementById('say')?.focus()); };
  const open = chat.status !== 'solved';
  const next = s.conversations.filter((c) => waits(c) && c.id !== chat.id).at(-1);
  const solve = () => change('solve', 'Marked as solved');
  // On a small screen the details lie over the chat, where the times are.
  const pick = (on: boolean) => { setPicking(on); if (on && innerWidth < 1200) setPanel(false); };
  const wake = () => change('wake', 'It is back');
  const put = (until: string, text: string) => change('snooze', `Snoozed until ${moment(until)}`, { until, text }).then((r) => { if (r) setPicking(false); });
  const does = (key: string, icon: string, name: string, about: string, run: Item['run'], find = ''): Item => ({ key, icon, name, about, run, find });
  const commands: Item[] = [
    ...(aside ? [does('reply', 'inbox', 'Reply to the visitor', 'Instead of a note', () => write(false), 'answer')] : [does('note', 'lock', 'Note for your team', 'The visitor never sees it', () => write(true), 'internal private comment')]),
    ...(aside ? [] : [
      does('saved', 'saved', 'Saved replies', 'Pick one, or save what you wrote', (w) => w.open('saved'), 'canned template'),
      does('articles', 'knowledge', 'Answer from an article', 'Look in your knowledge base', (w) => w.open('articles'), 'knowledge link help search'),
      does('write', 'spark', 'Help with writing', 'A first draft, fewer mistakes, another language', (w) => w.open('write'), 'ai draft translate fix'),
    ]),
    ...(open && !aside ? [does('see', 'screen', 'Ask to see their screen', 'They see the picture first, and say yes or no', () => void change('see', 'Asked. You see it here once they agree'), 'screenshot picture share page look privacy')] : []),
    ...(open ? [does('solve', 'check', 'Mark as solved', 'Ctrl and Enter sends your reply and does this too', () => solve(), 'close done finish')] : []),
    ...(open && !(joined && mine) ? [does('join', 'people', joined ? 'Take over' : 'Join the chat', 'The visitor sees you there', () => void change('join'))] : []),
    ...(live ? [resting ? does('wake', 'clock', 'Bring it back now', `Snoozed until ${moment(z.until)}`, () => void wake(), 'snooze unsnooze open') : does('snooze', 'clock', 'Snooze', 'Until a day you pick, or until they write', () => pick(true), 'later wait remind tomorrow pause')] : []),
    ...(live ? [does('bot', 'bots', `Give back to ${bot?.name}`, 'It answers again', () => void change('bot', `${bot?.name} is back`), 'return')] : []),
    ...(open && t ? s.teams.filter((g) => g.id !== team?.id).map((g) => does(g.id, 'stack', `Move to ${g.name}`, 'They are told at once', () => void change('team', `${g.name} has it now`, { teamId: g.id }), 'team hand over')) : []),
    ...(next ? [does('next', 'ticket', 'Next visitor who waits', next.visitor, () => go('inbox', next.id), 'ticket')] : []),
    // Typing the name of a reply finds it here too.
    ...(aside ? [] : saved),
  ];
  // Notes stand between the messages, at the time they were written.
  const lines = [...chat.messages.map((m) => ({ at: m.at, id: m.id, show: <Bubble key={m.id} m={m} bots={s.bots} people={s.people} me={s.me.id} /> })),
    ...(chat.jots ?? []).map((j) => ({ at: j.at, id: j.id, show: <JotCard key={j.id} j={j} by={s.people.find((p) => p.id === j.personId)} people={s.people} drop={j.personId === s.me.id || !agent ? () => void change('unnote', '', { id: j.id }) : undefined} /> })),
    // Only the team reads these two.
    ...(z ? [{ at: z.at, id: 'snoozed', show: <p key="snoozed" className="note slept"><Icon name="clock" size={16} />{z.by === s.me.id ? 'You' : (s.people.find((p) => p.id === z.by)?.name ?? 'Someone')} snoozed this until {moment(z.until)}{resting && <button type="button" className="link" onClick={() => void wake()}>Bring it back now</button>}</p> }] : []),
    ...(z?.woke && z.why !== 'person' ? [{ at: z.woke, id: 'woke', show: <p key="woke" className="note slept"><Icon name="clock" size={16} />{z.why === 'reply' ? `Back for the whole team, because ${chat.visitor} wrote` : 'Back, because its day has come'}</p> }] : [])].sort((a, b) => a.at.localeCompare(b.at));
  /** Something this chat taught, that the knowledge base does not have yet. */
  const worth = s.suggestions.findLast((d) => d.conversationIds.includes(id!));
  const join = <Button look={chat.status === 'waiting' ? 'main' : 'plain'} onClick={() => change('join')}>{joined ? 'Take over' : 'Join the chat'}</Button>;
  return <FilesContext.Provider value={files}>
    <Room picture={<span className="turning" key={joined ? chat.personId : 'bot'}>{joined && who ? <Avatar p={who} size={36} /> : <Face color={bot?.color ?? '#c6de41'} size={36} />}</span>} title={chat.visitor} tag={<span className={`state ${chat.status} ${resting ? 'resting' : ''}`}>{status}</span>}
      tools={chat.status !== 'solved' && <>{!(joined && mine) && <span className="wide">{join}</span>}<Button className="wide" look={joined && mine ? 'main' : 'plain'} icon="check" onClick={() => change('solve', 'Marked as solved')}>Mark as solved</Button>{live && !resting && <Button className="wide" icon="clock" aria-label="Snooze" title="Snooze" aria-expanded={picking} onClick={() => pick(!picking)} />}</>}
      side={<div className="form">
        <dl>{t && <><dt>Ticket</dt><dd>#{t.number}</dd></>}{resting && <><dt>Snoozed</dt><dd>until {moment(z.until)}</dd></>}{until && <><dt>Expires</dt><dd>in {left(until)}</dd></>}{t?.email && <><dt>Email</dt><dd><a href={`mailto:${t.email}?subject=${encodeURIComponent(`Ticket #${t.number}: ${t.about.slice(0, 80)}`)}`}>{t.email}</a></dd></>}<dt>Answered by</dt><dd>{who && chat.status !== 'bot' && chat.status !== 'waiting' ? (mine ? 'You' : who.name) : bot?.name}</dd>{team && <><dt>Team</dt><dd>{team.name}</dd></>}<dt>Page</dt><dd>{chat.page || 'Unknown'}</dd><dt>Started</dt><dd>{new Date(chat.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</dd>{!agent && chat.used && <><dt>AI tokens</dt><dd>{allTokens(chat.used).toLocaleString('en')}</dd></>}</dl>
        {chat.status !== 'solved' && !(joined && mine) && join}
        {chat.status !== 'solved' && <Button icon="check" onClick={() => change('solve', 'Marked as solved')}>Mark as solved</Button>}
        {live && <Button icon="clock" aria-expanded={resting ? undefined : picking} onClick={() => (resting ? wake() : pick(!picking))}>{resting ? 'Bring it back now' : 'Snooze'}</Button>}
        {!!s.teams.length && chat.status !== 'solved' && t && <Field label="Move to another team" hint="They are told at once. Whoever answered steps back.">{(x) => <select id={x} value={team?.id ?? ''} onChange={(e) => change('team', `${s.teams.find((g) => g.id === e.target.value)?.name} has it now`, { teamId: e.target.value })}>{!team && <option value="">Everyone</option>}{s.teams.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}</Field>}
        {live && <Button onClick={() => change('bot', `${bot?.name} is back`)}>Give back to {bot?.name}</Button>}
        {chat.messages.some((m) => m.from === 'person') && chat.status !== 'solved' && <p className="hint">Marking it as solved also turns the reply into a draft for the knowledge base.</p>}
        {!!chat.consents?.length && <section><h3>What they agreed to share</h3><ConsentList all={chat.consents} /></section>}
        {!agent && <Delete what="chat" run={() => act(() => call('DELETE', `conversations/${id}`), 'Deleted').then(() => go('home'))} />}
      </div>}
      foot={<>{picking && live && <Snoozer put={put} close={() => setPicking(false)} />}<Composer key={id} keep={id} label={aside ? 'Note for your team, or @name' : `Reply to ${chat.visitor}, or type /`} aside={aside} commands={commands} names={aside ? names : undefined} panels={aside ? panels.slice(3) : panels} most={4000} then={solve}
        above={(w) => !aside && hunch && <Hunch f={hunch} w={w} off={() => setHunch(null)} />}
        before={<div className="mode two" role="group" aria-label="Who reads it"><button type="button" aria-pressed={!aside} onClick={() => write(false)}>Reply</button><button type="button" aria-pressed={aside} onClick={() => write(true)}>Note</button></div>}
        hint={aside ? 'Only your team reads this. Type @ to name someone, and they are told.' : joined ? (mine ? '' : `${who?.name ?? 'Someone'} is in this chat. You join it when you reply.`) : `${bot?.name} steps back once you reply.`} typing={() => !aside && joined && mine && void call('POST', `conversations/${id}/writing`).catch(() => {})} files={aside ? undefined : { send: (data, name, secs) => transport.file(at, data, { name, secs }), drop: (file) => void call('POST', `conversations/${id}/drop`, { id: file }).catch(() => {}) }}
        send={async (text, files) => !!(await (aside ? change('note', '', { text }) : change('reply', '', { text, files: files.map((f) => f.id) })))} /></>}>
      {t && <div className={`stub ${chat.status}`}><b>#{t.number}</b><span><strong>{t.about || 'They asked for a person'}</strong><i>{[t.name || chat.visitor, t.email].filter(Boolean).join(', ')}</i></span><time>{until ? `${left(until)} left` : ago(t.at)}</time></div>}
      {lines.map((l) => l.show)}
      {!aside && chat.status !== 'waiting' && chat.status !== 'person' && worth && <Draft key={worth.id} s={worth} here />}
      {chat.notes && chat.status === 'waiting' && <Notes b={chat.notes} chat={chat} />}
      <div ref={end} />
    </Room>
    {shown && <Viewer id={shown} show={setShown} close={() => setShown('')} />}
  </FilesContext.Provider>;
};
