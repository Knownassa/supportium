import { useEffect, useState, type ReactNode } from 'react';
import { chatColor, NO_BRAND } from '../../core/brand.ts';
import { MAIN } from '../../core/crew.ts';
import type { Settings } from '../../core/types.ts';
import { readPage } from '../../widget/page.ts';
import { count, DOCS, mainOf, useDesk } from '../client.ts';
import { Button, Choice, Face, Field, Icon, Switch, Text, Top, useDraft, useGlide } from '../ui.tsx';
import { Code, ScriptLine } from '../feed.tsx';
import { BackupPart } from './backup.tsx';
import { BrandPart } from './brand.tsx';
import { HoursPart, hoursNow } from './hours.tsx';
import { HelpPart } from './helpcenter.tsx';
import { MailPart } from './mail.tsx';
import { ModelsPart } from './models.tsx';
import { RepliesPart } from './replies.tsx';
import { SafetyPart } from './safety.tsx';
import { AsksPart, SlackPart, TeamPart, TeamsPart } from './team.tsx';
import { freshOne, UpdatesPart } from './updates.tsx';

interface Part { id: string; icon: string; name: string; now: string; on?: boolean; body: ReactNode }

export const Setup = () => {
  const { state, call, act, go, id, base, account } = useDesk();
  // Who you are has a page of its own since 1.7.
  useEffect(() => { if (id === 'you' || id === 'look') go('me'); }, [id, go]);
  // Models, mail, Slack and the help center save themselves. Changing one must not throw away what is half written here.
  const { models: _, mail: _m, help: _h, slack: _s, seen: _n, brand: _b, hears: _r, guard: _g, bucket: _k, blocked: _x, updates: _u, ...saved } = state.settings;
  const { draft: d, set, setDraft, changed } = useDraft<Omit<Settings, 'models' | 'mail' | 'help' | 'slack' | 'seen' | 'brand' | 'hears' | 'guard' | 'bucket' | 'blocked' | 'updates'>>(saved, JSON.stringify(saved));
  const [notifyAddress, setAddress] = useState('');
  const [busy, setBusy] = useState('');
  const demo = !base;
  const s = state.settings;
  const save = () => act(() => call('PUT', 'settings', { ...d, origins: d.origins.filter((o) => o.trim()), notifyAddress, notify: { on: !!d.notify?.on, link: demo ? '' : location.origin + location.pathname } }), 'Saved').then((r) => { if (r) setAddress(''); });
  const run = async (what: string, work: () => Promise<unknown>) => { setBusy(what); await work(); setBusy(''); };
  const dirty = changed || !!notifyAddress;
  const own = state.people.filter((p) => p.role !== 'slack').length;

  const groups: [string, Part[]][] = [
    ['Your business', [
      { id: 'brand', icon: 'home', name: 'Brand', now: s.company || 'Add your name and logo', body: <BrandPart /> },
      { id: 'chat', icon: 'inbox', name: 'Chat on your website', now: s.origins.length ? count(s.origins.filter(Boolean).length, 'website') : 'No website yet', body: <><OnSite /><section className="form">
        <h2>Where and how it shows</h2>
        <Text label="Websites that can show the chat" hint="One on each line, such as https://nouka.example. Other sites are turned away." value={d.origins.join('\n')} set={(v) => set('origins')(v.split('\n'))} rows={3} />
        <Choice label="Chat colours" value={d.theme} set={set('theme')} options={[['auto', 'Follow the visitor'], ['light', 'Light'], ['dark', 'Dark']]} />
        <Switch label="Shrink the page while a bot guides" hint="The page gets a little smaller, so that the thin border around it covers nothing. Switched off, the border lies on the edge of your page." on={d.shrink !== false} set={set('shrink')} />
      </section></> },
      { id: 'files', icon: 'shield', name: 'Files and safety', now: 'Every file is checked', on: true, body: <SafetyPart on={d.files ?? { pictures: true, voice: true, documents: true }} set={set('files')} /> },
      { id: 'help', icon: 'knowledge', name: 'Help center', now: s.help?.on ? 'Public' : 'Off', on: !!s.help?.on, body: <HelpPart /> },
    ]],
    ['People', [
      { id: 'people', icon: 'people', name: 'People', now: count(own, 'person', 'people'), body: <TeamPart /> },
      { id: 'teams', icon: 'bots', name: 'Teams', now: state.teams.length ? count(state.teams.length, 'team') : 'Everyone answers everything', body: <TeamsPart /> },
      { id: 'replies', icon: 'saved', name: 'Saved replies', now: state.replies.length ? count(state.replies.length, 'reply', 'replies') : 'None yet', body: <RepliesPart /> },
    ]],
    ['Reaching you', [
      { id: 'tickets', icon: 'form', name: 'Tickets and notices', now: d.ticketDays ? `A ticket closes after ${count(d.ticketDays, 'day')}` : 'Tickets stay open', body: <section className="form">
        <h2>Tickets and notices</h2>
        <AsksPart on={d.asks !== false} set={set('asks')} />
        <Expiry days={d.ticketDays ?? 0} set={set('ticketDays')} />
        {demo ? <p className="notice">On your own server, Supportium can tell you in Slack, Discord or anywhere that takes a webhook, the moment a visitor asks for a person.</p> : <>
          <Text label="Webhook address" type="password" hint={s.notify?.on ? 'An address is saved. Leave this empty to keep it.' : 'For a short notice in Slack, Discord or elsewhere: make an incoming webhook there and paste its address. It is kept encrypted, and gets the visitor’s question.'} value={notifyAddress} set={setAddress} placeholder="https://" />
          {s.notify?.on && <div className="row"><Button disabled={dirty || !!busy} onClick={() => run('notice', () => act(() => call('POST', 'settings/notice'), 'Sent. Look for it there'))}>{busy === 'notice' ? 'Sending' : 'Send a test'}</Button><Button look="quiet" onClick={() => set('notify')({ on: false, link: '' })} disabled={!d.notify?.on}>{d.notify?.on ? 'Stop the notices' : 'Save to stop them'}</Button></div>}
        </>}
      </section> },
      { id: 'hours', icon: 'clock', name: 'Opening hours', now: hoursNow(s.hours), on: !!s.hours?.on, body: <HoursPart now={d.hours} set={set('hours')} /> },
      { id: 'mail', icon: 'send', name: 'Email', now: s.mail ? s.mail.from : 'Not connected', on: !!s.mail, body: <MailPart /> },
      { id: 'slack', icon: 'link', name: 'Slack', now: s.slack ? `#${s.slack.name}` : 'Not connected', on: !!s.slack, body: <SlackPart /> },
    ]],
    ['Supportium', [
      { id: 'models', icon: 'learning', name: 'AI model', now: s.models.main ? s.models.connections.find((c) => c.id === s.models.main!.on)?.name ?? '' : 'Not connected', on: !!s.models.main, body: <>
        <ModelsPart limit={<Field label="Most AI replies in a day" hint="After this, bots go on without the model until midnight UTC, so a busy day cannot run up your bill. Your own subscription is not counted.">{(x) => <input id={x} type="number" min={0} className="short" value={d.dailyLimit} onChange={(e) => set('dailyLimit')(Number(e.target.value))} />}</Field>} />
        <EyesPart on={d.eyes === true} set={set('eyes')} />
      </> },
      { id: 'data', icon: 'copy', name: state.version ? 'Backup and old chats' : 'Old chats', now: d.keepDays ? `Old chats go after ${d.keepDays} days` : 'Every chat is kept', body: <>{state.version && <BackupPart />}<section className="form">
        <h2>Old chats</h2>
        <Choice label="Delete a chat" hint="Counted from its last message. A visitor who is waiting is never deleted, and your articles stay." value={String(d.keepDays ?? 0)} set={(v) => set('keepDays')(Number(v))} options={[['0', 'Never'], ['30', 'After 30 days'], ['90', 'After 90 days'], ['365', 'After a year']]} />
      </section></> },
      ...(state.version ? [{ id: 'updates', icon: 'get', name: 'Updates', now: state.version.next ? `${state.version.next.version} is out` : `You have ${state.version.current}`, on: !!freshOne(state), body: <UpdatesPart /> }] : []),
      { id: 'account', icon: 'spark', name: account ? 'Your workspace' : 'First steps', now: account ? 'Workspaces and first steps' : 'Go through them again', body: <>
        {account}
        <section className="form"><h2>First steps</h2><p className="hint">Go through the setup again whenever you like. Nothing is lost.</p>
          <div className="row"><Button onClick={() => act(() => call('PUT', 'onboarding', { step: 0, done: false, hidden: false }))}>Go through the setup again</Button><a className="btn plain" href={DOCS} target="_blank" rel="noopener noreferrer">Read the docs</a></div></section>
      </> },
    ]],
  ];
  const all = groups.flatMap(([, parts]) => parts);
  const open = all.find((p) => p.id === id) ?? all[0];
  const list = useGlide<HTMLElement>(open.id);
  return (
    <div className={`panes two setpanes ${id ? 'showing' : ''}`}>
      <nav className="list glide setnav" aria-label="Settings" ref={list}>
        <Top title="Settings" />
        {groups.map(([title, parts]) => [<h2 key={title}>{title}</h2>, ...parts.map((p) => (
          <button key={p.id} type="button" className="artrow" aria-current={p.id === open.id} onClick={() => go('setup', p.id)}>
            <span className="setmark"><Icon name={p.icon} size={19} /></span><span><b>{p.name}</b><i>{p.on && <em className="lit" />}{p.now}</i></span>
          </button>))])}
      </nav>
      <section className="setpage setup" key={open.id} aria-label={open.name}>
        <Button className="narrow" icon="back" look="quiet" onClick={() => go('setup')}>Settings</Button>
        {open.body}
        {dirty && <div className="unsaved" role="status"><span>You have changes that are not saved</span><Button look="quiet" onClick={() => { setDraft(saved); setAddress(''); }}>Undo</Button><Button look="main" onClick={save}>Save</Button></div>}
      </section>
    </div>
  );
};

