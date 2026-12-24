import { useState } from 'react';
import type { Mail } from '../../core/types.ts';
import { DOCS, useDesk } from '../client.ts';
import { Button, Choice, Field, Icon, Switch, Text } from '../ui.tsx';

type Preset = Partial<Mail> & { about: string };
/** What each service asks for, so that only the password is left to type. */
const SERVICES: Record<string, Preset> = {
  Gmail: { host: 'smtp.gmail.com', port: 465, security: 'tls', about: 'Your Gmail address, and an app password from your Google account. It needs 2-step verification.' },
  Resend: { host: 'smtp.resend.com', port: 465, security: 'tls', user: 'resend', about: 'The password is an API key.' },
  Brevo: { host: 'smtp-relay.brevo.com', port: 587, security: 'starttls', about: 'The user name and key are under SMTP & API.' },
  SendGrid: { host: 'smtp.sendgrid.net', port: 587, security: 'starttls', user: 'apikey', about: 'The password is an API key.' },
  Mailgun: { host: 'smtp.mailgun.org', port: 587, security: 'starttls', about: 'The user name and password are with your domain.' },
  Zoho: { host: 'smtp.zoho.com', port: 465, security: 'tls', about: 'Your Zoho address, and an app password.' },
  Other: { host: '', port: 465, security: 'tls', about: 'Your hosting company or mail service has these.' },
};

export const MailPart = () => {
  const { state, call, act, base } = useDesk();
  const on = state.settings.mail;
  const blank = { host: '', port: 465, security: 'tls' as Mail['security'], user: '', from: '', name: state.settings.company, replyTo: '', tickets: true, visitors: true, link: '' };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Mail & { password: string }>({ ...(on ?? blank), password: '' });
  const [service, setService] = useState('');
  const [busy, setBusy] = useState('');
  const [to, setTo] = useState(state.me.email ?? '');
  const put = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((was) => ({ ...was, [k]: v }));
  const save = async (next = f) => {
    setBusy('save');
    const r = await act(() => call('PUT', 'mail', { ...next, link: location.origin + location.pathname }), open ? 'Your mail service is connected' : 'Saved');
    setBusy('');
    if (r) { setOpen(false); setF({ ...r, password: '' }); }
  };
  const pick = (name: string) => { setService(name); const { about: _, ...p } = SERVICES[name]; setF((was) => ({ ...was, ...blank, from: was.from, ...p })); };
  const test = async () => { setBusy('test'); await act(() => call('POST', 'mail/test', { to }), `Sent to ${to}`); setBusy(''); };
  const uses = <>
    <Switch label="Tell the team about new tickets" hint="Everyone in the ticket’s team, or everyone when it has none." on={f.tickets} set={(tickets) => (on && !open ? void save({ ...f, tickets }) : put('tickets')(tickets))} />
    <Switch label="Email your reply to a visitor who has left" hint="When they do not see it in the chat within a minute, it goes to the address in their ticket." on={f.visitors} set={(visitors) => (on && !open ? void save({ ...f, visitors }) : put('visitors')(visitors))} />
  </>;
  return (
    <section className="form">
      <h2>Email</h2>
      <p className="hint under-title">Connect your own mail service (SMTP). Then teammates get their link by email, you hear about new tickets, a visitor who left still gets your reply, and a forgotten password is no trouble.</p>
      {!base && <p className="notice">Have a look: pick any of these. Nothing is sent from this demo, so please type no password.</p>}
      {on && !open ? <>
          <p className="notice good"><Icon name="check" />Mail goes out from {on.from} through {on.host}.</p>
          <div className="pull"><Text label="Send a test" type="email" value={to} set={setTo} /><Button disabled={!to.trim() || !!busy} onClick={test}>{busy === 'test' ? 'Sending' : 'Send'}</Button></div>
          {uses}
          <div className="row"><Button onClick={() => { setF({ ...on, password: '' }); setOpen(true); }}>Change the service</Button><Button look="quiet" onClick={() => act(() => call('DELETE', 'mail'), 'Mail is off').then(() => setF({ ...blank, password: '' }))}>Disconnect</Button></div>
        </> : <>
          {!on && <div className="tiles mailtiles">{Object.keys(SERVICES).map((n) => <button key={n} type="button" aria-pressed={service === n} onClick={() => pick(n)}><b>{n}</b><i>{SERVICES[n].host || 'Any SMTP server'}</i></button>)}</div>}
          {(service || on) && <form className="connect" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            {service && <p className="hint">{SERVICES[service].about}</p>}
            <Text label="Send from" type="email" hint="An address that your service lets you use." value={f.from} set={(from) => setF({ ...f, from, ...(['Gmail', 'Zoho'].includes(service) && { user: from }) })} placeholder="support@example.com" />
            <Text label="Sender name" value={f.name} set={put('name')} max={80} />
            {(!service || service === 'Other' || !SERVICES[service].host) && <div className="pull"><Text label="Server" value={f.host} set={put('host')} placeholder="smtp.example.com" /><Field label="Port">{(id) => <input id={id} type="number" className="short" value={f.port || ''} onChange={(e) => put('port')(Number(e.target.value))} />}</Field></div>}
            {(!service || service === 'Other') && <Choice label="Security" value={f.security} set={(security) => setF({ ...f, security, port: [465, 587, 25].includes(f.port) ? { tls: 465, starttls: 587, none: 25 }[security] : f.port })} options={[['tls', 'TLS'], ['starttls', 'STARTTLS'], ['none', 'None']]} />}
            <Text label="User name" value={f.user} set={put('user')} />
            <Text label="Password or key" type="password" hint={on ? 'One is saved. Leave this empty to keep it.' : 'Kept encrypted, and never shown again.'} value={f.password} set={put('password')} />
            <Text label="Answers go to" type="email" hint="Optional. When someone answers one of these mails, it arrives here. Empty means the address above." value={f.replyTo} set={put('replyTo')} />
            <div className="row"><Button look="main" type="submit" disabled={!base || !!busy || !f.from.trim() || !f.host.trim()}>{busy === 'save' ? 'Checking' : 'Connect'}</Button><Button look="quiet" onClick={() => { setOpen(false); setService(''); }}>Cancel</Button><a className="hint" href={`${DOCS}email/`} target="_blank" rel="noopener noreferrer">Step by step</a></div>
          </form>}
        </>}
    </section>
  );
};
