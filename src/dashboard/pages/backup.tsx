import { useRef, useState } from 'react';
import { useDesk } from '../client.ts';
import { Button, Text } from '../ui.tsx';

/** All of this Supportium in one file, and back again. */
export const BackupPart = () => {
  const { call, act, base } = useDesk();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [its, setIts] = useState('');
  const [sure, setSure] = useState(false);
  const [putting, setPutting] = useState(false);
  const [wrong, setWrong] = useState('');
  const pick = useRef<HTMLInputElement>(null);
  if (!base) return <section className="form"><h2>Backup</h2><p className="notice">On your own server you save everything in one file here, locked with your password, and put it back the same way.</p></section>;
  const save = async () => {
    setBusy(true);
    const r = await act(() => call('POST', 'backup', { password }), 'Your backup is on its way to your downloads');
    if (r) {
      setPassword('');
      const a = Object.assign(document.createElement('a'), { href: r.at, download: '' });
      document.body.append(a);
      a.click();
      a.remove();
    }
    setBusy(false);
  };
  const restore = async () => {
    if (!sure) return setSure(true);
    setPutting(true);
    setWrong('');
    try {
      const res = await fetch('/api/owner/restore', { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-supportium-password': encodeURIComponent(its) }, body: file });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'That did not work. Please try again.');
      // Everyone is signed out now, because the accounts are those of the backup.
      location.replace(location.pathname);
    } catch (e) {
      setWrong(e instanceof TypeError ? 'The file did not reach the server. Try again.' : (e as Error).message);
      setPutting(false);
      setSure(false);
    }
  };
  return <>
    <section className="form">
      <h2>Backup</h2>
      <p className="hint under-title">One file with everything: articles, bots, chats, files, settings and keys. It is locked with your password, so only someone who has both can open it.</p>
      <form className="pull" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Text label="Your password" type="password" hint="The one you log in with. This backup keeps it, also when you change yours later." value={password} set={setPassword} />
        <Button type="submit" look="main" icon="get" disabled={!password || busy}>{busy ? 'Getting it ready' : 'Download a backup'}</Button>
      </form>
    </section>
    <section className="form">
      <h2>Put a backup back</h2>
      <p className="hint under-title">Everything here is replaced with what is in the file, and everyone logs in again with the accounts from it. What is here now stays on your server as a backup too, in the data folder.</p>
      <div className="row"><Button icon="file" disabled={putting} onClick={() => pick.current?.click()}>{file ? 'Pick another file' : 'Pick the backup'}</Button>{file && <span className="hint">{file.name}</span>}</div>
      <input ref={pick} type="file" id="backup-file" accept=".backup" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); setSure(false); setWrong(''); }} />
      {file && <form className="form" onSubmit={(e) => { e.preventDefault(); void restore(); }}>
        <Text label="The password of this backup" type="password" hint="The one you logged in with when you made it." value={its} set={(v) => { setIts(v); setSure(false); }} />
        {sure && !putting && <p className="notice" role="status">This replaces all your articles, bots, chats and settings here with those from the file.</p>}
        <div className="row"><Button type="submit" look={sure ? 'main' : 'plain'} disabled={!its || putting}>{putting ? 'Putting it back' : sure ? 'Yes, replace everything' : 'Put it back'}</Button>{sure && !putting && <Button look="quiet" onClick={() => setSure(false)}>Keep what is here</Button>}</div>
      </form>}
      {wrong && <p className="wrong" role="alert">{wrong}</p>}
    </section>
  </>;
};
