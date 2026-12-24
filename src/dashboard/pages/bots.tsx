import { useEffect, useRef } from 'react';
import { isPlan } from '../../core/connect.ts';
import { BOT_COLORS } from '../../core/seed.ts';
import type { Bot, Group } from '../../core/types.ts';
import { hasSkill } from '../../core/crew.ts';
import { ago, count, mainOf, useDesk } from '../client.ts';
import { Composer } from '../composer.tsx';
import { Bubble, Draft, Room, Said, ScriptLine, useTalk, Waiting, Yours } from '../feed.tsx';
import { useOwnTools } from '../quick.tsx';
import { Button, Choice, Delete, Empty, Face, Faces, Field, Icon, Switch, Text, useDraft } from '../ui.tsx';
import { Home } from './home.tsx';
import { ModelField } from './models.tsx';

const NEW_BOT: Bot = { id: 'new', name: '', role: '', instructions: '', color: BOT_COLORS[1], welcome: 'Hi! What can I help you with?', quickReplies: [], beyond: 'careful', guide: true, skillIds: [], createdAt: '', updatedAt: '' };

export const Bots = () => {
  const { state: s, id } = useDesk();
  const bot = s.bots.find((b) => b.id === id);
  const group = s.groups.find((g) => g.id === id);
  if (id === 'new') return <Fresh title="New bot"><BotEditor saved={NEW_BOT} /></Fresh>;
  if (bot && bot.id === s.mainId) return <Home />;
  if (!bot && !group) return <Empty title="This bot is not here any more">Pick another from the list.</Empty>;
  return <Channel key={id} bot={bot} group={group} />;
};

const Fresh = ({ title, children }: { title: string; children: React.ReactNode }) => {
  const { leave } = useDesk();
  return <div className="page fresh"><div className="top"><Button className="narrow" icon="back" look="quiet" aria-label="Back to your bots" onClick={leave} /><h1>{title}</h1></div>{children}</div>;
};

/** A bot, or a group from before 1.6, as a chat: what it did, what it needs, and a place to ask or teach it. */
const Channel = ({ bot, group }: { bot?: Bot; group?: Group }) => {
  const { state: s, go, tryBot } = useDesk();
  const door = (group ?? bot)!;
  const members = group ? group.memberIds.map((m) => s.bots.find((b) => b.id === m)!).filter(Boolean) : [bot!];
  const { own, saying, mode, setMode, question, setQuestion, send, teach, unsure, clear } = useTalk(door.id);
  const end = useRef<HTMLDivElement>(null);
  const { commands } = useOwnTools(door.id, (m) => { setMode(m); setQuestion(''); }, { ...(own.length && { clear: () => void clear() }), tryIt: () => tryBot(door.id) });
  useEffect(() => { if (own.length || saying) void end.current?.scrollIntoView({ block: 'end' }); }, [own.length, saying]);

  const visits = s.conversations.filter((c) => (group ? c.door === group.id : c.botId === bot!.id));
  const calm = visits.filter((c) => c.status !== 'waiting');
  const drafts = s.suggestions.filter((d) => members.some((m) => m.id === d.botId));
  const skills = bot ? s.skills.filter((k) => hasSkill(bot, k.id)).length : s.skills.length;
  const color = members[0]?.color;
  return (
    <Room picture={group ? <Faces bots={members} size={36} /> : <Face color={bot!.color} size={34} />} title={door.name} tag={group ? <span className="state">Group of {members.length}</span> : bot!.off && <span className="state">Resting</span>}
      tools={<Button className="wide" icon="eye" onClick={() => tryBot(door.id)}>View as a visitor</Button>}
      side={group ? <OldGroup key={group.id} g={group} /> : <BotEditor key={bot!.id} saved={bot!} />}
      foot={<Composer label={mode === 'teach' ? (question ? `The answer to “${question}”` : `Teach ${door.name} something`) : `Ask ${door.name} what a visitor would`}
        before={<div className="mode" role="group" aria-label="What to do with your message">{(['ask', 'teach'] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setQuestion(''); }}>{m === 'ask' ? 'Ask' : 'Teach'}</button>)}</div>}
        hint={mode === 'teach' ? 'It goes into your knowledge base, so every bot knows it.' : 'Only you see this. Type / for quick commands.'} send={send} keep={door.id} commands={commands} most={mode === 'teach' ? 60000 : 2000} />}>
      <div className="intro">
        {group ? <Faces bots={members} size={104} /> : <Face color={bot!.color} size={84} />}
        <h2>{door.name}</h2>
        <p>{group ? `${members[0]?.name} greets visitors and passes each question to whoever knows it best: ${members.slice(1).map((m) => m.name).join(', ')}.` : bot!.role}</p>
        {bot && <p className="via">{bot.off ? `${mainOf(s)?.name} does not bring it in right now.` : `${mainOf(s)?.name} brings it in when a question is about its job.`}</p>}
        <div className="facts"><button type="button" onClick={() => go('knowledge')}><Icon name="knowledge" size={17} />{count(s.articles.filter((a) => a.live).length, 'article')}</button><button type="button" onClick={() => go('skills')}><Icon name="skills" size={17} />{count(skills, 'skill')}</button></div>
      </div>
      {!!calm.length && <Said wide bot={members[0]}>
        <p>{group ? 'We' : 'I'} talked with {count(calm.length, 'visitor')} lately.</p>
        <div className="slips">{calm.slice(0, 4).map((c) => <button key={c.id} type="button" className="slip" onClick={() => go('inbox', c.id)}><strong>{c.visitor}</strong><span>{c.last}</span><time>{ago(c.updatedAt)}</time></button>)}</div>
      </Said>}
      {visits.filter((c) => c.status === 'waiting').map((c) => <Waiting key={c.id} c={c} />)}
      {drafts.map((d) => <Draft key={d.id} s={d} />)}
      {!!own.length && <p className="note">Between you and {door.name} <button type="button" className="link" onClick={clear}>Clear</button></p>}
      {own.map((m) => <Bubble key={m.id} m={m} bots={s.bots} mine />)}
      {unsure && !saying && <div className="row under"><Button look="main" onClick={() => { teach(unsure); document.getElementById('say')?.focus(); }}>Teach the answer</Button></div>}
      {saying && <><Yours color={color}>{saying}</Yours><div className="thinking" role="status"><Face color={color ?? '#c6de41'} size={30} />Looking</div></>}
      <div ref={end} />
    </Room>
  );
};

