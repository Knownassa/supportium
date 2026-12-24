import { useEffect, useState } from 'react';
import { initials, inkOn } from '../../core/face.ts';
import type { Person, Team } from '../../core/types.ts';
import { DOCS, oldGroups, useDesk } from '../client.ts';
import { Avatar, Button, Delete, Icon, Switch, Text } from '../ui.tsx';

/** A picture as a small square, so that it loads at once in every chat. */
export const shrink = async (file: File) => {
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
  const [position, setPosition] = useState(me.position ?? '');
  const dirty = name.trim() !== me.name || position.trim() !== (me.position ?? '');
  const save = (body: Partial<Person>) => act(() => call('PUT', 'me', body), 'Saved');
  const pick = (file?: File) => file && act(async () => {
    const photo = await shrink(file).catch(() => { throw new Error('That picture could not be opened. Try a JPG or a PNG.'); });
    return call('PUT', 'me', { photo });
  }, 'Saved');
  return (
    <section className="form">
      <h2>How visitors see you</h2>
      <p className="hint under-title">When you join a chat, its logo turns into you: your picture, your name and what you do.</p>
      <div className="mine">
        <span className="turning" key={me.photo || me.color}><Avatar p={{ ...me, name }} size={76} /></span>
        <div className="stack">
          <Text label="Name" value={name} set={setName} max={40} />
          <Text label="Position" value={position} set={setPosition} max={60} placeholder="Customer care" />
          <div className="row">
            {dirty && <Button look="main" disabled={!name.trim()} onClick={() => save({ name, position })}>Save</Button>}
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
  const [f, setF] = useState({ name: '', email: '', position: '' });
  const [change, setChange] = useState('');
  const [link, setLink] = useState<{ id: string; name: string; at: string; mailed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const show = (r: { person: Person; code: string; mailed?: boolean } | null) => {
    if (!r) return;
    setCopied(false);
    setLink(r.code ? { id: r.person.id, name: r.person.name, at: joinAt(r.code), mailed: !!r.mailed } : null);
  };
  const add = async () => {
    const r = await act(() => call('POST', 'team', { ...f, link: joinAt('{code}') }), `${f.name.trim()} is on the team`);
    if (!r) return;
    setF({ name: '', email: '', position: '' });
    setOpen(false);
    show(r);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link!.at); setCopied(true); } catch { /* the link stays selectable */ }
  };
  return (
    <section className="form" id="teammates">
      <h2>People</h2>
      <p className="hint under-title">Teammates log in with their own email. They see visitors and answer them, and nothing else.</p>
      <ul className="people">{state.people.map((p) => change === p.id ? <li key={p.id} className="open"><PersonForm p={p} done={() => setChange('')} /></li> : (
        <li key={p.id}>
          <Avatar p={p} size={44} />
          <span><b>{p.name}{p.id === state.me.id && ' (you)'}</b>{p.position && <i className="does">{p.position}</i>}<i>{p.invited ? 'Has not opened the link yet' : [ROLE[p.role], p.email].filter(Boolean).join(', ')}</i>{state.teams.some((t) => t.memberIds.includes(p.id)) && <i className="inteams">{state.teams.filter((t) => t.memberIds.includes(p.id)).map((t) => <em key={t.id} style={{ '--c': t.color } as React.CSSProperties}>{t.name}</em>)}</i>}</span>
          <Button look="quiet" onClick={() => setChange(p.id)}>Change</Button>
          {p.role === 'agent' && <Button look="quiet" onClick={() => act(() => call('POST', `team/${p.id}/link`, { link: joinAt('{code}') })).then(show)}>{p.invited ? 'New link' : 'New password'}</Button>}
          {p.role !== 'owner' && <Delete what="" word="Remove" run={() => act(() => call('DELETE', `team/${p.id}`), `${p.name} cannot log in any more`).then(() => link?.id === p.id && setLink(null))} />}
        </li>
      ))}</ul>
      {link && <div className="invite" role="status"><p>{link.mailed ? `${link.name} has it by email. This is the same link, in case the mail does not arrive.` : `Send this link to ${link.name}.`} It works once, for a week.</p><pre tabIndex={0}>{link.at}</pre><div className="row"><Button look="main" icon={copied ? 'check' : 'copy'} onClick={copy}>{copied ? 'Copied' : 'Copy link'}</Button><Button look="quiet" onClick={() => setLink(null)}>Done</Button></div></div>}
      {open ? <form className="connect" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Text label="Name" hint="Visitors see it." value={f.name} set={(name) => setF({ ...f, name })} max={40} />
        <Text label="Position" hint="Visitors see it under the name." value={f.position} set={(position) => setF({ ...f, position })} max={60} placeholder="Customer care" />
        <Text label="Email" type="email" hint={state.settings.mail ? 'They log in with it, and get their link there.' : 'They log in with it. You get a link to send them.'} value={f.email} set={(email) => setF({ ...f, email })} max={200} />
        <div className="row"><Button look="main" type="submit" disabled={!f.name.trim() || !f.email.trim()}>Add</Button><Button look="quiet" onClick={() => setOpen(false)}>Cancel</Button></div>
      </form> : <div><Button icon="plus" onClick={() => setOpen(true)}>Add a teammate</Button></div>}
    </section>
  );
};

