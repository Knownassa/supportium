import { useEffect, useRef, useState } from 'react';
import { isPlan } from '../../core/connect.ts';
import { BOT_COLORS } from '../../core/seed.ts';
import type { Bot, Group, Message } from '../../core/types.ts';
import { ago, count, useDesk } from '../client.ts';
import { Composer } from '../composer.tsx';
import { Bubble, Draft, Room, Said, Waiting, Yours } from '../feed.tsx';
import { Button, Choice, Delete, Empty, Face, Faces, Icon, Switch, Text, useDraft } from '../ui.tsx';
import { ModelField } from './models.tsx';

const NEW_BOT: Bot = { id: 'new', name: '', role: '', instructions: '', color: BOT_COLORS[1], welcome: 'Hi! What can I help you with?', quickReplies: [], beyond: 'careful', guide: true, skillIds: [], createdAt: '', updatedAt: '' };
const NEW_GROUP: Group = { id: 'new-group', name: '', leadId: '', memberIds: [], createdAt: '', updatedAt: '' };

export const Bots = () => {
  const { state: s, id } = useDesk();
  const bot = s.bots.find((b) => b.id === id);
  const group = s.groups.find((g) => g.id === id);
  if (id === 'new') return <Fresh title="New bot"><BotEditor saved={NEW_BOT} /></Fresh>;
  if (id === 'new-group') return <Fresh title="New group"><GroupEditor saved={NEW_GROUP} /></Fresh>;
  if (!bot && !group) return <Empty title="This bot is not here any more">Pick another from the list.</Empty>;
  return <Channel key={id} bot={bot} group={group} />;
};

const Fresh = ({ title, children }: { title: string; children: React.ReactNode }) => {
  const { leave } = useDesk();
  return <div className="page fresh"><div className="top"><Button className="narrow" icon="back" look="quiet" aria-label="Back to your bots" onClick={leave} /><h1>{title}</h1></div>{children}</div>;
};

