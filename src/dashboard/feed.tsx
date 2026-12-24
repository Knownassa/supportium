// The pieces every chat in the dashboard is made of.
import { useEffect, useState, type ReactNode } from 'react';
import type { Bot, Message, Person, Suggestion } from '../core/types.ts';
import { ago, count, owns, useDesk, type Row } from './client.ts';
import { FileList } from './files.tsx';
import { Area, Avatar, Button, Face, Icon, Rich } from './ui.tsx';

const LIME = '#c6de41';
export const BASIS: Record<string, string> = { knowledge: 'From your knowledge base', skill: 'From a skill', page: 'Found on the page', general: 'General knowledge', none: 'No answer' };

/** A chat with its header, its messages, a place to write, and details beside it. */
export const Room = ({ picture, title, tag, tools, side, foot, children }: { picture: ReactNode; title: string; tag?: ReactNode; tools?: ReactNode; side?: ReactNode; foot?: ReactNode; children: ReactNode }) => {
  const { panel, setPanel, leave } = useDesk();
  const open = panel && !!side;
  return (
    <div className={`room ${open ? 'open' : ''}`}>
      <section className="talk" aria-label={title}>
        <header>
          <Button className="narrow" icon="back" look="quiet" aria-label="Back to your bots" onClick={leave} />
          <button type="button" className="who" disabled={!side} onClick={() => setPanel(!panel)}>{picture}<h1>{title}</h1>{tag}</button>
          {tools}
          {side && <Button icon="panel" look="quiet" aria-label={open ? 'Hide details' : 'Show details'} aria-pressed={open} onClick={() => setPanel(!panel)} />}
        </header>
        <div className="feed"><div>{children}</div></div>
        {foot}
      </section>
      {open && <aside aria-label="Details"><div className="asidetop"><h2>Details</h2><Button icon="x" look="quiet" aria-label="Hide details" onClick={() => setPanel(false)} /></div>{side}</aside>}
    </div>
  );
};

/** Something a bot says, under its own name and colour. */
export const Said = ({ bot, wide, after, leaving, children }: { bot?: Bot; wide?: boolean; leaving?: boolean; after?: ReactNode; children: ReactNode }) => (
  <div className={`said ${wide ? 'wide' : ''} ${leaving ? 'leaving' : ''}`} style={{ '--c': bot?.color ?? LIME } as React.CSSProperties}>
    <p className="name"><Face color={bot?.color ?? LIME} size={24} />{bot?.name ?? 'Supportium'}</p>
    <div className="bubble">{children}</div>
    {after}
  </div>
);
export const Yours = ({ color, by, children }: { color?: string; by?: Person; children: ReactNode }) => <div className="yours" style={{ '--c': color ?? LIME } as React.CSSProperties}>{by && <p className="name">{by.name}<Avatar p={by} size={24} /></p>}<div className="bubble">{children}</div></div>;

export const basisLine = (m: Pick<Message, 'basis' | 'sources' | 'guide' | 'helped'>) =>
  m.basis && BASIS[m.basis] ? `${BASIS[m.basis]}${m.sources?.length ? `: ${m.sources.map((x) => x.title).join(', ')}` : ''}${m.guide ? ', with a guide' : ''}${m.helped === true ? '. The visitor said it worked' : m.helped === false ? '. The visitor was still stuck' : ''}` : '';

const HOW: Record<Suggestion['basis'], string> = {
  page: 'I found this on the page.', general: 'I solved this with general knowledge.', none: 'I had no answer to this.', person: 'Your team answered this.', knowledge: '', skill: '', chat: '',
};

/** One thing the knowledge base is missing, ready to approve. */
export const Draft = ({ s }: { s: Suggestion }) => {
  const { act, call, go, state } = useDesk();
  const [title, setTitle] = useState(s.title);
  const [body, setBody] = useState(s.body);
  // The card folds away while the change is on its way, and comes back when it fails.
  const [leaving, setLeaving] = useState(false);
  const leave = (work: () => Promise<any>) => { setLeaving(true); return work().then((r) => { if (!r) setLeaving(false); return r; }); };
  const facts = [
    s.asked > 1 && `Asked ${s.asked} times.`,
    s.confirmed > 0 && `${count(s.confirmed, 'visitor')} said it worked.`,
    s.confirmed < 0 && 'A visitor said it did not help.',
  ].filter(Boolean).join(' ');
  return (
    <Said wide leaving={leaving} bot={state.bots.find((b) => b.id === s.botId)}>
      <p>{HOW[s.basis]} {s.kind === 'gap' ? 'What should I say?' : 'Should I keep it in your knowledge base?'}</p>
      <article className={`draft ${s.kind}`}>
        <label><span>When someone asks</span><input id={`t-${s.id}`} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} /></label>
        <label><span>Say this</span><Area id={`b-${s.id}`} rows={2} value={body} placeholder="Write the answer once, and every bot knows it." onChange={(e) => setBody(e.target.value)} /></label>
        <div className="row">
          <Button look="main" disabled={!title.trim() || !body.trim()} onClick={() => leave(() => act(() => call('POST', `suggestions/${s.id}/add`, { title, body }), 'Added to your knowledge base'))}>Add to knowledge base</Button>
          {!!s.steps?.length && owns(state, 'keep') && <Button icon="point" onClick={() => act(() => call('POST', `suggestions/${s.id}/keep`, { title, body }), 'Kept as a skill').then((k) => k && go('skills', k.id))}>Keep the path as a skill</Button>}
          <Button look="quiet" onClick={() => leave(() => act(() => call('POST', `suggestions/${s.id}/dismiss`), 'Dismissed'))}>Dismiss</Button>
          <button type="button" className="link" onClick={() => go('inbox', s.conversationIds.at(-1))}>See the chat</button>
        </div>
        {facts && <p className="hint">{facts}</p>}
      </article>
    </Said>
  );
};

