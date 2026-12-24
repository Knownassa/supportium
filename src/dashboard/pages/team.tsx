import { useState } from 'react';
import type { Person } from '../../core/types.ts';
import { DOCS, useDesk } from '../client.ts';
import { Avatar, Button, Delete, Icon, Switch, Text } from '../ui.tsx';

/** A picture as a small square, so that it loads at once in every chat. */
const shrink = async (file: File) => {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: 192, height: 192 });
  canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 192, 192);
  return canvas.toDataURL('image/jpeg', 0.86);
};

/** The name and picture that visitors see when this person joins. */
export const MePart = () => {
  const { state, call, act } = useDesk();
  const { me } = state;
  const [name, setName] = useState(me.name);
  const save = (body: Partial<Person>) => act(() => call('PUT', 'me', body), 'Saved');
  const pick = (file?: File) => file && act(async () => {
    const photo = await shrink(file).catch(() => { throw new Error('That picture could not be opened. Try a JPG or a PNG.'); });
    return call('PUT', 'me', { photo });
  }, 'Saved');
  return (
    <section className="form">
      <h2>How visitors see you</h2>
      <p className="hint under-title">When you join a chat, its logo turns into you.</p>
      <div className="mine">
        <span className="turning" key={me.photo || me.color}><Avatar p={{ ...me, name }} size={76} /></span>
        <div className="stack">
          <Text label="Name" value={name} set={setName} max={40} />
          <div className="row">
            {name.trim() !== me.name && <Button look="main" disabled={!name.trim()} onClick={() => save({ name })}>Save name</Button>}
            <label className="btn plain">{me.photo ? 'Change picture' : 'Add a picture'}<input type="file" id="photo" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
            {me.photo && <Button look="quiet" onClick={() => save({ photo: '' })}>Remove picture</Button>}
          </div>
        </div>
      </div>
    </section>
  );
};

const ROLE: Record<Person['role'], string> = { owner: 'Owner', agent: 'Answers visitors', slack: 'Answers from Slack' };

export const TeamPart = () => {
  const { state, call, act, joinAt } = useDesk();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', email: '' });
  const [link, setLink] = useState<{ id: string; name: string; at: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const show = (r: { person: Person; code: string } | null) => {
    if (!r) return;
    setCopied(false);
    setLink(r.code ? { id: r.person.id, name: r.person.name, at: joinAt(r.code) } : null);
  };
  const add = async () => {
    const r = await act(() => call('POST', 'team', f), `${f.name.trim()} is on the team`);
    if (!r) return;
    setF({ name: '', email: '' });
    setOpen(false);
    show(r);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link!.at); setCopied(true); } catch { /* the link stays selectable */ }
  };
  return (
    <section className="form" id="teammates">
      <h2>Your team</h2>
      <p className="hint under-title">Teammates log in with their own email. They see visitors and answer them, and nothing else.</p>
      <ul className="people">{state.people.map((p) => (
        <li key={p.id}>
          <Avatar p={p} size={44} />
          <span><b>{p.name}{p.id === state.me.id && ' (you)'}</b><i>{p.invited ? 'Has not opened the link yet' : [ROLE[p.role], p.email].filter(Boolean).join(', ')}</i></span>
          {p.role === 'agent' && <Button look="quiet" onClick={() => act(() => call('POST', `team/${p.id}/link`)).then(show)}>{p.invited ? 'New link' : 'New password'}</Button>}
          {p.role !== 'owner' && <Delete what="" word="Remove" run={() => act(() => call('DELETE', `team/${p.id}`), `${p.name} cannot log in any more`).then(() => link?.id === p.id && setLink(null))} />}
        </li>
      ))}</ul>
      {link && <div className="invite" role="status"><p>Send this link to {link.name}. It works once, for a week.</p><pre tabIndex={0}>{link.at}</pre><div className="row"><Button look="main" icon={copied ? 'check' : 'copy'} onClick={copy}>{copied ? 'Copied' : 'Copy link'}</Button><Button look="quiet" onClick={() => setLink(null)}>Done</Button></div></div>}
      {open ? <form className="connect" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Text label="Name" hint="Visitors see it." value={f.name} set={(name) => setF({ ...f, name })} max={40} />
        <Text label="Email" type="email" hint="They log in with it. Supportium sends no mail, so you send them the link." value={f.email} set={(email) => setF({ ...f, email })} max={200} />
        <div className="row"><Button look="main" type="submit" disabled={!f.name.trim() || !f.email.trim()}>Add</Button><Button look="quiet" onClick={() => setOpen(false)}>Cancel</Button></div>
      </form> : <div><Button icon="plus" onClick={() => setOpen(true)}>Add a teammate</Button></div>}
    </section>
  );
};