/** A bot or a group as a chat: what it did, what it needs, and a place to ask or teach it. */
const Channel = ({ bot, group }: { bot?: Bot; group?: Group }) => {
  const { state: s, call, act, go, tryBot } = useDesk();
  const door = (group ?? bot)!;
  const members = group ? group.memberIds.map((m) => s.bots.find((b) => b.id === m)!).filter(Boolean) : [bot!];
  const [own, setOwn] = useState<Message[]>([]);
  const [saying, setSaying] = useState('');
  const [mode, setMode] = useState<'ask' | 'teach'>('ask');
  const [question, setQuestion] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let off = false;
    call('GET', `desk/${door.id}`).then((r) => !off && setOwn(r.messages)).catch(() => {});
    return () => { off = true; };
  }, [call, door.id]);
  useEffect(() => { if (own.length || saying) void end.current?.scrollIntoView({ block: 'end' }); }, [own.length, saying]);

  const visits = s.conversations.filter((c) => (group ? c.door === group.id : c.botId === bot!.id));
  const calm = visits.filter((c) => c.status !== 'waiting');
  const drafts = s.suggestions.filter((d) => members.some((m) => m.id === d.botId));
  const send = async (text: string) => {
    setSaying(text);
    const r = await act(() => call('POST', `desk/${door.id}/${mode}`, { text, ...(mode === 'teach' && { question }) }));
    setSaying('');
    if (!r) return false;
    setOwn(r.messages);
    setQuestion('');
    if (mode === 'teach') setMode('ask');
    return true;
  };
  const teach = (q: string) => { setMode('teach'); setQuestion(q); document.getElementById('say')?.focus(); };
  const last = own.at(-1);
  const unsure = last?.from === 'bot' && last.basis === 'none' ? own.findLast((m) => m.from === 'visitor')?.text.slice(0, 160) : '';
  const skills = bot?.skillIds.length ? bot.skillIds.length : s.skills.length;
  const color = members[0]?.color;
  return (
    <Room picture={group ? <Faces bots={members} size={36} /> : <Face color={bot!.color} size={34} />} title={door.name} tag={group && <span className="state">Group of {members.length}</span>}
      tools={<Button className="wide" icon="eye" onClick={() => tryBot(door.id)}>View as a visitor</Button>}
      side={group ? <GroupEditor key={group.id} saved={group} /> : <BotEditor key={bot!.id} saved={bot!} />}
      foot={<Composer label={mode === 'teach' ? (question ? `The answer to “${question}”` : `Teach ${door.name} something`) : `Ask ${door.name} what a visitor would`}
        before={<div className="mode" role="group" aria-label="What to do with your message">{(['ask', 'teach'] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setQuestion(''); }}>{m === 'ask' ? 'Ask' : 'Teach'}</button>)}</div>}
        hint={mode === 'teach' ? 'It goes into your knowledge base, so every bot knows it.' : 'Only you see this. It stays out of your visitors and reports.'} send={send} />}>
      <div className="intro">
        {group ? <Faces bots={members} size={104} /> : <Face color={bot!.color} size={84} />}
        <h2>{door.name}</h2>
        <p>{group ? `${members[0]?.name} greets visitors and passes each question to whoever knows it best: ${members.slice(1).map((m) => m.name).join(', ')}.` : bot!.role}</p>
        <div className="facts"><button type="button" onClick={() => go('knowledge')}><Icon name="knowledge" size={17} />{count(s.articles.filter((a) => a.live).length, 'article')}</button><button type="button" onClick={() => go('skills')}><Icon name="skills" size={17} />{count(skills, 'skill')}</button></div>
      </div>
      {!!calm.length && <Said wide bot={members[0]}>
        <p>{group ? 'We' : 'I'} talked with {count(calm.length, 'visitor')} lately.</p>
        <div className="slips">{calm.slice(0, 4).map((c) => <button key={c.id} type="button" className="slip" onClick={() => go('inbox', c.id)}><strong>{c.visitor}</strong><span>{c.last}</span><time>{ago(c.updatedAt)}</time></button>)}</div>
      </Said>}
      {visits.filter((c) => c.status === 'waiting').map((c) => <Waiting key={c.id} c={c} />)}
      {drafts.map((d) => <Draft key={d.id} s={d} />)}
      {!!own.length && <p className="note">Between you and {door.name} <button type="button" className="link" onClick={() => act(() => call('DELETE', `desk/${door.id}`)).then((r) => r && setOwn([]))}>Clear</button></p>}
      {own.map((m) => <Bubble key={m.id} m={m} bots={s.bots} mine />)}
      {unsure && !saying && <div className="row under"><Button look="main" onClick={() => teach(unsure)}>Teach the answer</Button></div>}
      {saying && <><Yours color={color}>{saying}</Yours><div className="thinking" role="status"><Face color={color ?? '#c6de41'} size={30} />Looking</div></>}
      <div ref={end} />
    </Room>
  );
};

const SaveBar = ({ save, ok, isNew }: { save: () => void; ok: boolean; isNew: boolean }) => (
  <div className={`savebar ${ok || isNew ? 'on' : ''}`}><Button look="main" disabled={!ok} onClick={save}>{isNew ? 'Create' : 'Save changes'}</Button></div>
);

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
      <div className="form">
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
          {(s.settings.models.connections.some((c) => !isPlan(c.kind)) || d.model) && <ModelField label="AI model" hint="Give a bot with hard questions a stronger one, or a simple bot a cheaper one." none="The same as the others" value={d.model} set={set('model')} />}
          {!!s.skills.length && <fieldset className="choice"><legend>Skills</legend><p className="hint">{all ? 'It can use all of them, new ones too.' : `It can use ${d.skillIds.length}.`}</p>
            <div className="ticks">{s.skills.map((k) => { const on = all || d.skillIds.includes(k.id); return <button key={k.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(k.id)}><i>{on && <Icon name="check" size={16} />}</i>{k.name}</button>; })}</div></fieldset>}
          {!isNew && <Install door={saved.id} />}
          {!isNew && <Delete what="bot" run={() => act(() => call('DELETE', `bots/${saved.id}`), 'Deleted').then((r) => r && go('home'))} />}
        <SaveBar save={save} ok={changed && !!d.name.trim() && !!d.role.trim()} isNew={isNew} />
      </div>
  );
};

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
        {!isNew && <Delete what="group" run={() => act(() => call('DELETE', `groups/${saved.id}`), 'Deleted').then(() => go('home'))} />}
        <SaveBar save={save} ok={changed && !!d.name.trim() && d.memberIds.length > 1} isNew={isNew} />
      </div>
  );
};