type Shape = 'corner' | 'page';
/** The two ways the chat can stand on a screen. */
const Phone = ({ shape, color }: { shape: Shape; color: string }) => (
  <svg viewBox="0 0 54 92" width="54" height="92" aria-hidden="true">
    <rect x="1.5" y="1.5" width="51" height="89" rx="11" fill="var(--sheet)" stroke="currentColor" strokeWidth="2.4" />
    {shape === 'corner' ? <>
      <path d="M10 16h20M10 25h33M10 34h33M10 43h24" stroke="currentColor" strokeOpacity=".28" strokeWidth="4" strokeLinecap="round" />
      <path d="M35 65h6a5.5 5.5 0 0 1 5.5 5.5v11a2 2 0 0 1-2 2H35a5.5 5.5 0 0 1-5.5-5.5v-7.5A5.5 5.5 0 0 1 35 65Z" fill={color} stroke="currentColor" strokeWidth="1.6" />
    </> : <>
      <path d="M2.7 24V12.5A9.8 9.8 0 0 1 12.5 2.7h29a9.8 9.8 0 0 1 9.8 9.8V24Z" fill={color} />
      <path d="M10 37h22M10 45h15" stroke="currentColor" strokeOpacity=".28" strokeWidth="4" strokeLinecap="round" />
      <path d="M26 57h18" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
      <rect x="8" y="73" width="38" height="10" rx="5" fill="none" stroke="currentColor" strokeOpacity=".5" strokeWidth="1.8" />
    </>}
  </svg>
);

