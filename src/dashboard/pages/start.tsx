// The first steps: everything a new owner needs, one thing at a time.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BOT_COLORS } from '../../core/seed.ts';
import { bothOrigins } from '../../core/sites.ts';
import type { Bot, Settings } from '../../core/types.ts';
import { ago, useDesk, type State } from '../client.ts';
import { Composer } from '../composer.tsx';
import { Bubble, ScriptLine, useTalk, Yours } from '../feed.tsx';
import { Button, Choice, Face, Icon, Text } from '../ui.tsx';
import { Files } from './knowledge.tsx';
import { ModelsPart } from './models.tsx';

/** What the first steps set up, and whether that is there now, wherever it was done. */
export const STEPS: { name: string; done: (s: State) => boolean }[] = [
  { name: 'Your business', done: (s) => !!s.settings.company },
  { name: 'Your bot', done: (s) => s.bots.length > 1 || s.bots.some((b) => b.updatedAt !== b.createdAt) },
  { name: 'What it knows', done: (s) => !!s.articles.length },
  { name: 'AI model', done: (s) => !!s.settings.models.main },
  { name: 'Try it', done: (s) => s.tried },
  { name: 'Your website', done: (s) => !!s.settings.seen },
];

const TONES = [
  ['Friendly', 'Be warm and brief. Use simple words.'],
  ['To the point', 'Answer in as few words as you can. No small talk.'],
  ['Formal', 'Be polite and formal. Do not joke.'],
] as const;

/** Settings are saved as a whole, so a step changes its own part of them. */
const useSettings = () => {
  const { state, call, act } = useDesk();
  return (change: Partial<Settings> & { notifyAddress?: string }) => act(() => call('PUT', 'settings', { ...state.settings, ...change }));
};

interface StepProps { next: () => void; back?: ReactNode }

const Step = ({ title, about, children, next, back, press = 'Next', off, form = true, beside }: { title: string; about: ReactNode; children: ReactNode; next: () => unknown; back?: ReactNode; press?: string; off?: boolean; form?: boolean; beside?: ReactNode }) => {
  const [busy, setBusy] = useState(false);
  const go = async (e?: FormEvent) => {
    e?.preventDefault();
    if (off || busy) return;
    setBusy(true);
    await next();
    setBusy(false);
  };
  const inside = <>
    <div className="ask"><h1>{title}</h1><p>{about}</p></div>
    {children}
    <div className="foot">{back}<Button look="main" type={form ? 'submit' : 'button'} disabled={off || busy} onClick={form ? undefined : () => void go()}>{press}</Button></div>
  </>;
  return <div className={`step ${beside ? 'pair' : ''}`}>{form ? <form onSubmit={go}>{inside}</form> : <div>{inside}</div>}{beside}</div>;
};

/** The chat as a visitor will see it, while it is being made. */
const Preview = ({ company, bot, asked, answer }: { company: string; bot: Pick<Bot, 'name' | 'color' | 'welcome'>; asked?: string; answer?: string }) => (
  <div className="look" aria-hidden="true" style={{ '--c': bot.color } as React.CSSProperties}>
    <div className="tab"><i /><i /><i /><b>{company || 'Your website'}</b></div>
    <div className="lines"><i /><i /><i /><i /></div>
    <div className="chatty"><p className="hey"><Face color={bot.color} size={38} /><span><b>{bot.name || 'Your bot'}</b>{company && <small>{company}</small>}</span></p>
      <p className="said">{bot.welcome || 'Hi! What can I help you with?'}</p>
      {asked && <p className="mine">{asked}</p>}{answer && <p className="said">{answer}</p>}</div>
  </div>
);

