// The pieces every chat in the dashboard is made of.
import { useEffect, useState, type ReactNode } from 'react';
import { MAIN } from '../core/crew.ts';
import type { Bot, Jot, Message, Person, Suggestion } from '../core/types.ts';
import { ago, count, left, owns, useDesk, type Row } from './client.ts';
import { FileList } from './files.tsx';
import { botIn } from './quick.tsx';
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

export const basisLine = (m: Pick<Message, 'basis' | 'sources' | 'guide' | 'helped' | 'offer'>) =>
  m.basis && BASIS[m.basis] ? `${BASIS[m.basis]}${m.sources?.length ? `: ${m.sources.map((x) => x.title).join(', ')}` : ''}${m.guide ? ', with a guide' : ''}${m.offer?.why === 'unsure' ? ', and it said it was not certain' : m.offer ? `. It kept its cursor away from “${m.offer.thing}”` : ''}${m.helped === true ? '. The visitor pressed Done' : m.helped === false ? '. The visitor was still stuck' : ''}` : '';

const HOW: Record<Suggestion['basis'], string> = {
  page: 'I found this on the page.', general: 'I solved this with general knowledge.', none: 'I had no answer to this.', person: 'Your team answered this.', knowledge: 'I was not certain about this.', skill: '', chat: '',
};

/** One thing the knowledge base is missing, ready to approve. */
export const Draft = ({ s, here }: { s: Suggestion; /** Shown in the chat it came from. */ here?: boolean }) => {
  const { act, call, go, state } = useDesk();
  const [title, setTitle] = useState(s.title);
  const [body, setBody] = useState(s.body);
  // The card folds away while the change is on its way, and comes back when it fails.
  const [leaving, setLeaving] = useState(false);
  const leave = (work: () => Promise<any>) => { setLeaving(true); return work().then((r) => { if (!r) setLeaving(false); return r; }); };
  const facts = [
    s.asked > 1 && `Asked ${s.asked} times.`,
    s.confirmed > 1 && `${count(s.confirmed, 'visitor')} pressed Done.`,
    s.confirmed < 0 && 'A visitor said it did not help.',
  ].filter(Boolean).join(' ');
  return (
    <Said wide leaving={leaving} bot={state.bots.find((b) => b.id === s.botId)}>
      <p>{s.kind === 'answer' && s.confirmed > 0 && <span className="didit">🎉 A visitor pressed Done</span>}{HOW[s.basis]} {s.confirmed > 0 && s.kind === 'answer' && 'It worked. '}{s.kind === 'gap' ? 'What should I say?' : 'Should I keep it in your knowledge base?'}</p>
      <article className={`draft ${s.kind}`}>
        <label><span>When someone asks</span><input id={`t-${s.id}`} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} /></label>
        <label><span>Say this</span><Area id={`b-${s.id}`} rows={2} value={body} placeholder="Write the answer once, and every bot knows it." onChange={(e) => setBody(e.target.value)} /></label>
        <div className="row">
          <Button look="main" disabled={!title.trim() || !body.trim()} onClick={() => leave(() => act(() => call('POST', `suggestions/${s.id}/add`, { title, body }), 'Added to your knowledge base'))}>Add to knowledge base</Button>
          {!!s.steps?.length && owns(state, 'keep') && <Button icon="point" onClick={() => act(() => call('POST', `suggestions/${s.id}/keep`, { title, body }), 'Kept as a skill').then((k) => k && go('skills', k.id))}>Keep the path as a skill</Button>}
          <Button look="quiet" onClick={() => leave(() => act(() => call('POST', `suggestions/${s.id}/dismiss`), 'Dismissed'))}>Dismiss</Button>
          {!here && <button type="button" className="link" onClick={() => go('inbox', s.conversationIds.at(-1))}>See the chat</button>}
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
      <p><strong>{c.visitor}</strong> is waiting for a person{c.ticket ? `, ticket #${c.ticket}` : ''}.{c.until && ` It closes by itself in ${left(c.until)}.`}{c.back === 'reply' && ' It was snoozed, and they wrote again.'}</p>
      <button type="button" className="slip" onClick={() => go('inbox', c.id)}><span>{c.last}</span><time>{ago(c.updatedAt)}</time><b>Open chat</b></button>
    </Said>
  );
};

