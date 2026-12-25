import { useState } from 'react';
import type { Release } from '../../core/update.ts';
import { ago, DOCS, useDesk, type State } from '../client.ts';
import { Said } from '../feed.tsx';
import { Button, Icon, Switch } from '../ui.tsx';

/** A newer version that the owner has not put aside. */
export const freshOne = (s: State): Release | null => (s.version?.next && !s.version.hidden ? s.version.next : null);

const Notes = ({ r }: { r: Release }) => <>
  {r.safety && <p className="hint warn">It fixes a security problem, so please update soon.</p>}
  {!!r.notes.length && <ul className="news">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
</>;

/** On the home page, until the owner has updated or put it aside. */
export const UpdateNotice = () => {
  const { state: s, go, act, call } = useDesk();
  const r = freshOne(s);
  if (!r) return null;
  return <Said wide>
    <p><b>Supportium {r.version} is out.</b> You have {s.version!.current}.</p>
    <Notes r={{ ...r, notes: r.notes.slice(0, 3) }} />
    <div className="row"><Button look="main" onClick={() => go('setup', 'updates')}>See how to update</Button><Button look="quiet" onClick={() => act(() => call('POST', 'updates/hide'), 'I will tell you about the one after it')}>Not this one</Button></div>
  </Said>;
};

const HOW = { docker: 'git pull\ndocker compose up -d --build', plain: 'git pull\nnpm install\nnpm run build\nnpm start' };

export const UpdatesPart = () => {
  const { state: { version: v }, act, call, base, go } = useDesk();
  const [busy, setBusy] = useState(false);
  const [way, setWay] = useState<keyof typeof HOW>(v?.docker ? 'docker' : 'plain');
  if (!v) return null;
  const look = async () => { setBusy(true); await act(() => call('POST', 'updates/look')); setBusy(false); };
  return <section className="form">
    <h2>Updates</h2>
    <div className="stored"><Icon name={v.next ? 'get' : 'check'} size={26} /><span><b>{v.next ? `Supportium ${v.next.version} is out` : `You have Supportium ${v.current}`}</b>{(v.next || v.at || v.can) && <i>{v.next ? `You have ${v.current}` : v.at ? `Nothing newer. Looked ${ago(v.at) === 'now' ? 'just now' : `${ago(v.at)} ago`}` : 'Not looked for a newer one yet'}</i>}</span>{v.can && <Button disabled={busy} onClick={look}>{busy ? 'Looking' : 'Look now'}</Button>}</div>
    {v.next && <>
      <h3>What is new</h3>
      <Notes r={v.next} />
      {v.next.url && <div><a className="btn plain" href={v.next.url} target="_blank" rel="noopener noreferrer">Read all of it on GitHub</a></div>}
      <h3>How to update</h3>
      <ol className="steps">
        <li><button type="button" className="link" onClick={() => go('setup', 'data')}>Make a backup</button> first. It is one file with your articles and chats in it.</li>
        <li>In the folder of Supportium on your server, run:
          <div className="tabs" role="tablist" aria-label="How it runs">{([['docker', 'With Docker'], ['plain', 'Without Docker']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={way === k} onClick={() => setWay(k)}>{l}</button>)}</div>
          <pre>{HOW[way]}</pre></li>
        <li>Open this page again. It shows {v.next.version} when it worked.</li>
      </ol>
    </>}
    {v.can ? <Switch label="Look for updates by itself" hint="Once a day, Supportium asks GitHub for the list of versions. The question says nothing about you, your visitors or your version. Nothing is installed by itself." on={v.on} set={(on) => void act(() => call('PUT', 'updates', { on }), 'Saved')} />
      : <p className="hint">{base ? 'Looking for updates is switched off on this server, with UPDATE_CHECK=off.' : 'On your own server, Supportium looks for a newer version once a day and tells you here.'}</p>}
    <p className="hint"><a href={`${DOCS}install/`} target="_blank" rel="noopener noreferrer">Read more about updating</a></p>
  </section>;
};