const Business = ({ next }: StepProps) => {
  const { state: s, act, call, base, go } = useDesk();
  const save = useSettings();
  const [f, setF] = useState({ company: s.settings.company, about: s.settings.about, site: s.settings.origins[0] ?? '' });
  const [bad, setBad] = useState('');
  const go1 = async () => {
    const sites = f.site.trim() ? bothOrigins(f.site) : [];
    if (f.site.trim() && !sites.length) return setBad('That does not look like a website address.');
    // A new address takes the place of the first one. Any others stay.
    const others = s.settings.origins.filter((o) => !bothOrigins(s.settings.origins[0] ?? '').includes(o) && !sites.includes(o));
    if (await save({ company: f.company, about: f.about, origins: f.site.trim() === (s.settings.origins[0] ?? '') ? s.settings.origins : [...sites, ...others] })) next();
  };
  const untouched = s.bots.length === 1 && s.bots[0].id === 'bot_first' && !s.articles.length && !s.skills.length;
  return (
    <Step title="What is your business called?" about="Your bots introduce themselves with this, and keep the rest in mind." next={go1} off={!f.company.trim()} beside={<Preview company={f.company} bot={s.bots[0]} />}>
      <Text label="Business name" value={f.company} set={(company) => setF({ ...f, company })} max={80} />
      <Text label="What do you do?" hint="A few lines: what you sell, to whom, and from where." value={f.about} set={(about) => setF({ ...f, about })} rows={3} max={4000} />
      <Text label="Your website" hint="Only this website may show the chat. You can add it later." value={f.site} set={(site) => { setBad(''); setF({ ...f, site }); }} placeholder="https://" />
      {bad && <p className="hint warn" role="alert">{bad}</p>}
      {untouched && base && <p className="hint">Just looking? <button type="button" className="link" onClick={() => act(() => call('POST', 'onboarding/example'), 'The example shop is ready').then((r) => r && go('home'))}>Fill it with an example shop</button></p>}
    </Step>
  );
};

const First = ({ next, back }: StepProps) => {
  const { state: s, act, call } = useDesk();
  const saved = s.bots.find((b) => b.id === 'bot_first') ?? s.bots[0];
  const [f, setF] = useState(saved);
  const own = !!saved.instructions && !TONES.some(([, t]) => t === saved.instructions);
  const save = async () => {
    // Someone who keeps the first name and colour still made a choice, so it is saved either way.
    if (await act(() => call('PUT', `bots/${saved.id}`, { ...f, instructions: f.instructions || (own ? '' : TONES[0][1]) }))) next();
  };
  return (
    <Step title="Now make your first bot" about="Visitors see its name and its face. You can add more bots later, and let them work as a team." next={save} back={back} off={!f.name.trim()} beside={<Preview company={s.settings.company} bot={f} />}>
      <Text label="Its name" value={f.name} set={(name) => setF({ ...f, name })} max={40} />
      <fieldset className="choice"><legend>Its colour</legend>
        <div className="colors">{[...new Set([...BOT_COLORS, saved.color])].map((c) => <button key={c} type="button" aria-pressed={f.color === c} aria-label={`Colour ${c}`} onClick={() => setF({ ...f, color: c })}><Face color={c} size={48} /></button>)}</div></fieldset>
      {!own && <Choice label="How it talks" value={f.instructions || TONES[0][1]} set={(instructions) => setF({ ...f, instructions })} options={TONES.map(([name, t]) => [t, name])} />}
      <Text label="Its first words" value={f.welcome} set={(welcome) => setF({ ...f, welcome })} rows={2} max={400} />
    </Step>
  );
};

