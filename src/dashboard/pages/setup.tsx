import { useState } from 'react';
import type { Settings } from '../../core/types.ts';
import { ask } from '../ask.ts';
import { useDesk } from '../client.ts';
import { Button, Choice, Field, Text, Top, useDraft } from '../ui.tsx';
import { ModelsPart } from './models.tsx';

const Password = () => {
  const { act } = useDesk();
  const [f, setF] = useState({ now: '', password: '' });
  const save = () => act(() => ask('POST', '/api/auth/password', f), 'Password changed. Other devices are signed out').then((r) => r && setF({ now: '', password: '' }));
  return (
    <section className="form">
      <h2>Password</h2>
      <Text label="Current password" type="password" value={f.now} set={(now) => setF({ ...f, now })} />
      <Text label="New password" type="password" hint="At least 10 characters." value={f.password} set={(password) => setF({ ...f, password })} />
      <div><Button disabled={!f.now || f.password.length < 10} onClick={save}>Change password</Button></div>
    </section>
  );
};

export const Setup = () => {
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
      <section className="form">
        <h2>Your business</h2>
        <Text label="Name" value={d.company} set={set('company')} max={80} />
        <Text label="What every bot should know" hint="A few lines: what you sell, to whom, and from where." value={d.about} set={set('about')} rows={3} max={4000} />
        <Text label="Websites that can show the chat" hint="One on each line, such as https://nouka.example. Other sites are turned away." value={d.origins.join('\n')} set={(v) => set('origins')(v.split('\n'))} rows={2} />
        <Choice label="Chat colours" value={d.theme} set={set('theme')} options={[['auto', 'Follow the visitor'], ['light', 'Light'], ['dark', 'Dark']]} />
      </section>
      <section className="form">
        <h2>This dashboard</h2>
        <Choice label="Look" hint="Only on this device." value={look} set={setLook} options={[['dark', 'Dark'], ['light', 'Light'], ['auto', 'Match my device']]} />
      </section>
      <ModelsPart limit={<Field label="Most AI replies in a day" hint="After this, bots go on without the model until midnight UTC, so a busy day cannot run up your bill. Your own subscription is not counted.">{(id) => <input id={id} type="number" min={0} className="short" value={d.dailyLimit} onChange={(e) => set('dailyLimit')(Number(e.target.value))} />}</Field>} />
      <section className="form">
        <h2>When someone waits for you</h2>
        {demo ? <p className="notice">On your own server, Supportium can tell you in Slack, Discord or anywhere that takes a webhook, the moment a visitor asks for a person.</p> : <>
          <Text label="Webhook address" type="password" hint={state.settings.notify?.on ? 'An address is saved. Leave this empty to keep it.' : 'Make an incoming webhook in Slack or Discord and paste its address. It is kept encrypted, and gets the visitor’s question.'} value={notifyAddress} set={setAddress} placeholder="https://" />
          {state.settings.notify?.on && <div className="row"><Button disabled={dirty || !!busy} onClick={() => run('notice', () => act(() => call('POST', 'settings/notice'), 'Sent. Look for it there'))}>{busy === 'notice' ? 'Sending' : 'Send a test'}</Button><Button look="quiet" onClick={() => set('notify')({ on: false, link: '' })} disabled={!d.notify?.on}>{d.notify?.on ? 'Stop the notices' : 'Save to stop them'}</Button></div>}
        </>}
      </section>
      <section className="form">
        <h2>Old chats</h2>
        <Choice label="Delete a chat" hint="Counted from its last message. A visitor who is waiting is never deleted, and your articles stay." value={String(d.keepDays ?? 0)} set={(v) => set('keepDays')(Number(v))} options={[['0', 'Never'], ['30', 'After 30 days'], ['90', 'After 90 days'], ['365', 'After a year']]} />
      </section>
      {signOut && base === location.origin && <Password />}
      {account}
      {signOut && <Button icon="out" onClick={signOut}>Sign out</Button>}
    </div>
  );
};