/** Everything the Slack app needs, so that the owner only has to press Create. */
const manifest = (base: string) => ({
  display_information: { name: 'Supportium', description: 'Tickets from your website, answered in their threads', background_color: '#071c21' },
  features: { bot_user: { display_name: 'Supportium', always_online: true } },
  oauth_config: { scopes: { bot: ['chat:write', 'channels:history', 'groups:history', 'users:read'] } },
  settings: { event_subscriptions: { request_url: `${base}/api/slack/events`, bot_events: ['message.channels', 'message.groups'] }, org_deploy_enabled: false, socket_mode_enabled: false, token_rotation_enabled: false },
});

export const SlackPart = () => {
  const { state, call, act, base } = useDesk();
  const on = state.settings.slack;
  const [f, setF] = useState({ token: '', secret: '', channel: '' });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const put = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const local = /^http:/.test(base);
  const connect = async () => {
    setBusy(true);
    const r = await act(() => call('PUT', 'slack', { ...f, link: location.origin + location.pathname }), 'Slack is connected');
    setBusy(false);
    if (r) { setOpen(false); setF({ token: '', secret: '', channel: '' }); }
  };
  return (
    <section className="form" id="slackpart">
      <h2>Answer from Slack</h2>
      {!state.slack ? <p className="notice">On your own server, each ticket becomes a thread in your Slack channel. Whoever replies there answers the visitor, with their own name and picture.</p>
        : on ? <>
          <p className="notice good"><Icon name="check" />Tickets go to #{on.name}{on.team && ` in ${on.team}`}. Reply in a ticket’s thread, and the visitor reads it in the chat.</p>
          <div className="row"><Button look="quiet" onClick={() => act(() => call('DELETE', 'slack'), 'Slack is disconnected')}>Disconnect Slack</Button></div>
        </> : !open ? <>
          <p className="hint under-title">Each ticket becomes a thread in your channel. Whoever replies there answers the visitor, with their own name and picture.</p>
          <div><Button onClick={() => setOpen(true)}>Connect Slack</Button></div>
        </> : <form className="connect" onSubmit={(e) => { e.preventDefault(); void connect(); }}>
          {local && <p className="hint warn">Slack can only reach an address on the internet that starts with https://. This one is {base}, so replies from Slack will not arrive until Supportium runs there.</p>}
          <ol className="slackway">
            <li><b>Make the app.</b> Everything is filled in: pick your workspace, press Create, then Install. <a className="btn plain" target="_blank" rel="noopener noreferrer" href={`https://api.slack.com/apps?new_app=1&manifest_json=${encodeURIComponent(JSON.stringify(manifest(base)))}`}>Open Slack</a></li>
            <li><b>Invite it.</b> In the channel for tickets, write <code>/invite @Supportium</code>.</li>
            <li><b>Copy two keys here.</b> They are kept encrypted, and never shown again.</li>
          </ol>
          <Text label="Bot token" type="password" hint="Under OAuth & Permissions. It starts with xoxb-." value={f.token} set={put('token')} max={300} />
          <Text label="Signing secret" type="password" hint="Under Basic Information. It proves that a reply really came from Slack." value={f.secret} set={put('secret')} max={200} />
          <Text label="Channel" value={f.channel} set={put('channel')} placeholder="#support" max={100} />
          <div className="row"><Button look="main" type="submit" disabled={busy || !f.token.trim() || !f.secret.trim() || !f.channel.trim()}>{busy ? 'Connecting' : 'Connect'}</Button><Button look="quiet" onClick={() => setOpen(false)}>Cancel</Button><a className="hint" href={`${DOCS}people/`} target="_blank" rel="noopener noreferrer">Step by step</a></div>
        </form>}
    </section>
  );
};

export const AsksPart = ({ on, set }: { on: boolean; set: (v: boolean) => void }) => (
  <Switch label="Ask for a ticket first" hint="Before a person joins, the visitor fills in their name, email and what they need. Switched off, they wait for you at once." on={on} set={set} />
);
