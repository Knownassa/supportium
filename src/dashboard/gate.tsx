import { useEffect, useState, type FormEvent } from 'react';
import { Button, Face } from './ui.tsx';

export interface Me {
  /** Someone has signed up here already. */
  ready: boolean;
  signedIn: boolean;
  /** The password was reset, and the bots are still here. */
  kept: boolean;
  /** The owner logs in with an email. Without one, the password alone is enough. */
  byEmail: boolean;
  /** A mail service is connected, so a new password can be asked for. */
  forgot?: boolean;
  /** Whoever is logged in. */
  name?: string;
  email?: string;
}
/** A teammate opens the link the owner sent them, and picks a password. */
export const Join = ({ code, send, done }: { code: string; send: (what: 'invite' | 'join', body: Record<string, string>) => Promise<any>; done: () => void }) => {
  const [who, setWho] = useState<{ name: string; email: string; company: string; again?: boolean } | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [bad, setBad] = useState('');
  useEffect(() => { let off = false; send('invite', { code }).then((r) => { if (!off) { setWho(r); setName(r.name); } }, (e) => !off && setBad((e as Error).message)); return () => { off = true; }; }, [code]);
  const submit = (e: FormEvent) => { e.preventDefault(); setBad(''); send('join', { code, name, password }).then(done, (x) => setBad((x as Error).message)); };
  return (
    <div className="gate">
      <div className="hello"><Face color="#3fb6c9" size={210} /><p>{who ? `Hi ${who.name.split(' ')[0]}! When I get stuck, I will call you.` : 'One moment.'}</p></div>
      <form onSubmit={submit}>
        <div><h1>{who?.again ? 'Choose a new password' : who ? `Join ${who.company || 'the team'}` : bad ? 'This link is used up' : 'Opening your link'}</h1>{who && !who.again && <p>You will answer visitors who ask for a person. They see your name.</p>}</div>
        {who && <>
          {!who.again && <label>Your name<input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={40} required /></label>}
          <label>Email<input id="email" type="email" value={who.email} autoComplete="username" readOnly /></label>
          <label>Password<input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={10} required /><small>At least 10 characters.</small></label>
        </>}
        {bad && <p className="bad" role="alert">{bad}</p>}
        {who ? <Button look="main" type="submit">{who.again ? 'Save and log in' : 'Join'}</Button> : bad && <Button onClick={done}>Go to the login</Button>}
      </form>
    </div>
  );
};

interface GateProps {
  me: Me;
  /** Who is about to log in, when they were picked from the list. */
  email?: string;
  /** From the address that the terminal prints. */
  code?: string;
  send: (what: 'setup' | 'login' | 'forgot', body: Record<string, string>) => Promise<unknown>;
  done: () => void;
  /** Shows the form with these details, and takes no real ones. */
  sample?: { name: string; email: string; password: string };
}

/** Sign-up for the first person here, and login after that. */
export const Gate = ({ me, email = '', code = '', send, done, sample }: GateProps) => {
  const first = !me.ready;
  const [f, setF] = useState({ name: '', email, password: '', code, ...sample });
  const [show, setShow] = useState(false);
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const put = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBad('');
    setBusy(true);
    try {
      await send(first ? 'setup' : 'login', f);
      done();
    } catch (x) {
      setBad((x as Error).message);
      setBusy(false);
    }
  };
  const [title, about, press] = me.kept
    ? ['Choose a new password', 'Your bots, articles and chats are all still here.', 'Save and log in']
    : first ? ['Make your account', 'You will be the owner of this Supportium. Then we set it up together.', 'Sign up'] : ['Welcome back', 'Log in to see what your visitors asked.', 'Log in'];
  const read = !!sample;
  return (
    <div className="gate">
      <div className="hello"><Face color="#c6de41" size={210} /><p>{first && !me.kept ? 'Hi! I answer your visitors, and I ask you when I don’t know.' : 'There you are. I kept notes.'}</p></div>
      <form onSubmit={submit}>
        <div><h1>{title}</h1><p>{about}</p></div>
        {first && !me.kept && <label>Your name<input id="name" value={f.name} onChange={put('name')} autoComplete="name" maxLength={80} required readOnly={read} autoFocus={!read} /></label>}
        {(first || me.byEmail) && <label>Email<input id="email" type="email" value={f.email} onChange={put('email')} autoComplete="username" maxLength={200} required readOnly={read} autoFocus={!read && !email && (!first || me.kept)} /></label>}
        <label>{me.kept ? 'New password' : 'Password'}
          <span className="secret"><input id="password" aria-label={me.kept ? 'New password' : 'Password'} type={show ? 'text' : 'password'} value={f.password} onChange={put('password')} autoComplete={first ? 'new-password' : 'current-password'} required minLength={first ? 10 : undefined} readOnly={read} autoFocus={!read && !first && (!me.byEmail || !!email)} />
            <button type="button" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></span>
          {first && <small>At least 10 characters.</small>}</label>
        {first && !code && !read && <label>Setup code<input id="code" value={f.code} onChange={put('code')} autoComplete="off" required /><small>Printed where you started Supportium. It proves that this one is yours.</small></label>}
        {bad && <p className="bad" role="alert">{bad}</p>}
        <Button look="main" type="submit" disabled={busy}>{press}</Button>
        {read && <small>This is an example. Nothing is sent or saved.</small>}
        {!first && me.forgot && <details><summary>I forgot my password</summary>{sent ? <p role="status">If {f.email} belongs to someone here, a link is on its way. It works for one hour.</p>
          : <><p>We email you a link to choose a new one.</p><Button disabled={!/^\S+@\S+\.\S+$/.test(f.email)} onClick={() => send('forgot', { email: f.email }).then(() => setSent(true), (x) => setBad((x as Error).message))}>{f.email ? `Email it to ${f.email}` : 'Fill in your email first'}</Button></>}</details>}
        {!first && !me.forgot && <details><summary>I forgot my password</summary><p>On the computer that runs Supportium, stop it and run <code>npm run reset-password</code>. Start it again and open the link it prints. Nothing else changes.</p></details>}
      </form>
    </div>
  );
};