/** Which people get the tickets. */
const TeamField = ({ value, set, hint }: { value: string; set: (id: string) => void; hint: string }) => {
  const { state: s } = useDesk();
  return s.teams.length ? <Field label="Tickets go to" hint={hint}>{(id) => <select id={id} value={value} onChange={(e) => set(e.target.value)}><option value="">Everyone</option>{s.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}</Field> : null;
};

const SaveBar = ({ save, ok, isNew }: { save: () => void; ok: boolean; isNew: boolean }) => (
  <div className={`savebar ${ok || isNew ? 'on' : ''}`}><Button look="main" disabled={!ok} onClick={save}>{isNew ? 'Create' : 'Save changes'}</Button></div>
);

export const BotEditor = ({ saved }: { saved: Bot }) => {
  const { state: s, call, act, go } = useDesk();
  const { draft: d, set, setDraft, changed } = useDraft(saved, saved.id + saved.updatedAt);
  const isNew = saved.id === 'new';
  const main = saved.id === s.mainId;
  const lead = mainOf(s);
  const save = async () => {
    const b = await act(() => call(isNew ? 'POST' : 'PUT', isNew ? 'bots' : `bots/${saved.id}`, { ...d, quickReplies: d.quickReplies.filter((q) => q.trim()) }), 'Saved');
    if (b && isNew) go('bots', b.id);
  };
  const picks = !!d.picks || !!d.skillIds.length;
  const toggle = (id: string) => setDraft((x) => ({ ...x, picks: true, skillIds: x.skillIds.includes(id) ? x.skillIds.filter((k) => k !== id) : [...x.skillIds, id] }));
  return (
      <div className="form">
          <Text label="Name" hint={main ? 'Visitors see it at the top of the chat.' : undefined} value={d.name} set={set('name')} max={40} />
          <fieldset className="choice"><legend>Colour</legend><p className="hint">Its face and its cursor wear this. The chat itself wears your brand’s colour.</p>
            <div className="colors">{[...new Set([...BOT_COLORS, saved.color])].map((c) => <button key={c} type="button" aria-pressed={d.color === c} aria-label={`Colour ${c}`} onClick={() => set('color')(c)}><Face color={c} size={44} /></button>)}
              <label className="any" title="Any colour"><input type="color" id="color" value={d.color} onChange={(e) => set('color')(e.target.value)} aria-label="Any colour" /></label></div></fieldset>
          <Text label="What it is for" hint={main ? 'One line.' : `One line. ${lead?.name ?? 'The main bot'} goes by it when it brings a bot in.`} value={d.role} set={set('role')} rows={2} max={200} />
          <Text label="How it works" hint="Tone, rules and things it should always or never do." value={d.instructions} set={set('instructions')} rows={4} max={6000} />
          {main && <><Text label="Welcome message" value={d.welcome} set={set('welcome')} rows={2} max={400} />
            <Text label="Quick questions" hint="Up to six, one on each line." value={d.quickReplies.join('\n')} set={(v) => set('quickReplies')(v.split('\n').slice(0, 6))} rows={3} /></>}
          <fieldset className="choice"><legend>Skills</legend><p className="hint">{picks ? 'Only the ones you tick here. New skills stay out until you add them.' : 'All of them, new ones too.'}</p>
            <div><button type="button" aria-pressed={!picks} onClick={() => setDraft((x) => ({ ...x, picks: false, skillIds: [] }))}>Every skill</button><button type="button" aria-pressed={picks} onClick={() => !picks && setDraft((x) => ({ ...x, picks: true, skillIds: s.skills.map((k) => k.id) }))}>Pick them</button></div>
            {picks && !!s.skills.length && <div className="ticks">{s.skills.map((k) => { const on = d.skillIds.includes(k.id); return <button key={k.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(k.id)}><i>{on && <Icon name="check" size={16} />}</i>{k.name}</button>; })}</div>}
            {!isNew && <Button className="under" icon="plus" onClick={() => go('skills', `new-${saved.id}`)}>New skill for {saved.name}</Button>}</fieldset>
          <Choice label="When the knowledge base has no answer" value={d.beyond} set={set('beyond')} options={[['careful', 'Try to solve it, then suggest an article'], ['never', 'Say so and offer a person']]} />
          <Switch label="Show visitors around" hint="Points at things on the page with its own cursor and leaves comments. It never presses anything." on={d.guide} set={set('guide')} />
          {(s.settings.models.connections.some((c) => !isPlan(c.kind)) || d.model) && <ModelField label="AI model" hint="Give a bot with hard questions a stronger one, or a simple bot a cheaper one." none="The same as the others" value={d.model} set={set('model')} />}
          <TeamField value={d.teamId ?? ''} set={set('teamId')} hint={main ? 'The people who answer when nobody else’s team fits.' : 'The people who answer when someone asks this bot for a person.'} />
          {!main && <Switch label={`${lead?.name ?? 'The main bot'} can bring it in`} hint="Switched off, it rests: no visitor meets it, and nothing about it is lost." on={!d.off} set={(on) => set('off')(!on)} />}
          {main && <section><h3>On your website</h3><p className="hint">One line of script opens this bot, and every other bot through it.</p><div className="row"><Button icon="copy" onClick={() => go('setup', 'chat')}>Get the line</Button></div></section>}
          {!main && !isNew && <section><h3>Main bot</h3><p className="hint">{lead?.name} opens every chat now. {saved.name} can do that in its place, and {lead?.name} stays on the team.</p><div className="row"><Button onClick={() => act(() => call('PUT', 'main', { id: saved.id }), `${saved.name} opens every chat now`).then((r) => r && go('home'))}>Make it the main bot</Button></div></section>}
          {!main && !isNew && <Delete what="bot" run={() => act(() => call('DELETE', `bots/${saved.id}`), 'Deleted').then((r) => r && go('home'))} />}
        <SaveBar save={save} ok={changed && !!d.name.trim() && !!d.role.trim()} isNew={isNew} />
      </div>
  );
};

/** A group from before 1.6. Its script still works, but one script opens every bot now. */
const OldGroup = ({ g }: { g: Group }) => {
  const { state: s, call, act, go } = useDesk();
  return (
    <div className="form">
      <section>
        <h3>Groups are not needed any more</h3>
        <p className="hint">{mainOf(s)?.name} opens every chat now, and brings in any of your bots by itself. This group stays for a website that still has its script. Once that website has the new line, you can delete the group.</p>
        <div className="row"><Button look="main" onClick={() => go('setup', 'chat')}>Get the new line</Button></div>
      </section>
      <section className="install"><h3>The script it answers to</h3><ScriptLine door={g.id} /></section>
      <Delete what="group" run={() => act(() => call('DELETE', `groups/${g.id}`), 'Deleted').then(() => go('home'))} />
    </div>
  );
};
