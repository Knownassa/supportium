import { StrictMode, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/plus-jakarta-sans/index.css';
import './styles.css';
import { Dashboard } from './app.tsx';
import { ask } from './ask.ts';
import { Button, Face, Switch } from './ui.tsx';

const Gate = ({ first, kept, done }: { first: boolean; kept: boolean; done: () => void }) => {
  const code = new URLSearchParams(location.search).get('setup') ?? '';
  const [f, setF] = useState({ password: '', company: '', code, example: true });
  const [bad, setBad] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBad('');
    try {
      await ask('POST', `/api/auth/${first ? 'setup' : 'login'}`, f);
      history.replaceState(null, '', '/');
      done();
    } catch (x) {
      setBad((x as Error).message);
    }
  };
  return (
    <div className="gate">
      <form onSubmit={submit}>
        <Face color="#c6de41" size={92} />
        <h1>{kept ? 'Choose a new password' : first ? 'Set up Supportium' : 'Welcome back'}</h1>
        {first && !code && <label>Setup code<input id="code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} autoComplete="off" /><small>Printed in the terminal where you started Supportium.</small></label>}
        <label>{first ? 'Choose a password' : 'Password'}<input id="password" type="password" autoComplete={first ? 'new-password' : 'current-password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoFocus /></label>
        {first && !kept && <Switch label="Start with an example shop" hint="Three bots, two skills and four articles to look at and replace." on={f.example} set={(example) => setF({ ...f, example })} />}
        {first && !kept && !f.example && <label>Business name<input id="company" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></label>}
        {bad && <p className="bad" role="alert">{bad}</p>}
        <Button look="main" type="submit">{kept ? 'Save and sign in' : first ? 'Create my desk' : 'Sign in'}</Button>
      </form>
    </div>
  );
};

const App = () => {
  const [me, setMe] = useState<{ ready: boolean; signedIn: boolean; kept: boolean } | null>(null);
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
  if (!me.signedIn) return <Gate first={!me.ready} kept={me.kept} done={check} />;
  return <Dashboard call={call} transport={transport} base={location.origin} hash signOut={() => ask('POST', '/api/auth/logout').then(check)} />;
};
createRoot(document.getElementById('app')!).render(<StrictMode><App /></StrictMode>);