/** The chat as a page: an address for a mobile app, or a place inside a page of the website. */
const AsPage = () => {
  const { base, openChat } = useDesk();
  const at = base || 'https://your-server';
  return <>
    <h3>For a mobile app</h3>
    <p className="hint">Open this address in your app’s web view, or link to it. The chat fills the screen and follows the visitor’s language. For an arrow back at the top, add <code>?back</code>.</p>
    <Code code={`${at}/chat`}>{openChat ? <Button look="quiet" icon="eye" onClick={openChat}>See it</Button> : base && <a className="btn quiet" href={`${base}/chat`} target="_blank" rel="noopener noreferrer"><Icon name="eye" size={19} />See it</a>}</Code>
    <h3>For a page of your website or web app</h3>
    <p className="hint">The chat fills this element, such as the Support page of your app. Give it any size you like.</p>
    <Code code={`<div id="support" style="height: 100dvh"></div>\n<script src="${at}/widget.js" data-page="#support" defer></script>`}><a className="btn quiet" href={`${DOCS}website/#as-a-page-for-a-mobile-app`} target="_blank" rel="noopener noreferrer">More ways</a></Code>
  </>;
};

/** The one line for the whole website. */
const OnSite = () => {
  const { state: s, tryBot, base, go } = useDesk();
  const [shape, setShape] = useState<Shape>('corner');
  const others = s.bots.filter((b) => b.id !== s.mainId && !b.off);
  const main = mainOf(s);
  return (
    <section className="form">
      <h2>Chat on your website</h2>
      <div className="shapes" role="group" aria-label="How the chat stands on the screen">
        {([['corner', 'In the corner', 'For websites'], ['page', 'As a page', 'For mobile apps']] as const).map(([k, name, about]) => <button key={k} type="button" aria-pressed={shape === k} onClick={() => setShape(k)}><Phone shape={k} color={chatColor(s.settings, main ?? NO_BRAND)} /><span><b>{name}</b><i>{about}</i></span></button>)}
      </div>
      {shape === 'page' ? <AsPage /> : <><p className="hint">Paste this line into your website, just before <b>&lt;/body&gt;</b>. It is the same line for every page. {main?.name} opens each chat, and brings in your other bots or a person when they are needed.</p>
      <ScriptLine><Button look="quiet" icon="inbox" onClick={() => tryBot(MAIN)}>Try it here</Button></ScriptLine></>}
      <div className="opens"><Face color={main?.color ?? '#c6de41'} size={40} /><span><b>{main?.name} opens every chat</b><i>{others.length ? `Then ${others.slice(0, 3).map((b) => b.name).join(', ')}${others.length > 3 ? ` and ${others.length - 3} more` : ''} when it is their job` : 'It is your only bot for now'}</i></span><Button onClick={() => go('home')}>Open it</Button></div>
      <p className="hint">A line with <code>data-bot</code> in it, from an older version, keeps working.</p>
      {!base && <p className="hint">Your own server’s address stands here once you run Supportium.</p>}
    </section>
  );
};