const Teach = ({ next, back }: StepProps) => {
  const { state: s, act, call, base } = useDesk();
  const [f, setF] = useState({ title: '', body: '' });
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const written = !!f.title.trim() && !!f.body.trim();
  const add = async () => {
    const a = await act(() => call('POST', 'articles', f), 'Your bot knows it now');
    if (a) setF({ title: '', body: '' });
    return a;
  };
  const read = async () => {
    setBusy(true);
    if (await act(() => call('POST', 'articles/import', { url: link }), 'Page added. Read it once before you rely on it')) setLink('');
    setBusy(false);
  };
  const all = [...s.articles].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const bot = s.bots.find((b) => b.id === 'bot_first') ?? s.bots[0];
  return (
    <Step form={false} title={`What should ${bot.name} know?`} about="Start with the question you get most. Three short answers already cover a lot." press={written ? 'Add it and go on' : all.length ? 'Next' : 'Go on without'} back={back}
      next={async () => { if (!written || (await add())) next(); }} beside={<Preview company={s.settings.company} bot={bot} asked={f.title || all[0]?.title} answer={(f.title || f.body ? f.body : all[0]?.body)?.slice(0, 150)} />}>
      <Text label="A question your visitors ask" value={f.title} set={(title) => setF({ ...f, title })} max={160} placeholder="How long does delivery take?" />
      <Text label="Your answer" value={f.body} set={(body) => setF({ ...f, body })} rows={3} />
      <div className="row"><Button icon="plus" disabled={!written} onClick={() => void add()}>Add and write another</Button><Files label="Add text files" /></div>
      {base ? <form className="pull" onSubmit={(e) => { e.preventDefault(); void read(); }}><Text label="Or read a page you already have" hint="Your questions page or your delivery terms, for example." type="url" value={link} set={setLink} placeholder="https://" /><Button type="submit" disabled={!link || busy}>{busy ? 'Reading' : 'Read it'}</Button></form>
        : <p className="hint">On your own server it can also read pages from your website.</p>}
      {!!all.length && <ul className="known">{all.slice(0, 6).map((a) => <li key={a.id}><Icon name="check" size={18} />{a.title}</li>)}{all.length > 6 && <li>and {all.length - 6} more</li>}</ul>}
    </Step>
  );
};

const Brain = ({ next, back }: StepProps) => {
  const { state: s } = useDesk();
  return (
    <Step form={false} title="Give it an AI model" about="With one, it understands any wording and solves new problems. It works without one too, so you can come back to this." press={s.settings.models.main ? 'Next' : 'Go on without AI'} next={next} back={back}>
      <ModelsPart limit={null} />
    </Step>
  );
};

const Try = ({ next, back }: StepProps) => {
  const { state: s } = useDesk();
  const door = s.groups[0] ?? s.bots.find((b) => b.id === 'bot_first') ?? s.bots[0];
  const { own, saying, mode, setMode, question, send, teach, unsure } = useTalk(door.id);
  const color = (s.bots.find((b) => b.id === door.id) ?? s.bots[0]).color;
  const ideas = [...s.articles.slice(0, 2).map((a) => a.title), 'Do you have a phone number?'].filter((q) => !own.some((m) => m.text === q));
  return (
    <Step form={false} title={`Ask ${door.name} something`} about="Ask what a visitor would. When it does not know, teach it right here." next={next} back={back} press={own.length ? 'Next' : 'Go on without trying'}>
      <div className="trial">
        {own.slice(-6).map((m) => <Bubble key={m.id} m={m} bots={s.bots} mine />)}
        {saying && <><Yours color={color}>{saying}</Yours><div className="thinking" role="status"><Face color={color} size={30} />Looking</div></>}
        {unsure && !saying && mode === 'ask' && <div className="row"><Button look="main" onClick={() => { teach(unsure); document.getElementById('say')?.focus(); }}>Teach the answer</Button></div>}
        {!saying && mode === 'ask' && !unsure && <div className="starts">{ideas.map((q) => <button key={q} type="button" className="pill" onClick={() => void send(q)}>{q}</button>)}</div>}
        <Composer label={mode === 'teach' ? `The answer to “${question}”` : `Ask ${door.name}`} send={send} />
        {mode === 'teach' && <div><Button look="quiet" onClick={() => setMode('ask')}>Leave it</Button></div>}
      </div>
    </Step>
  );
};