/** A visitor who asked for a person. */
export const Waiting = ({ c }: { c: Row }) => {
  const { state, go } = useDesk();
  return (
    <Said wide bot={state.bots.find((b) => b.id === c.botId)}>
      <p><strong>{c.visitor}</strong> is waiting for a person{c.ticket ? `, ticket #${c.ticket}` : ''}.</p>
      <button type="button" className="slip" onClick={() => go('inbox', c.id)}><span>{c.last}</span><time>{ago(c.updatedAt)}</time><b>Open chat</b></button>
    </Said>
  );
};

export const Bubble = ({ m, bots, mine, people = [], me = '' }: { m: Message; bots: Bot[]; mine?: boolean; people?: Person[]; /** Whoever is reading, so that their own words need no name. */ me?: string }) => {
  const who = people.find((p) => p.id === m.personId);
  const bot = bots.find((b) => b.id === m.botId);
  const inside = <>{m.pin && <span className="pin"><Icon name="point" size={14} />{m.pin.label}</span>}{m.text && <Rich text={m.text} />}<FileList files={m.files} /></>;
  if (m.from === 'note') return <p className={`note ${who ? 'came' : ''}`}>{who && <Avatar p={who} size={24} />}{m.text}</p>;
  if (m.from === 'bot') return <Said bot={bot} after={m.ticket ? <p className="hint">{m.ticket === 'asking' ? 'Asked them to fill in a ticket' : 'They filled in a ticket'}</p> : basisLine(m) && <p className="hint">{basisLine(m)}</p>}>{inside}</Said>;
  return mine || m.from === 'person' ? <Yours by={who && who.id !== me ? who : undefined}>{inside}{m.mailed && <span className="bymail"><Icon name="send" size={13} />Sent by email too</span>}</Yours> : <div className="said visitor"><div className="bubble">{inside}</div></div>;
};

/** The owner's own chat with a bot or group: ask it something, or teach it the answer. */
export const useTalk = (door: string) => {
  const { call, act } = useDesk();
  const [own, setOwn] = useState<Message[]>([]);
  const [saying, setSaying] = useState('');
  const [mode, setMode] = useState<'ask' | 'teach'>('ask');
  const [question, setQuestion] = useState('');
  useEffect(() => {
    let off = false;
    call('GET', `desk/${door}`).then((r) => !off && setOwn(r.messages)).catch(() => {});
    return () => { off = true; };
  }, [call, door]);
  const send = async (text: string) => {
    setSaying(text);
    const r = await act(() => call('POST', `desk/${door}/${mode}`, { text, ...(mode === 'teach' && { question }) }));
    setSaying('');
    if (!r) return false;
    setOwn(r.messages);
    setQuestion('');
    if (mode === 'teach') setMode('ask');
    return true;
  };
  const last = own.at(-1);
  return {
    own, saying, mode, setMode, question, setQuestion, send,
    teach: (q: string) => { setMode('teach'); setQuestion(q); },
    /** The question the bot could not answer just now. */
    unsure: last?.from === 'bot' && last.basis === 'none' ? (own.findLast((m) => m.from === 'visitor')?.text.slice(0, 160) ?? '') : '',
    clear: () => act(() => call('DELETE', `desk/${door}`)).then((r) => r && setOwn([])),
  };
};

/** The line that puts a bot or group on a website, ready to copy. */
export const ScriptLine = ({ door, children }: { door: string; children?: ReactNode }) => {
  const { base } = useDesk();
  const [done, setDone] = useState(false);
  const code = `<script src="${base || 'https://your-server'}/widget.js" data-bot="${door}" defer></script>`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      // The code stays selectable.
    }
  };
  return <><pre tabIndex={0}>{code}</pre><div className="row"><Button icon={done ? 'check' : 'copy'} onClick={copy}>{done ? 'Copied' : 'Copy'}</Button>{children}</div></>;
};