/** When a ticket that nobody writes in closes by itself. */
const Expiry = ({ days, set }: { days: number; set: (n: number) => void }) => {
  const { state: s } = useDesk();
  const now = days ? s.conversations.filter((c) => c.ticket && (c.status === 'waiting' || c.status === 'person') && Date.parse(c.updatedAt) + days * 864e5 < Date.now()).length : 0;
  const all = [0, 1, 3, 7, 14, 30];
  return <>
    <Choice label="A ticket expires" hint="Counted from its last message. It closes with a line in the chat, and opens again when the visitor writes." value={String(days)} set={(v) => set(Number(v))} options={(all.includes(days) ? all : [...all, days]).map((n): [string, string] => [String(n), n ? `After ${count(n, 'day')}` : 'Never'])} />
    {now > 0 && days !== (s.settings.ticketDays ?? 0) && <p className="hint warn">{now === 1 ? 'One open ticket has' : `${now} open tickets have`} been quiet for longer than that, and {now === 1 ? 'closes' : 'close'} when you save.</p>}
  </>;
};

/** Lets bots look at the page, and shows the owner exactly what they would see. */
const EyesPart = ({ on, set }: { on: boolean; set: (v: boolean) => void }) => {
  const [seen, setSeen] = useState('');
  const look = () => setSeen(readPage(document.body, 'marked').picture ?? 'none');
  return (
    <section className="form">
      <h2>What the bot sees</h2>
      <Switch label="Ask to see the visitor’s screen" hint="With an AI model that takes pictures, a bot can ask to see the page when it needs to. The visitor sees the picture first and says yes or no, and each answer is kept in Files and safety. What people type is left out, and so is anything you mark as private." on={on} set={set} />
      <div><Button icon="eye" onClick={look}>{seen ? 'Draw it again' : 'Show me an example'}</Button></div>
      {seen === 'none' ? <p className="hint">This browser could not draw the picture.</p> : seen && <figure className="seenpage"><img src={seen} alt="This page, the way a bot sees it" /><figcaption>This page, the way a bot sees it. The pink labels are how it says where to point.</figcaption></figure>}
    </section>
  );
};
