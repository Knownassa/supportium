import { useEffect, useState } from 'react';
import type { Settings } from '../../core/types.ts';
import { ask } from '../ask.ts';
import { DOCS, useDesk } from '../client.ts';
import { Button, Choice, Field, Text, Top, useDraft } from '../ui.tsx';
import { ModelsPart } from './models.tsx';
import { AsksPart, MePart, SlackPart, TeamPart } from './team.tsx';

const Account = () => {
  const { act } = useDesk();
  const blank = { name: '', email: '', now: '', password: '' };
  const [saved, setSaved] = useState(blank);
  const [f, setF] = useState(blank);
  useEffect(() => {
    let off = false;
    ask('GET', '/api/auth/me').then((me) => { if (!off) { const was = { ...blank, name: me.name ?? '', email: me.email ?? '' }; setSaved(was); setF(was); } }, () => {});
    return () => { off = true; };
  }, []);
  const save = () => act(() => ask('POST', '/api/auth/account', f), f.password ? 'Saved. Other devices are logged out' : 'Saved').then((r) => { if (r) { const was = { ...f, now: '', password: '' }; setSaved(was); setF(was); } });
  const changed = f.name !== saved.name || f.email !== saved.email || !!f.password;
  return (
    <section className="form">
      <h2>Your account</h2>
      <Text label="Name" value={f.name} set={(name) => setF({ ...f, name })} max={80} />
      <Text label="Email" type="email" hint={saved.email ? 'You log in with it. Supportium sends no mail to it.' : 'Add one, and you log in with it from then on.'} value={f.email} set={(email) => setF({ ...f, email })} max={200} />
      <Text label="New password" type="password" hint="At least 10 characters. Leave it empty to keep the one you have." value={f.password} set={(password) => setF({ ...f, password })} />
      {changed && <Text label="Current password" type="password" value={f.now} set={(now) => setF({ ...f, now })} />}
      <div><Button disabled={!changed || !f.now || !f.email.trim() || (!!f.password && f.password.length < 10)} onClick={save}>Save my account</Button></div>
    </section>
  );
};

/** All that a teammate can change: themselves, and how the dashboard looks. */
const Mine = () => {
  const { base, signOut, look, setLook, account } = useDesk();
  return (
    <div className="page setup">
      <div className="head"><Top title="You" /></div>
      <MePart />
      <section className="form"><h2>This dashboard</h2><Choice label="Look" hint="Only on this device." value={look} set={setLook} options={[['dark', 'Dark'], ['light', 'Light'], ['auto', 'Match my device']]} /></section>
      {signOut && base === location.origin && <Account />}
      {account}
      {signOut && <div className="row"><Button icon="out" onClick={signOut}>Log out</Button></div>}
    </div>
  );
};
export const Setup = () => (useDesk().state.me.role === 'owner' ? <Everything /> : <Mine />);

const Everything = () => {
  const { state, call, act, base, signOut, account, look, setLook } = useDesk();
  // Models save themselves. Changing one must not throw away what is half written here.
  const { models: _, ...saved } = state.settings;
  const { draft: d, set, changed } = useDraft<Omit<Settings, 'models'>>(saved, JSON.stringify(saved));
  const [notifyAddress, setAddress] = useState('');
  const [busy, setBusy] = useState('');
  const demo = !base;
  const save = () => act(() => call('PUT', 'settings', { ...d, origins: d.origins.filter((o) => o.trim()), notifyAddress, notify: { on: !!d.notify?.on, link: demo ? '' : location.origin + location.pathname } }), 'Saved').then((r) => { if (r) setAddress(''); });
  const run = async (what: string, work: () => Promise<unknown>) => { setBusy(what); await work(); setBusy(''); };
  const dirty = changed || !!notifyAddress;
  return (
    <div className="page setup">
      <div className="head"><Top title="Settings" /><Button look="main" disabled={!dirty} onClick={save}>Save</Button></div>
      <div className="jump" role="group" aria-label="Go to">{['Your business', 'How visitors see you', 'Your team', 'Answer from Slack', 'AI model', 'Old chats'].map((t) => <button key={t} type="button" onClick={(e) => [...e.currentTarget.closest('.setup')!.querySelectorAll('h2')].find((h) => h.textContent === t)?.parentElement!.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{t}</button>)}</div>
      <section className="form">
        <h2>Your business</h2>
        <Text label="Name" value={d.company} set={set('company')} max={80} />
        <Text label="What every bot should know" hint="A few lines: what you sell, to whom, and from where." value={d.about} set={set('about')} rows={3} max={4000} />
        <Text label="Websites that can show the chat" hint="One on each line, such as https://nouka.example. Other sites are turned away." value={d.origins.join('\n')} set={(v) => set('origins')(v.split('\n'))} rows={2} />
        <Choice label="Chat colours" value={d.theme} set={set('theme')} options={[['auto', 'Follow the visitor'], ['light', 'Light'], ['dark', 'Dark']]} />
      </section>
      <MePart />
      <TeamPart />
      <section className="form">
        <h2>When someone waits for you</h2>
        <AsksPart on={d.asks !== false} set={set('asks')} />
        {demo ? <p className="notice">On your own server, Supportium can tell you in Slack, Discord or anywhere that takes a webhook, the moment a visitor asks for a person.</p> : <>
          <Text label="Webhook address" type="password" hint={state.settings.notify?.on ? 'An address is saved. Leave this empty to keep it.' : 'For a short notice in Slack, Discord or elsewhere: make an incoming webhook there and paste its address. It is kept encrypted, and gets the visitor’s question.'} value={notifyAddress} set={setAddress} placeholder="https://" />
          {state.settings.notify?.on && <div className="row"><Button disabled={dirty || !!busy} onClick={() => run('notice', () => act(() => call('POST', 'settings/notice'), 'Sent. Look for it there'))}>{busy === 'notice' ? 'Sending' : 'Send a test'}</Button><Button look="quiet" onClick={() => set('notify')({ on: false, link: '' })} disabled={!d.notify?.on}>{d.notify?.on ? 'Stop the notices' : 'Save to stop them'}</Button></div>}
        </>}
      </section>
      <SlackPart />
      <ModelsPart limit={<Field label="Most AI replies in a day" hint="After this, bots go on without the model until midnight UTC, so a busy day cannot run up your bill. Your own subscription is not counted.">{(id) => <input id={id} type="number" min={0} className="short" value={d.dailyLimit} onChange={(e) => set('dailyLimit')(Number(e.target.value))} />}</Field>} />
      <section className="form">
        <h2>This dashboard</h2>
        <Choice label="Look" hint="Only on this device." value={look} set={setLook} options={[['dark', 'Dark'], ['light', 'Light'], ['auto', 'Match my device']]} />
      </section>
      <section className="form">
        <h2>Old chats</h2>
        <Choice label="Delete a chat" hint="Counted from its last message. A visitor who is waiting is never deleted, and your articles stay." value={String(d.keepDays ?? 0)} set={(v) => set('keepDays')(Number(v))} options={[['0', 'Never'], ['30', 'After 30 days'], ['90', 'After 90 days'], ['365', 'After a year']]} />
      </section>
      {signOut && base === location.origin && <Account />}
      {account}
      <div className="row">
        <Button onClick={() => act(() => call('PUT', 'onboarding', { step: 0, done: false, hidden: false }))}>Go through the setup again</Button>
        <a className="btn plain" href={DOCS} target="_blank" rel="noopener noreferrer">Read the docs</a>
        {signOut && <Button icon="out" onClick={signOut}>Log out</Button>}
      </div>
    </div>
  );
};
