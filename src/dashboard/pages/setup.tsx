import { useState } from 'react';
import type { Settings } from '../../core/types.ts';
import { ask } from '../ask.ts';
import { useDesk } from '../client.ts';
import { Button, Choice, Field, Text, Top, useDraft } from '../ui.tsx';

const PLACES: [string, string][] = [
  ['OpenRouter', 'https://openrouter.ai/api/v1'], ['OpenAI', 'https://api.openai.com/v1'], ['Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai'], ['Groq', 'https://api.groq.com/openai/v1'], ['Ollama on this machine', 'http://localhost:11434/v1'],
];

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
  const { draft: d, set, changed } = useDraft<Settings>(state.settings, JSON.stringify(state.settings));
  const [key, setKey] = useState('');
  const [notifyAddress, setAddress] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const demo = !base;
  const p = d.provider;
  const provider = (x: Partial<Settings['provider']>) => set('provider')({ ...p, ...x });
  const save = () => act(() => call('PUT', 'settings', { ...d, origins: d.origins.filter((o) => o.trim()), key, notifyAddress, notify: { on: !!d.notify?.on, link: demo ? '' : location.origin + location.pathname } }), 'Saved').then((r) => { if (r) { setKey(''); setAddress(''); } });
  const run = async (what: string, work: () => Promise<unknown>) => { setBusy(what); await work(); setBusy(''); };
  const dirty = changed || !!key || !!notifyAddress;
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
      <section className="form">
        <h2>AI model</h2>
        <p className="hint">Without one, bots quote your articles, run skills and point at the page. With one, they understand any wording, solve new problems and draft the articles you are missing.</p>
        {demo ? <p className="notice">Connecting a model happens on your own server, so a key never passes through this demo.</p> : <>
          <Choice label="Provider" value={p.kind} set={(kind) => provider({ kind, baseUrl: kind === 'openai' ? PLACES[0][1] : '', model: '' })} options={[['none', 'None'], ['anthropic', 'Claude'], ['openai', 'OpenRouter, OpenAI and others']]} />
          {p.kind === 'openai' && <>
            <div className="row wrapline">{PLACES.map(([n, u]) => <button key={n} type="button" className="pill" aria-pressed={p.baseUrl === u} onClick={() => provider({ baseUrl: u })}>{n}</button>)}</div>
            <Text label="Address" value={p.baseUrl} set={(baseUrl) => provider({ baseUrl })} placeholder="https://" />
          </>}
          {p.kind !== 'none' && <>
            <Text label="Key" type="password" hint={state.settings.provider.hasKey && state.settings.provider.kind === p.kind ? 'A key is saved. Leave this empty to keep it.' : 'Kept encrypted and never shown again.'} value={key} set={setKey} />
            <Field label="Model" hint="It has to support tools.">{(id) => <div className="rowline"><input id={id} list="models" value={p.model} onChange={(e) => provider({ model: e.target.value })} autoComplete="off" /><datalist id="models">{models.map((m) => <option key={m} value={m} />)}</datalist>
              <Button disabled={dirty || !!busy} onClick={() => run('models', () => act(async () => { const r = await call('POST', 'settings/models'); setModels(r.models); return r; }, 'Models loaded. Start typing to pick one'))}>{busy === 'models' ? 'Loading' : 'Load list'}</Button></div>}</Field>
            <Field label="Most AI replies in a day" hint="After this, bots go on without the model until midnight UTC, so a busy day cannot run up your bill.">{(id) => <input id={id} type="number" min={0} className="short" value={d.dailyLimit} onChange={(e) => set('dailyLimit')(Number(e.target.value))} />}</Field>
            <div><Button disabled={dirty || !!busy} onClick={() => run('test', () => act(() => call('POST', 'settings/test'), 'The model answered'))}>{busy === 'test' ? 'Asking it' : 'Test the connection'}</Button>{dirty && <span className="hint beside">Save first, then test.</span>}</div>
          </>}
        </>}
      </section>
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
