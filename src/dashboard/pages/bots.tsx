import { useState } from 'react';
import { inkOn } from '../../core/face.ts';
import { BOT_COLORS } from '../../core/seed.ts';
import type { Bot, Group } from '../../core/types.ts';
import { useDesk } from '../client.ts';
import { Button, Choice, Delete, Empty, Face, Faces, Icon, Switch, Text, useDraft } from '../ui.tsx';

const NEW_BOT: Bot = { id: 'new', name: '', role: '', instructions: '', color: BOT_COLORS[1], welcome: 'Hi! What can I help you with?', quickReplies: [], beyond: 'careful', guide: true, skillIds: [], createdAt: '', updatedAt: '' };
const NEW_GROUP: Group = { id: 'new-group', name: '', leadId: '', memberIds: [], createdAt: '', updatedAt: '' };

export const Bots = () => {
  const { state: s, go, id } = useDesk();
  const bot = id === 'new' ? NEW_BOT : s.bots.find((b) => b.id === id);
  const group = id === 'new-group' ? NEW_GROUP : s.groups.find((g) => g.id === id);
  const members = (g: Group) => g.memberIds.map((m) => s.bots.find((b) => b.id === m)!).filter(Boolean);
  return (
    <div className={`panes two ${bot || group ? 'picked' : ''}`}>
      <section className="list" aria-label="Bots and groups">
        <h1>Bots</h1>
        <div className="row tools"><Button look="main" icon="plus" onClick={() => go('bots', 'new')}>Bot</Button><Button icon="plus" disabled={s.bots.length < 2} onClick={() => go('bots', 'new-group')}>Group</Button></div>
        {s.groups.map((g) => (
          <button key={g.id} type="button" className="botrow" aria-current={g.id === id} onClick={() => go('bots', g.id)}>
            <Faces bots={members(g)} size={34} /><span><b>{g.name}</b><i>Group of {g.memberIds.length}, led by {s.bots.find((b) => b.id === g.leadId)?.name}</i></span>
          </button>
        ))}
        {s.bots.map((b) => (
          <button key={b.id} type="button" className="botrow" aria-current={b.id === id} onClick={() => go('bots', b.id)}>
            <Face color={b.color} size={44} /><span><b>{b.name}</b><i>{b.role}</i></span>
          </button>
        ))}
      </section>
      {bot ? <BotEditor key={bot.id} saved={bot} /> : group ? <GroupEditor key={group.id} saved={group} /> : (
        <section className="editor"><Empty title="One bot, or a team of them">A single bot can do everything. Make a group when jobs differ: its lead greets the visitor and passes the question to whoever knows it best.</Empty></section>
      )}
    </div>
  );
};

const Head = ({ title, door, save, ok }: { title: string; door?: string; save: () => void; ok: boolean }) => {
  const { go, tryBot } = useDesk();
  return (
    <div className="bar"><Button className="narrow" icon="back" look="quiet" aria-label="Back to all bots" onClick={() => go('bots')} /><h2>{title}</h2>
      {door && <Button onClick={() => tryBot(door)}>Try it</Button>}<Button look="main" disabled={!ok} onClick={save}>Save</Button></div>
  );
};

const Install = ({ door }: { door: string }) => {
  const { base, state, go } = useDesk();
  const [done, setDone] = useState(false);
  const code = `<script src="${base || 'https://your-server'}/widget.js" data-bot="${door}" defer></script>`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      // The code stays selectable.
    }
  };
  return (
    <section className="install">
      <h3>Add to your website</h3>
      <p className="hint">Paste this before the end of the body on every page.{base ? '' : ' The address becomes your own once Supportium runs on your server.'}</p>
      <pre tabIndex={0}>{code}</pre>
      <div className="row"><Button icon={done ? 'check' : 'copy'} onClick={copy}>{done ? 'Copied' : 'Copy'}</Button>
        {!state.settings.origins.length && <Button look="quiet" onClick={() => go('setup')}>Allow your website first</Button>}</div>
    </section>
  );
};

