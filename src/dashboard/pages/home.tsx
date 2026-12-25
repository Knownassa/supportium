import { useEffect, useRef, useState } from 'react';
import { MAIN } from '../../core/crew.ts';
import type { Basis } from '../../core/types.ts';
import { broken, count, mainOf, useDesk } from '../client.ts';
import { Composer } from '../composer.tsx';
import { Bubble, Draft, Proposal, Room, Said, useTalk, Waiting, Yours } from '../feed.tsx';
import { useOwnTools } from '../quick.tsx';
import { Button, Face, Icon } from '../ui.tsx';
import { BotEditor } from './bots.tsx';
import { STEPS } from './start.tsx';
import { UpdateNotice } from './updates.tsx';

const SOURCES: [Basis | 'person', string][] = [
  ['knowledge', 'Your knowledge base'], ['skill', 'Your skills'], ['page', 'What was on the page'], ['general', 'General knowledge'], ['person', 'Your team'], ['none', 'No answer yet'],
];

const HOW = {
  ask: 'Only you see this. Type / for quick commands, or @ to ask one of your bots.',
  teach: 'It goes into your knowledge base, so every bot knows it.',
  make: 'I write it, you read it, and it starts when you press the button.',
};

/** The main bot: everything that needs the owner, the bots it brings in, and a place to tell it what to do. */
export const Home = () => {
  const { state: s, go, act, call, notice, id, tryBot } = useDesk();
  const main = mainOf(s);
  const others = s.bots.filter((b) => b.id !== main?.id);
  const { own, saying, mode, setMode, question, setQuestion, send, teach, unsure, clear, decide } = useTalk(MAIN);
  const { commands, names } = useOwnTools(MAIN, (m) => pick(m), { make: true, ...(own.length && { clear: () => void clear() }), tryIt: () => tryBot(MAIN) });
  const end = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState<'today' | 'how'>(id && id === main?.id ? 'how' : 'today');
  const pick = (m: typeof mode) => { setMode(m); setQuestion(''); setTimeout(() => document.getElementById('say')?.focus()); };
  // Opened from the plus: the next words are the new bot's job.
  useEffect(() => { if (id?.startsWith('new')) pick('make'); }, [id]);
  // Only what is said now moves the page. What needs the owner stays in view when it opens.
  const talking = useRef(false);
  useEffect(() => { if (saying) talking.current = true; if (talking.current) void end.current?.scrollIntoView({ block: 'end' }); }, [own.length, saying]);
  const name = main?.name ?? 'Supportium';
  const paths = broken(s);
  const waiting = s.conversations.filter((c) => c.status === 'waiting');
  const drafts = [...s.suggestions].sort((a, b) => b.confirmed - a.confirmed || b.asked - a.asked);
  const left = s.settings.onboarding && !s.settings.onboarding.hidden ? STEPS.filter((x) => !x.done(s)) : [];
  const need = waiting.length + drafts.length + paths.length;
  return (
    <Room picture={<Face color={main?.color ?? '#c6de41'} size={34} />} title={name} tag={<span className="state">Main bot</span>}
      tools={<Button className="wide" icon="eye" onClick={() => tryBot(MAIN)}>View as a visitor</Button>}
      side={<><div className="tabs sidetabs" role="tablist" aria-label="Details">{([['today', 'Overview'], ['how', 'How it works']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => setSide(k)}>{l}</button>)}</div>{side === 'how' && main ? <BotEditor key={main.id} saved={main} /> : <Report />}</>}
      foot={<Composer label={mode === 'teach' ? (question ? `The answer to “${question}”` : `Teach ${name} something`) : mode === 'make' ? 'What should the new bot look after?' : `Ask ${name}, or tell it what to change`} hint={HOW[mode]} send={send} keep={MAIN} commands={commands} names={mode === 'ask' ? names : undefined} most={mode === 'teach' ? 60000 : 2000}
        before={<div className="mode" role="group" aria-label="What to do with your message">{([['ask', 'Ask'], ['teach', 'Teach'], ['make', 'New bot']] as const).map(([m, l]) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => pick(m)}>{l}</button>)}</div>} />}>
      <div className="intro">
        <Face color={main?.color ?? '#c6de41'} size={84} />
        <h2>{need ? `${count(need, 'thing')} ${need === 1 ? 'needs' : 'need'} you` : 'Nothing needs you right now'}</h2>
        {!need && <p>When a visitor asks for a person, or a bot solves something your knowledge base does not cover, it tells you here.</p>}
        <div className="crew"><p>{others.length ? 'I open every chat and bring in' : 'I open every chat. Give me bots to bring in'}</p><div>{others.map((b) => <button key={b.id} type="button" className={b.off ? 'off' : ''} title={b.role} onClick={() => go('bots', b.id)}><Face color={b.color} size={30} />{b.name}</button>)}<button type="button" className="more" onClick={() => pick('make')}><Icon name="plus" size={17} />New bot</button></div></div>
      </div>
      {notice && <Said>{notice}</Said>}
      <UpdateNotice />
      {waiting.map((c) => <Waiting key={c.id} c={c} />)}
      {paths.map((l) => (
        <Said key={l.skill.id + l.target} wide>
          <p>{l.times} times I could not find <b>“{l.target}”</b> while I showed “{l.skill.name}”. Your website may have changed.</p>
          <div className="row"><Button look="main" onClick={() => go('skills', l.skill.id)}>Fix the path</Button><Button look="quiet" onClick={() => act(() => call('POST', `skills/${l.skill.id}/found`), 'Watching it again')}>It is still there</Button></div>
        </Said>
      ))}
      {drafts.map((d) => <Draft key={d.id} s={d} />)}
      {!!left.length && <Said wide>
        <p>{left.length === STEPS.length ? 'Let’s set things up.' : `${STEPS.length - left.length} of ${STEPS.length} steps are done.`} Still open: {left.map((x) => x.name.toLowerCase()).join(', ')}.</p>
        <div className="row"><Button look="main" onClick={() => act(() => call('PUT', 'onboarding', { step: STEPS.indexOf(left[0]), done: false }))}>Go on</Button><Button look="quiet" onClick={() => act(() => call('PUT', 'onboarding', { hidden: true }), 'You can start it again in Settings')}>Hide this</Button></div>
      </Said>}
      {!left.length && s.articles.length < 3 && <Said><p>Three short articles cover most questions. Want to write the first one?</p><div className="row"><Button look="main" onClick={() => go('knowledge', 'new')}>Write an article</Button></div></Said>}
      {!!own.length && <p className="note">Between you and {name} <button type="button" className="link" onClick={clear}>Clear</button></p>}
      {own.map((m) => <div key={m.id} className="turn"><Bubble m={m} bots={s.bots} mine />{m.idea && <Proposal m={m} decide={decide} />}</div>)}
      {unsure && !saying && <div className="row under"><Button look="main" onClick={() => { teach(unsure); document.getElementById('say')?.focus(); }}>Teach the answer</Button></div>}
      {saying && <><Yours color={main?.color}>{saying}</Yours><div className="thinking" role="status"><Face color={main?.color ?? '#c6de41'} size={30} />{mode === 'make' ? 'Writing' : 'Looking'}</div></>}
      <div ref={end} />
    </Room>
  );
};