const Website = ({ next, back }: StepProps) => {
  const { state: s, base } = useDesk();
  const save = useSettings();
  const door = s.groups[0] ?? s.bots.find((b) => b.id === 'bot_first') ?? s.bots[0];
  const [site, setSite] = useState('');
  const [hook, setHook] = useState('');
  const { origins, seen, notify } = s.settings;
  const allow = () => save({ origins: [...new Set([...origins, ...bothOrigins(site)])] }).then((r) => r && setSite(''));
  const finish = async () => {
    if (!hook.trim() || (await save({ notifyAddress: hook, notify: { on: true, link: location.origin + location.pathname } }))) next();
  };
  const near = /^https?:\/\/(localhost|127\.0\.0\.1)[:/]?/.test(base);
  return (
    <Step form={false} title="Put it on your website" about="One line does it. Paste it before the end of the body on every page." next={finish} back={back} press="Open my dashboard">
      <ScriptLine door={door.id} />
      {near && <p className="hint warn">This address only works on this computer. Put Supportium on a server with its own https address before your visitors use it.</p>}
      {!base && <p className="hint">The address becomes your own once Supportium runs on your server.</p>}
      {!origins.length && <form className="pull" onSubmit={(e) => { e.preventDefault(); void allow(); }}><Text label="Which website is it?" hint="Every other website is turned away." value={site} set={setSite} placeholder="https://" /><Button type="submit" disabled={!bothOrigins(site).length}>Allow it</Button></form>}
      <p className={`seen ${seen ? 'on' : ''}`} role="status"><i />{seen ? <span><b>It is on {seen.origin.replace(/^https?:\/\//, '')}</b>The chat was opened there {ago(seen.at) === 'now' ? 'just now' : `${ago(seen.at)} ago`}.</span> : <span><b>Not seen on your website yet</b>{origins.length ? `This changes by itself once someone opens ${origins[0].replace(/^https?:\/\//, '')} with the line in it.` : 'Allow your website first, then add the line.'}</span>}</p>
      {base && !notify?.on && <Text label="Tell me when someone waits for a person" hint="Optional. Paste a webhook address from Slack or Discord." type="password" value={hook} set={setHook} placeholder="https://" />}
    </Step>
  );
};

const PAGES = [Business, First, Teach, Brain, Try, Website];

/** Fills the screen until the owner finishes, or decides to do the rest later. */
export const Start = () => {
  const { state: s, act, call, go } = useDesk();
  // Someone who comes back from the ChatGPT sign-in was at the AI model.
  const [at, setAt] = useState(() => Math.min(PAGES.length - 1, s.settings.onboarding?.step ?? 0));
  const to = (step: number) => { setAt(step); void call('PUT', 'onboarding', { step }).catch(() => {}); };
  const leave = () => void act(() => call('PUT', 'onboarding', { step: at, done: true })).then((r) => r && go('home'));
  useEffect(() => { document.querySelector('.start')?.scrollTo(0, 0); }, [at]);
  const Page = PAGES[at];
  const bot = s.bots.find((b) => b.id === 'bot_first') ?? s.bots[0];
  return (
    <main className="start" style={{ '--at': at, '--of': PAGES.length - 1 } as React.CSSProperties}>
      <header>
        <nav className="path" aria-label="Steps">
          <ol>{STEPS.map((x, i) => <li key={x.name}><button type="button" aria-label={x.name} aria-current={i === at ? 'step' : undefined} className={x.done(s) ? 'did' : ''} onClick={() => to(i)}><i>{x.done(s) && <Icon name="check" size={13} />}</i><span>{x.name}</span></button></li>)}</ol>
          <span className="walker"><Face color={bot?.color ?? '#c6de41'} size={42} /></span>
        </nav>
        <Button look="quiet" onClick={leave}>Do the rest later</Button>
      </header>
      <Page key={at} next={() => (at === PAGES.length - 1 ? leave() : to(at + 1))} back={at ? <Button look="quiet" onClick={() => to(at - 1)}>Back</Button> : undefined} />
    </main>
  );
};
