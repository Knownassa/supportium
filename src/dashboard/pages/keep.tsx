import { useState } from 'react';
import { regionOf } from '../../core/keep.ts';
import type { Bucket, Guard } from '../../core/types.ts';
import { sizeOf } from '../../core/attach.ts';
import { count, DOCS, useDesk } from '../client.ts';
import { Button, Choice, Icon, Text } from '../ui.tsx';

export interface Kept { kept: { here: number; away: number; size: number }; trouble: { guard: string; bucket: string }; scans: boolean }

const OWN = { url: '', header: 'Authorization', send: 'file' as Guard['send'], field: 'file' };
const CHECKS: Record<string, { about: string; under: string; set: typeof OWN }> = {
  'Your own API': { under: 'Any address you run', about: 'Supportium sends each file there and waits for a yes.', set: OWN },
  Cloudmersive: { under: 'Virus scan API', about: 'Paste the API key from your Cloudmersive account. Every file is sent to them to be checked.', set: { url: 'https://api.cloudmersive.com/virus/scan/file', header: 'Apikey', send: 'form', field: 'inputFile' } },
};

/** An API of the owner's own that looks at every file. */
export const GuardPart = ({ now, look }: { now: Kept | null; look: () => void }) => {
  const { state: { settings: { guard: on } }, call, act, base } = useDesk();
  const [which, setWhich] = useState('');
  const [f, setF] = useState({ ...OWN, name: '', key: '' });
  const [busy, setBusy] = useState(false);
  const put = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((was) => ({ ...was, [k]: v }));
  const pick = (n: string) => { setWhich(n); setF({ ...CHECKS[n].set, name: n === 'Your own API' ? '' : n, key: '' }); };
  const own = which === 'Your own API';
  const save = async () => {
    setBusy(true);
    const r = await act(() => call('PUT', 'guard', f), 'Every file goes through it now');
    setBusy(false);
    look();
    if (r) setWhich('');
  };
  const bad = on && now?.trouble.guard;
  return <>
    <li className={bad ? 'bad' : on ? '' : 'off'}><Icon name={bad ? 'x' : on ? 'check' : 'plus'} /><span><b>{on ? on.name : 'A check of your own'}</b>
      <i>{!on ? 'Optional. Connect an API that says yes or no to each file.' : bad ? `It does not work, so no file can be sent until it does. ${bad}` : `Connected. No file goes through without its yes.${on.viruses ? ' It stopped our harmless test virus.' : ' It let our harmless test virus through, so it does not count as a virus scanner.'}`}</i></span>
      {on ? !which && <Button look="quiet" onClick={() => { setWhich(on.url === CHECKS.Cloudmersive.set.url ? 'Cloudmersive' : 'Your own API'); setF({ ...on, key: '' }); }}>Change</Button> : null}</li>
    {(!on || which) && <li className="opened"><span>
      <div className="tiles mailtiles two">{Object.keys(CHECKS).map((n) => <button key={n} type="button" aria-pressed={which === n} onClick={() => pick(n)}><b>{n}</b><i>{CHECKS[n].under}</i></button>)}</div>
      {which && <form className="connect" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <p className="hint">{CHECKS[which].about}</p>
        {own && <>
          <Text label="Address" value={f.url} set={put('url')} placeholder="https://check.example.com/file" />
          <Choice label="How it gets the file" value={f.send} set={put('send')} options={[['file', 'As it is'], ['form', 'In a form']]} />
          {f.send === 'form' && <Text label="Name of the form field" value={f.field} set={put('field')} max={60} />}
          <pre>{f.send === 'file' ? 'POST  your address\nContent-Type: image/png\nX-File-Name: photo.png\n\n(the file)' : `POST  your address\nContent-Type: multipart/form-data\n\n${f.field || 'file'}: (the file)`}{'\n\nYour answer, one of these:\n{ "clean": true }\n{ "clean": false, "found": "what it is" }'}</pre>
          <Text label="Header for the key" value={f.header} set={put('header')} max={60} />
          <Text label="What to call it" value={f.name} set={put('name')} max={40} placeholder="Our file check" />
        </>}
        <Text label="Key" type="password" hint={on?.hasKey ? 'One is saved. Leave this empty to keep it.' : own ? 'Optional. Kept encrypted, and never shown again.' : 'Kept encrypted, and never shown again.'} value={f.key} set={put('key')} />
        <div className="row"><Button look="main" type="submit" disabled={!base || busy || !f.url.trim() || (!own && !f.key && !on?.hasKey)}>{busy ? 'Trying it' : 'Try it and connect'}</Button><Button look="quiet" onClick={() => setWhich('')}>Cancel</Button>
          {on && <Button look="quiet" onClick={() => act(() => call('DELETE', 'guard'), 'It is disconnected').then(() => { setWhich(''); look(); })}>Disconnect</Button>}<a className="hint" href={`${DOCS}files/`} target="_blank" rel="noopener noreferrer">How it works</a></div>
        {!base && <p className="hint">Nothing is sent from this demo, so please type no key.</p>}
      </form>}
    </span></li>}
  </>;
};

