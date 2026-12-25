import { useEffect, useState } from 'react';
import { ears } from '../../core/connect.ts';
import type { Consent, ModelPick, Settings, Stopped } from '../../core/types.ts';
import { ago, DOCS, useDesk } from '../client.ts';
import { Button, Icon, Switch } from '../ui.tsx';
import { ConsentPart } from './consents.tsx';
import { BucketPart, GuardPart, type Kept } from './keep.tsx';
import { ModelField } from './models.tsx';
import { SumsPart } from './sums.tsx';

interface Safety extends Kept { files: boolean; hears: boolean; takes: { pictures: boolean; voice: boolean; documents: boolean }; scanner: { name: string; ok: boolean; why?: string } | null; stopped: Stopped[]; consents: Consent[]; consented: number }
type Takes = NonNullable<Settings['files']>;

/** What visitors can send, and what looks at it first. */
export const SafetyPart = ({ on, set }: { on: Takes; set: (v: Takes) => void }) => {
  const { state: { settings: s }, call, act, go, base } = useDesk();
  const [now, setNow] = useState<Safety | null>(null);
  const look = () => { void call('GET', 'safety').then(setNow, () => {}); };
  useEffect(look, [call]);
  const flip = (k: keyof Takes) => (v: boolean) => set({ ...on, [k]: v });
  const pick = (p: ModelPick | null) => act(() => call('PUT', 'hears', p ?? {}), 'Saved');
  const ready = s.models.connections.flatMap((c) => { const model = ears(c); return model ? [{ on: c, model }] : []; })[0];
  return <>
    <section className="form">
      <h2>What visitors can send</h2>
      <Switch label="Pictures and screenshots" hint="JPG, PNG, WebP and GIF, and plain text files such as a log. Where a photo was taken is removed." on={on.pictures} set={flip('pictures')} />
      <Switch label="Voice messages" hint="Up to three minutes, recorded in the chat." on={on.voice} set={flip('voice')} />
      <Switch label="PDF, Word, Excel and PowerPoint" hint={now && !now.scans ? 'These can carry viruses, so they stay off until a virus scanner is connected.' : 'Each one goes through the virus scanner first.'} on={on.documents && !!now?.scans} set={now?.scans ? flip('documents') : () => {}} />
    </section>
    <ConsentPart all={now?.consents ?? []} total={now?.consented ?? 0} />
    <section className="form">
      <h2>How files are checked</h2>
      <ul className="checks">
        <li><Icon name="check" /><span><b>Built-in checks</b><i>Always on, for files from visitors and from your team. They look at what a file really is, and stop programs, web pages, hidden scripts, macros and files that unpack without end.</i></span></li>
        <li className={now?.scanner && !now.scanner.ok ? 'bad' : now?.scanner ? '' : 'off'}><Icon name={now?.scanner && !now.scanner.ok ? 'x' : now?.scanner ? 'check' : 'plus'} /><span><b>Virus scanner{now?.scanner?.name && `: ${now.scanner.name}`}</b><i>{!now ? 'Looking for it' : !now.scanner ? 'Not connected. ClamAV is free and runs beside Supportium.' : now.scanner.ok ? 'Connected. No file goes through without it.' : 'It does not answer, so no file can be sent until it does.'}</i>
          {now && !now.scanner && base && <><i>With Docker, put these two lines into a file named <b>.env</b> beside compose.yaml, then run <b>docker compose up -d</b>. It needs about 3 GB of memory.</i><pre>{'COMPOSE_PROFILES=scan\nCLAMAV=clamav:3310'}</pre><i>Without Docker, start clamd and set <b>CLAMAV</b> to its address. <a href={`${DOCS}files/`} target="_blank" rel="noopener noreferrer">Read how</a></i></>}</span>{now?.scanner && <Button look="quiet" onClick={look}>Look again</Button>}</li>
        <GuardPart now={now} look={look} />
      </ul>
    </section>
    <SumsPart total={now ? now.kept.here + now.kept.away : 0} />
    <BucketPart now={now} look={look} />
    <section className="form">
      <h2>Voice messages as text</h2>
      {ready && !s.hears && <div className="notice row"><span>{ready.on.name} can write voice messages down, so that your bots answer them.</span><Button look="main" onClick={() => pick({ on: ready.on.id, model: ready.model })}>Use it</Button></div>}
      <ModelField label="Who writes them down" hint="Your bots then answer a voice message like any other, and you can read it. The recording is sent to this provider. OpenAI has gpt-transcribe, Groq has whisper-large-v3-turbo." none="Nobody, only people can listen" value={s.hears} set={pick} only={(c) => c.kind === 'openai'} />
      {!s.models.connections.some((c) => c.kind === 'openai') && <div><Button onClick={() => go('setup', 'models')}>Connect a provider</Button></div>}
    </section>
    <section className="form">
      <h2>Files that were stopped</h2>
      {now?.stopped.length ? <ul className="stops">{now.stopped.map((f) => <li key={f.id}><span><b>{f.name}</b><i>{f.why}</i>{f.sum && <i className="sumline">{f.sum}</i>}</span><time>{ago(f.createdAt)}</time><button type="button" className="link" onClick={() => go('inbox', f.conversationId)}>See the chat</button></li>)}</ul> : <p className="hint">None so far. The files themselves are never kept.</p>}
    </section>
  </>;
};