export const Bubble = ({ m, bots, mine, people = [], me = '' }: { m: Message; bots: Bot[]; mine?: boolean; people?: Person[]; /** Whoever is reading, so that their own words need no name. */ me?: string }) => {
  const who = people.find((p) => p.id === m.personId);
  const bot = bots.find((b) => b.id === m.botId);
  const asked = m.look && <p className="sharedby"><Icon name="screen" size={16} />{{ asking: 'Asked to see their screen, waiting for a yes or no', yes: 'Asked to see their screen, and they agreed', no: 'Asked to see their screen, and they said no' }[m.look.state]}</p>;
  const inside = <>{m.pin && <span className="pin"><Icon name="point" size={14} />{m.pin.label}</span>}{m.text && <Rich text={m.text} />}<FileList files={m.files} /></>;
  if (m.from === 'note') return <p className={`note ${who ? 'came' : ''}`}>{who && <Avatar p={who} size={24} />}{m.text}</p>;
  if (m.from === 'bot') return <Said bot={bot} after={asked ? asked : m.ticket ? <p className="hint">{m.ticket === 'asking' ? 'Asked them to fill in a ticket' : 'They filled in a ticket'}</p> : basisLine(m) && <p className="hint">{basisLine(m)}</p>}>{inside}</Said>;
  return mine || m.from === 'person' ? <Yours by={who && who.id !== me ? who : undefined}>{inside}{m.mailed && <span className="bymail"><Icon name="send" size={13} />Sent by email too</span>}{asked}</Yours> : <div className="said visitor"><div className={m.shared ? 'bubble only' : 'bubble'}>{inside}</div>{m.shared && <p className="sharedby"><Icon name="shield" size={16} />They saw this picture first, and agreed to share it</p>}</div>;
};

/** A note between people on the team, in the place where it was written. */
export const JotCard = ({ j, by, people, drop }: { j: Jot; by?: Person; people: Person[]; drop?: () => void }) => {
  const names = people.filter((p) => j.for?.includes(p.id)).map((p) => p.name).sort((a, b) => b.length - a.length);
  const cut = names.length ? new RegExp(`(@(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}))`, 'gi') : null;
  return (
    <div className="jot">
      <p className="name">{by && <Avatar p={by} size={24} />}{by?.name ?? 'Someone'}<i><Icon name="lock" size={14} />Only your team</i>{drop && <button type="button" aria-label="Delete this note" title="Delete this note" onClick={drop}><Icon name="bin" size={16} /></button>}</p>
      <p>{cut ? j.text.split(cut).map((t, n) => (n % 2 ? <b key={n}>{t}</b> : t)) : j.text}</p>
    </div>
  );
};