/** Someone's name and what they do, as visitors read it. */
const PersonForm = ({ p, done }: { p: Person; done: () => void }) => {
  const { call, act } = useDesk();
  const [f, setF] = useState({ name: p.name, position: p.position ?? '' });
  return (
    <form className="connect" onSubmit={(e) => { e.preventDefault(); void act(() => call('PUT', `team/${p.id}`, f), 'Saved').then((r) => r && done()); }}>
      <Text label="Name" value={f.name} set={(name) => setF({ ...f, name })} max={40} />
      <Text label="Position" hint="Visitors see it under the name." value={f.position} set={(position) => setF({ ...f, position })} max={60} placeholder="Customer care" />
      <div className="row"><Button look="main" type="submit" disabled={!f.name.trim()}>Save</Button><Button look="quiet" onClick={done}>Cancel</Button></div>
    </form>
  );
};

const COLORS = ['#c6de41', '#3fb6c9', '#ff8a5c', '#8fa8ff', '#f2c14e', '#7fd1ae', '#e58fc0'];

/** Groups of people, so that the right ones get a ticket. */
export const TeamsPart = () => {
  const { state: s, call, act, go } = useDesk();
  const [open, setOpen] = useState('');
  const doors = (id: string) => [...oldGroups(s), ...s.bots].filter((b) => b.teamId === id).map((b) => b.name);
  return (
    <section className="form">
      <h2>Teams</h2>
      <p className="hint under-title">A team gets the tickets of its bots, and only its people see them. Someone in no team sees every ticket, and so do you.</p>
      {!!s.teams.length && <ul className="people">{s.teams.map((t) => open === t.id ? <li key={t.id} className="open"><TeamForm saved={t} done={() => setOpen('')} /></li> : (
        <li key={t.id}>
          <TeamMark t={t} />
          <span><b>{t.name}</b><i>{[t.memberIds.map((id) => s.people.find((p) => p.id === id)?.name.split(' ')[0]).filter(Boolean).join(', ') || 'Nobody yet', t.slack && `#${t.slack.name}`].filter(Boolean).join(', ')}</i><i>{doors(t.id).length ? `Tickets from ${doors(t.id).join(', ')}` : 'No bot sends tickets here yet'}</i></span>
          <Button look="quiet" onClick={() => setOpen(t.id)}>Change</Button>
          <Delete what="" word="Remove" run={() => act(() => call('DELETE', `teams/${t.id}`), `${t.name} is gone. Its tickets go to everyone`)} />
        </li>))}</ul>}
      {open === 'new' ? <TeamForm done={() => setOpen('')} /> : <div className="row"><Button icon="plus" onClick={() => setOpen('new')}>Add a team</Button>{s.people.length < 2 && <Button look="quiet" onClick={() => go('setup', 'people')}>Add people first</Button>}</div>}
      {!!s.teams.length && <p className="hint">Pick the team of a bot on the bot’s own page. You can also move one ticket to another team, beside its chat.</p>}
    </section>
  );
};

export const TeamMark = ({ t, size = 44 }: { t: Pick<Team, 'name' | 'color'>; size?: number }) => <span className="teammark" style={{ width: size, height: size, fontSize: size * 0.4, background: t.color, color: inkOn(t.color) }} aria-hidden="true">{initials(t.name)}</span>;

const TeamForm = ({ saved, done }: { saved?: Team; done: () => void }) => {
  const { state: s, call, act } = useDesk();
  const [f, setF] = useState({ name: saved?.name ?? '', color: saved?.color ?? COLORS[s.teams.length % COLORS.length], memberIds: saved?.memberIds ?? [], channel: saved?.slack?.name ?? '' });
  const doors = [...oldGroups(s), ...s.bots];
  const [from, setFrom] = useState(() => doors.filter((b) => saved && b.teamId === saved.id).map((b) => b.id));
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const save = () => act(async () => {
    const t: Team = await call(saved ? 'PUT' : 'POST', saved ? `teams/${saved.id}` : 'teams', f);
    for (const d of doors) {
      const want = from.includes(d.id) ? t.id : d.teamId === t.id ? '' : (d.teamId ?? '');
      if (want !== (d.teamId ?? '')) await call('PUT', `${'memberIds' in d ? 'groups' : 'bots'}/${d.id}`, { teamId: want });
    }
    return t;
  }, saved ? 'Saved' : `${f.name.trim()} is ready`).then((r) => r && done());
  return (
    <form className="connect" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Text label="Name" value={f.name} set={(name) => setF({ ...f, name })} max={40} placeholder="Billing" />
      <fieldset className="choice"><legend>People</legend><div>{s.people.map((p) => <button key={p.id} type="button" className="withface" aria-pressed={f.memberIds.includes(p.id)} onClick={() => setF({ ...f, memberIds: flip(f.memberIds, p.id) })}><Avatar p={p} size={26} />{p.name}</button>)}</div></fieldset>
      <fieldset className="choice"><legend>Tickets from</legend><div>{doors.map((d) => <button key={d.id} type="button" aria-pressed={from.includes(d.id)} onClick={() => setFrom(flip(from, d.id))}>{d.name}</button>)}</div></fieldset>
      {s.settings.slack && <Text label="Slack channel" hint={`Empty means the usual one, #${s.settings.slack.name}. Invite the app to the channel first.`} value={f.channel} set={(channel) => setF({ ...f, channel })} placeholder="#billing" max={100} />}
      <div className="row"><Button look="main" type="submit" disabled={!f.name.trim()}>{saved ? 'Save' : 'Add the team'}</Button><Button look="quiet" onClick={done}>Cancel</Button></div>
    </form>
  );
};

