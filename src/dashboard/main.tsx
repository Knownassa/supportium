import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans/index.css';
import './styles.css';
import { Dashboard } from './app.tsx';
import { ask } from './ask.ts';
import { Gate, Join, type Me } from './gate.tsx';
import { known, remember, unremember } from './known.ts';
import type { Place } from './switcher.tsx';
import { Face } from './ui.tsx';
import type { Transport } from '../widget/chat.ts';
import { getFile, putFile } from '../widget/post.ts';

const App = () => {
  const [me, setMe] = useState<Me | null>(null);
  const [down, setDown] = useState('');
  const [here, setHere] = useState(known);
  const [next, setNext] = useState('');
  const check = useCallback(() => ask('GET', '/api/auth/me').then((r) => { setMe(r); if (r.signedIn && r.email) setHere(remember({ name: r.name || r.email, email: r.email })); }, (e) => setDown(e.message)), []);
  useEffect(() => {
    void check();
    addEventListener('signed-out', check);
    return () => removeEventListener('signed-out', check);
  }, [check]);
  const call = useCallback((method: string, path: string, body?: unknown) => ask(method, `/api/owner/${path}`, body), []);
  const transport = useMemo((): Transport => ({
    get: (p, t) => ask('GET', p, undefined, t), post: (p, b, t, wrote) => ask('POST', p, b, t, undefined, wrote),
    file: (p, data, about, t) => putFile(p, data, about, t ? { 'x-supportium-chat': t } : {}), open: (p, t) => getFile(p, t ? { 'x-supportium-chat': t } : {}),
  }), []);
  if (!me) return <div className="boot">{down || <Face color="#c6de41" size={72} />}</div>;
  const leave = (email = '') => ask('POST', '/api/auth/logout').then(() => { setNext(email); return check(); });
  const users: Place[] = [
    ...here.map((p) => ({ id: p.email, name: p.name, about: p.email, here: p.email === me.email, open: () => void leave(p.email), forget: () => setHere(unremember(p.email)) })),
    { id: 'other', name: 'Someone else', about: 'Log in with another email', open: () => void leave() },
  ];
  const join = new URLSearchParams(location.search).get('join');
  const clean = () => { history.replaceState(null, '', location.pathname + location.hash); setMe(null); void check(); };
  if (join) return <Join code={join} send={(what, body) => ask('POST', `/api/auth/${what}`, body)} done={clean} />;
  // The code leaves the address once it is used.
  if (!me.signedIn) return <Gate key={`${me.ready}${next}`} me={me} email={next} code={new URLSearchParams(location.search).get('setup') ?? ''} send={(what, body) => ask('POST', `/api/auth/${what}`, body)} done={() => { history.replaceState(null, '', location.pathname + location.hash); void check(); }} />;
  return <Dashboard call={call} transport={transport} base={location.origin} hash users={me.byEmail ? users : undefined} signOut={() => void leave()} />;
};
createRoot(document.getElementById('app')!).render(<StrictMode><App /></StrictMode>);