type Place = { under: string; about: string; endpoint: string; region?: string; ask?: 'region' | 'endpoint' };
const PLACES: Record<string, Place> = {
  'Amazon S3': { under: 'Any region', about: 'Make a private bucket, and an access key that may read, write and delete in it.', endpoint: 'https://s3.{region}.amazonaws.com', ask: 'region' },
  'Cloudflare R2': { under: 'No fee for reading', about: 'The address is under R2, in the settings of your bucket. Make an API token with “Object Read & Write”.', endpoint: 'https://{account}.r2.cloudflarestorage.com' },
  'Backblaze B2': { under: 'S3 compatible', about: 'The address is on your bucket, under Endpoint. Make an application key for it.', endpoint: 'https://s3.us-west-004.backblazeb2.com' },
  'DigitalOcean': { under: 'Spaces', about: 'Use the address of the region, without the name of your Space. Make an access key under API.', endpoint: 'https://fra1.digitaloceanspaces.com' },
  MinIO: { under: 'On a server of yours', about: 'The address that MinIO answers on, and a user that may use the bucket.', endpoint: 'https://minio.example.com' },
  Other: { under: 'Anything that speaks S3', about: 'Hetzner, Wasabi, Scaleway and most others work the same way.', endpoint: 'https://' },
};

/** Where uploaded files lie: beside the database, or in storage of the owner's own. */
export const BucketPart = ({ now, look }: { now: Kept | null; look: () => void }) => {
  const { state: { settings: { bucket: on } }, call, act, base } = useDesk();
  const blank = { name: '', endpoint: '', region: '', bucket: '', folder: 'supportium', keyId: '', secret: '' };
  const [which, setWhich] = useState('');
  const [f, setF] = useState<Bucket & { secret: string }>(blank);
  const [busy, setBusy] = useState('');
  const [sure, setSure] = useState(false);
  const put = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((was) => ({ ...was, [k]: v }));
  const pick = (n: string) => { setWhich(n); setF({ ...blank, name: n }); };
  const amazon = which === 'Amazon S3';
  const save = async () => {
    setBusy('save');
    const region = f.region.trim();
    const r = await act(() => call('PUT', 'bucket', { ...f, ...(amazon ? { endpoint: `https://s3.${region}.amazonaws.com` } : { region: which === 'Other' || which === 'MinIO' ? region : '' }) }), 'New files go there now');
    setBusy('');
    look();
    if (r) setWhich('');
  };
  /** A few files at a time, until none is left. */
  const move = async (home: boolean) => {
    setBusy(home ? 'home' : 'away');
    let left = 1;
    while (left) {
      const r = await act(() => call('POST', 'bucket/move', { home }));
      look();
      if (!r) break;
      left = r.left;
    }
    setBusy('');
  };
  const off = (leave = false) => act(() => call('DELETE', 'bucket', { leave }), 'New files stay on this server').then(() => { setSure(false); setWhich(''); look(); });
  const kept = now?.kept;
  return (
    <section className="form">
      <h2>Where files are kept</h2>
      {on && !which ? <>
        <div className="stored"><Icon name="stack" size={24} /><span><b>{on.name}</b><i>{on.bucket}{on.folder && `/${on.folder.replace(/\/$/, '')}`}, {on.endpoint.replace(/^https?:\/\//, '')}</i></span><Button look="quiet" onClick={() => { setWhich(PLACES[on.name] ? on.name : 'Other'); setF({ ...on, folder: on.folder.replace(/\/$/, ''), secret: '' }); }}>Change</Button></div>
        {now?.trouble.bucket && <p className="hint warn" role="alert">{now.trouble.bucket} New files wait on this server until it works again.</p>}
        <p className="hint">{kept ? `${count(kept.away, 'file')} there${kept.here ? `, and ${count(kept.here, 'file')} on this server` : ''}. ` : ''}Each file is encrypted before it leaves, so nobody can open it there without this Supportium.</p>
        <div className="row">
          {!!kept?.here && <Button disabled={!!busy} onClick={() => move(false)}>{busy === 'away' ? `Moving, ${kept.here} to go` : 'Move the others there too'}</Button>}
          {!!kept?.away && <Button disabled={!!busy} onClick={() => move(true)}>{busy === 'home' ? `Moving, ${kept.away} to go` : 'Bring all files back'}</Button>}
          {!kept?.away ? <Button look="quiet" disabled={!!busy} onClick={() => off()}>Disconnect</Button> : sure ? <Button look="danger" onClick={() => off(true)}>Disconnect, and lose {count(kept.away, 'file')}</Button> : <Button look="quiet" disabled={!!busy} onClick={() => setSure(true)}>Disconnect</Button>}
        </div>
      </> : <>
        {!on && <div className="stored"><Icon name="stack" size={24} /><span><b>On this server</b><i>{kept ? kept.here ? `${count(kept.here, 'file')}, ${sizeOf(kept.size)}, encrypted` : 'No files yet. Each one is encrypted.' : 'Encrypted'}</i></span></div>}
        <p className="hint">Optional: keep them in storage of your own instead. That helps when the server has little room, or starts fresh with every update.</p>
        <div className="tiles mailtiles">{Object.keys(PLACES).map((n) => <button key={n} type="button" aria-pressed={which === n} onClick={() => pick(n)}><b>{n}</b><i>{PLACES[n].under}</i></button>)}</div>
        {which && <form className="connect" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <p className="hint">{PLACES[which].about}</p>
          {!amazon && <Text label="Address" value={f.endpoint} set={put('endpoint')} placeholder={PLACES[which].endpoint} />}
          {(amazon || which === 'Other' || which === 'MinIO') && <Text label="Region" hint={amazon ? 'Such as eu-west-1.' : 'Leave it empty if there is none.'} value={f.region} set={put('region')} placeholder={amazon ? 'eu-west-1' : regionOf(f.endpoint)} max={40} />}
          <Text label="Bucket" value={f.bucket} set={put('bucket')} max={100} />
          <Text label="Folder in it" hint="Optional." value={f.folder} set={put('folder')} max={80} />
          <Text label="Access key ID" value={f.keyId} set={put('keyId')} max={200} />
          <Text label="Secret" type="password" hint={on ? 'One is saved. Leave this empty to keep it.' : 'Kept encrypted, and never shown again.'} value={f.secret} set={put('secret')} />
          <div className="row"><Button look="main" type="submit" disabled={!base || !!busy || !f.bucket.trim() || !f.keyId.trim() || (amazon ? !f.region.trim() : !f.endpoint.trim()) || (!on && !f.secret)}>{busy ? 'Trying it' : 'Try it and connect'}</Button><Button look="quiet" onClick={() => setWhich('')}>Cancel</Button><a className="hint" href={`${DOCS}files/`} target="_blank" rel="noopener noreferrer">Step by step</a></div>
          <p className="hint">{base ? 'Supportium writes a small test file, reads it and deletes it again.' : 'Nothing is sent from this demo, so please type no key.'}</p>
        </form>}
      </>}
    </section>
  );
};