/** A bot that the main bot wrote. The owner reads it, changes a word, and puts it to work. */
export const Proposal = ({ m, decide }: { m: Message; decide: (id: string, body: Record<string, unknown>) => Promise<unknown> }) => {
  const { state: s, go } = useDesk();
  const idea = m.idea!;
  const [f, setF] = useState({ name: idea.name, role: idea.role, instructions: idea.instructions });
  const [busy, setBusy] = useState(false);
  const put = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const say = (yes: boolean) => { setBusy(true); void decide(m.id, yes ? { yes, ...f } : { yes }).then(() => setBusy(false)); };
  if (idea.state === 'no') return <p className="hint made">Not used.</p>;
  if (idea.state === 'yes') return s.bots.some((b) => b.id === idea.botId) ? <button type="button" className="slip made" onClick={() => go('bots', idea.botId)}><Face color={idea.color} size={38} /><span><strong>{idea.name}</strong><span>{idea.role}</span></span><b>Open</b></button> : null;
  const skills = idea.skillIds?.map((id) => s.skills.find((k) => k.id === id)?.name).filter(Boolean) ?? [];
  return (
    <article className="draft idea" style={{ '--c': idea.color } as React.CSSProperties}>
      <div className="ideatop"><Face color={idea.color} size={54} /><label><span>Name</span><input id={`n-${m.id}`} value={f.name} maxLength={40} onChange={put('name')} /></label></div>
      <label><span>What it is for</span><input id={`r-${m.id}`} value={f.role} maxLength={200} onChange={put('role')} /></label>
      <label><span>How it works</span><Area id={`i-${m.id}`} rows={3} value={f.instructions} maxLength={6000} onChange={put('instructions')} /></label>
      {!!skills.length && <p className="ideaskills"><Icon name="skills" size={16} />{skills.join(', ')}</p>}
      <div className="row"><Button look="main" disabled={busy || !f.name.trim() || !f.role.trim()} onClick={() => say(true)}>{idea.botId ? 'Use this' : `Put ${f.name.trim() || 'it'} to work`}</Button><Button look="quiet" disabled={busy} onClick={() => say(false)}>{idea.botId ? 'Leave it as it was' : 'Not now'}</Button></div>
    </article>
  );
};

/** The owner's own chat with a bot: ask it something, teach it the answer, or have the main bot make another. */
export const useTalk = (door: string) => {
  const { call, act, state } = useDesk();
  const [own, setOwn] = useState<Message[]>([]);
  const [saying, setSaying] = useState('');
  const [mode, setMode] = useState<'ask' | 'teach' | 'make'>('ask');
  const [question, setQuestion] = useState('');
  useEffect(() => {
    let off = false;
    call('GET', `desk/${door}`).then((r) => !off && setOwn(r.messages)).catch(() => {});
    return () => { off = true; };
  }, [call, door]);
  const send = async (text: string) => {
    setSaying(text);
    const words = mode === 'make' && !/\bbot\b|বট/i.test(text) ? `Make a bot for ${text}` : text;
    const r = await act(() => call('POST', `desk/${door}/${mode === 'teach' ? 'teach' : 'ask'}`, { ...(mode === 'ask' ? botIn(words, state) : { text: words }), ...(mode === 'teach' && { question }) }));
    setSaying('');
    if (!r) return false;
    setOwn(r.messages);
    setQuestion('');
    if (mode !== 'ask') setMode('ask');
    return true;
  };
  const last = own.at(-1);
  return {
    own, saying, mode, setMode, question, setQuestion, send,
    decide: (messageId: string, body: Record<string, unknown>) => act(() => call('POST', `desk/${door}/idea`, { messageId, ...body })).then((r) => r && setOwn(r.messages)),
    teach: (q: string) => { setMode('teach'); setQuestion(q); },
    /** The question the bot could not answer just now. */
    unsure: last?.from === 'bot' && last.basis === 'none' ? (own.findLast((m) => m.from === 'visitor')?.text.slice(0, 160) ?? '') : '',
    clear: () => act(() => call('DELETE', `desk/${door}`)).then((r) => r && setOwn([])),
  };
};

/** Code to paste, with a button that copies it. */
export const Code = ({ code, children }: { code: string; children?: ReactNode }) => {
  const [done, setDone] = useState(false);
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

/** The one line that puts the chat on a website, ready to copy. The main bot opens it. Only a group from before 1.6 is still named in it. */
export const ScriptLine = ({ door = MAIN, children }: { door?: string; children?: ReactNode }) => {
  const { base } = useDesk();
  return <Code code={`<script src="${base || 'https://your-server'}/widget.js"${door === MAIN ? '' : ` data-bot="${door}"`} defer></script>`}>{children}</Code>;
};