const Report = () => {
  const { state: s, go } = useDesk();
  const total = SOURCES.reduce((n, [k]) => n + s.report.by[k], 0);
  const most = Math.max(1, ...SOURCES.map(([k]) => s.report.by[k]));
  const covered = s.report.by.knowledge + s.report.by.skill;
  const { connections, main, desk } = s.settings.models;
  const plain = !main && !desk;
  const bad = connections.find((c) => s.trouble[c.id]);
  return (
    <div className="form">
      <section>
        <h3>Where answers came from</h3>
        {total ? <>
          <p className="lead"><b>{Math.round((covered / total) * 100)}%</b> from what you wrote, in {count(s.report.chats, 'chat')} over 30 days</p>
          <table className="bars"><tbody>{SOURCES.map(([k, label]) => (
            <tr key={k}><th scope="row">{label}</th><td><i style={{ width: `${(s.report.by[k] / most) * 100}%` }} className={k === 'none' ? 'gap' : ''} /></td><td>{s.report.by[k]}</td></tr>
          ))}</tbody></table>
        </> : <p className="hint">No chats yet. Pick a bot and ask it something.</p>}
      </section>
      <section>
        <h3>AI model</h3>
        <p className="hint">{plain ? 'None yet. Your bots quote articles, run skills and point at the page.' : `${s.aiToday} of ${s.settings.dailyLimit} AI replies used today.`}</p>
        {bad && <p className="hint warn">{bad.name}: {s.trouble[bad.id]}</p>}
        {(plain || bad) && <Button onClick={() => go('setup', 'models')}>{plain ? 'Connect a model' : 'Look at your models'}</Button>}
      </section>
    </div>
  );
};
