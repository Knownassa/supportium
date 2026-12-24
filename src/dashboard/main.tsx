import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans/index.css';
import './styles.css';
import { Dashboard } from './app.tsx';
import { ask } from './ask.ts';
import { Gate, Join, type Me } from './gate.tsx';
import { Face } from './ui.tsx';

const App = () => {
  const [me, setMe] = useState<Me | null>(null);
  const [down, setDown] = useState('');
  const check = useCallback(() => ask('GET', '/api/auth/me').then(setMe, (e) => setDown(e.message)), []);
  useEffect(() => {
    void check();
    addEventListener('signed-out', check);
    return () => removeEventListener('signed-out', check);
  }, [check]);
  const call = useCallback((method: string, path: string, body?: unknown) => ask(method, `/api/owner/${path}`, body), []);
  const transport = useMemo(() => ({ get: (p: string, t?: string) => ask('GET', p, undefined, t), post: (p: string, b: unknown, t?: string) => ask('POST', p, b, t) }), []);
  if (!me) return <div className="boot">{down || <Face color="#c6de41" size={72} />}</div>;
  const join = new URLSearchParams(location.search).get('join');
  const clean = () => { history.replaceState(null, '', location.pathname + location.hash); setMe(null); void check(); };
  if (join) return <Join code={join} send={(what, body) => ask('POST', `/api/auth/${what}`, body)} done={clean} />;
  // The code leaves the address once it is used.
  if (!me.signedIn) return <Gate key={String(me.ready)} me={me} code={new URLSearchParams(location.search).get('setup') ?? ''} send={(what, body) => ask('POST', `/api/auth/${what}`, body)} done={() => { history.replaceState(null, '', location.pathname + location.hash); void check(); }} />;
  return <Dashboard call={call} transport={transport} base={location.origin} hash signOut={() => ask('POST', '/api/auth/logout').then(check)} />;
};
createRoot(document.getElementById('app')!).render(<StrictMode><App /></StrictMode>);