const BotEditor = ({ saved }: { saved: Bot }) => {
  const { state: s, call, act, go } = useDesk();
  const { draft: d, set, changed } = useDraft(saved, saved.id + saved.updatedAt);
  const isNew = saved.id === 'new';
  const save = async () => {
    const b = await act(() => call(isNew ? 'POST' : 'PUT', isNew ? 'bots' : `bots/${saved.id}`, { ...d, quickReplies: d.quickReplies.filter((q) => q.trim()) }), 'Saved');
    if (b && isNew) go('bots', b.id);
  };
  const all = !d.skillIds.length;
  const toggle = (id: string) => {
    const now = all ? s.skills.map((x) => x.id) : d.skillIds;
    const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    set('skillIds')(next.length === s.skills.length || !next.length ? [] : next);
  };
  return (
    <section className="editor">
      <Head title={isNew ? 'New bot' : saved.name} door={isNew ? undefined : saved.id} save={save} ok={changed && !!d.name.trim() && !!d.role.trim()} />
      <div className="form withpreview">
        <div>
          <Text label="Name" value={d.name} set={set('name')} max={40} />
          <fieldset className="choice"><legend>Colour</legend><p className="hint">Its face, its chat and its cursor wear this.</p>
            <div className="colors">{[...new Set([...BOT_COLORS, saved.color])].map((c) => <button key={c} type="button" aria-pressed={d.color === c} aria-label={`Colour ${c}`} onClick={() => set('color')(c)}><Face color={c} size={44} /></button>)}
              <label className="any" title="Any colour"><input type="color" id="color" value={d.color} onChange={(e) => set('color')(e.target.value)} aria-label="Any colour" /></label></div></fieldset>
          <Text label="What it is for" hint="One line. Groups use it to decide who answers." value={d.role} set={set('role')} rows={2} max={200} />
          <Text label="How it works" hint="Tone, rules and things it should always or never do." value={d.instructions} set={set('instructions')} rows={4} max={6000} />
          <Text label="Welcome message" value={d.welcome} set={set('welcome')} rows={2} max={400} />
          <Text label="Quick questions" hint="Up to six, one on each line." value={d.quickReplies.join('\n')} set={(v) => set('quickReplies')(v.split('\n').slice(0, 6))} rows={3} />
          <Choice label="When the knowledge base has no answer" value={d.beyond} set={set('beyond')} options={[['careful', 'Try to solve it, then suggest an article'], ['never', 'Say so and offer a person']]} />
          <Switch label="Show visitors around" hint="Points at things on the page with its own cursor and leaves comments. It never presses anything." on={d.guide} set={set('guide')} />
          {!!s.skills.length && <fieldset className="choice"><legend>Skills</legend><p className="hint">{all ? 'It can use all of them, new ones too.' : `It can use ${d.skillIds.length}.`}</p>
            <div className="ticks">{s.skills.map((k) => { const on = all || d.skillIds.includes(k.id); return <button key={k.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(k.id)}><i>{on && <Icon name="check" size={16} />}</i>{k.name}</button>; })}</div></fieldset>}
          {!isNew && <Install door={saved.id} />}
          {!isNew && <Delete what="bot" run={() => act(() => call('DELETE', `bots/${saved.id}`), 'Deleted').then((r) => r && go('bots'))} />}
        </div>
        <Preview bot={d} company={s.settings.company} />
      </div>
    </section>
  );
};

/** The chat as visitors will first see it, live while you type. */
const Preview = ({ bot, company }: { bot: Bot; company: string }) => (
  <div className="preview" aria-hidden="true" style={{ '--c': bot.color, '--on': inkOn(bot.color) } as React.CSSProperties}>
    <div className="ptop"><span className="pic"><Face color={bot.color} size={32} /></span><div><b>{bot.name || 'Your bot'}</b><span>{company || 'Online'}</span></div></div>
    <div className="psheet">
      <div className="pmsg"><span className="pic small"><Face color={bot.color} size={24} /></span><p>{bot.welcome || 'Hi!'}</p></div>
      <div className="pquick">{bot.quickReplies.filter((q) => q.trim()).map((q, i) => <span key={i}>{q}</span>)}</div>
      <div className="pbar"><span>Ask a question</span><i><Icon name="send" size={18} /></i></div>
    </div>
  </div>
);

const GroupEditor = ({ saved }: { saved: Group }) => {
  const { state: s, call, act, go } = useDesk();
  const { draft: d, set, setDraft, changed } = useDraft(saved, saved.id + saved.updatedAt);
  const isNew = saved.id === 'new-group';
  const save = async () => {
    const g = await act(() => call(isNew ? 'POST' : 'PUT', isNew ? 'groups' : `groups/${saved.id}`, d), 'Saved');
    if (g && isNew) go('bots', g.id);
  };
  const toggle = (id: string) =>
    setDraft((x) => {
      const memberIds = x.memberIds.includes(id) ? x.memberIds.filter((m) => m !== id) : [...x.memberIds, id];
      return { ...x, memberIds, leadId: memberIds.includes(x.leadId) ? x.leadId : (memberIds[0] ?? '') };
    });
  return (
    <section className="editor">
      <Head title={isNew ? 'New group' : saved.name} door={isNew ? undefined : saved.id} save={save} ok={changed && !!d.name.trim() && d.memberIds.length > 1} />
      <div className="form">
        <Text label="Name" hint="Visitors see this at the top of the chat." value={d.name} set={set('name')} max={40} />
        <fieldset className="choice"><legend>Who is in it</legend><p className="hint">Pick at least two. The lead greets everyone and passes questions on.</p>
          <div className="members">{s.bots.map((b) => {
            const on = d.memberIds.includes(b.id);
            const lead = d.leadId === b.id;
            return (
              <div key={b.id} className={on ? 'on' : ''}>
                <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(b.id)}><Face color={b.color} size={44} /><span><b>{b.name}</b><i>{b.role}</i></span></button>
                {on && <button type="button" className="lead" aria-pressed={lead} onClick={() => set('leadId')(b.id)}>{lead ? 'Lead' : 'Make lead'}</button>}
              </div>
            );
          })}</div></fieldset>
        {!isNew && <Install door={saved.id} />}
        {!isNew && <Delete what="group" run={() => act(() => call('DELETE', `groups/${saved.id}`), 'Deleted').then(() => go('bots'))} />}
      </div>
    </section>
  );
};