/** Everything the Slack app needs, so that the owner only has to press Create. */
const manifest = (base: string) => ({
  display_information: { name: 'Supportium', description: 'Tickets from your website, answered in their threads', background_color: '#071c21' },
  features: { bot_user: { display_name: 'Supportium', always_online: true } },
  oauth_config: { scopes: { bot: ['chat:write', 'channels:history', 'groups:history', 'users:read', 'users:read.email'] } },
  settings: { event_subscriptions: { request_url: `${base}/api/slack/events`, bot_events: ['message.channels', 'message.groups'] }, org_deploy_enabled: false, socket_mode_enabled: false, token_rotation_enabled: false },
});

const HowSlack = () => (
  <ol className="slackhow">
    <li><b>One connection for everyone.</b> You connect your workspace once. Nobody else signs in.</li>
    <li><b>Each ticket is a thread.</b> It shows up in your channel, or in the channel of its team.</li>
    <li><b>Reply in the thread.</b> The visitor reads it in the chat, with the name and picture of whoever wrote it.</li>
  </ol>
);

export const SlackPart = () => {
  const { state, call, act, base, go } = useDesk();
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
  return (<>
    <section className="form" id="slackpart">
      <h2>Answer from Slack</h2>
      {!state.slack ? <><HowSlack /><p className="notice">Slack works once Supportium runs on your own server.</p></>
        : on ? <>
          <p className="notice good"><Icon name="check" />Tickets go to #{on.name}{on.team && ` in ${on.team}`}. Reply in a ticket’s thread, and the visitor reads it in the chat.</p>
          <div className="row">{!!state.people.length && <Button onClick={() => go('setup', 'teams')}>Give a team its own channel</Button>}<Button look="quiet" onClick={() => act(() => call('DELETE', 'slack'), 'Slack is disconnected')}>Disconnect Slack</Button></div>
        </> : !open ? <>
          <HowSlack />
          <div><Button look="main" onClick={() => setOpen(true)}>Connect Slack</Button></div>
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
    {on && <WhoIsWho />}
  </>);
};

/** Which Slack account belongs to whom. */
const WhoIsWho = () => {
  const { state, call, act } = useDesk();
  const [there, setThere] = useState<{ id: string; name: string }[] | null>(null);
  const [bad, setBad] = useState('');
  useEffect(() => { let off = false; call('GET', 'slack/people').then((r) => !off && setThere(r.people), (e) => !off && setBad((e as Error).message)); return () => { off = true; }; }, []);
  const mine = state.people.filter((p) => p.role !== 'slack');
  const others = state.people.filter((p) => p.role === 'slack');
  const link = (p: Person, slack: string) => act(() => call('PUT', `team/${p.id}`, { slack }), slack ? `${p.name} answers from Slack too` : 'Saved');
  return (
    <section className="form">
      <h2>Who is who in Slack</h2>
      <p className="hint under-title">People with the same email are matched for you. A linked person has one name and picture, here and in Slack.</p>
      {bad && <p className="hint warn">{bad} You may need to install the Slack app again, with the permission to see its people.</p>}
      <ul className="people">{mine.map((p) => (
        <li key={p.id}><Avatar p={p} size={44} /><span><b>{p.name}{p.id === state.me.id && ' (you)'}</b><i>{p.email}</i></span>
          <select aria-label={`${p.name} in Slack`} value={p.slack ?? ''} disabled={!there} onChange={(e) => link(p, e.target.value)}>
            <option value="">{there ? 'Not linked' : bad ? 'Unknown' : 'Looking'}</option>
            {p.slack && !there?.some((x) => x.id === p.slack) && <option value={p.slack}>Linked</option>}
            {there?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select></li>))}</ul>
      {!!others.length && <p className="hint">Also answered from Slack: {others.map((p) => p.name).join(', ')}.</p>}
      <Switch label="Only people on the team can answer" hint="Switched off, anyone in the channel can reply to a visitor." on={!!state.settings.slack?.only} set={(only) => act(() => call('PUT', 'slack/only', { only }), 'Saved')} />
    </section>
  );
};

export const AsksPart = ({ on, set }: { on: boolean; set: (v: boolean) => void }) => (
  <Switch label="Ask for a ticket first" hint="Before a person joins, the visitor fills in their name, email and what they need. Switched off, they wait for you at once." on={on} set={set} />
);
