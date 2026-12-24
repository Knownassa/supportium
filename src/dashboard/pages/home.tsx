import type { Basis } from '../../core/types.ts';
import { broken, count, useDesk } from '../client.ts';
import { Draft, Room, Said, Waiting } from '../feed.tsx';
import { Button, Face } from '../ui.tsx';
import { STEPS } from './start.tsx';

const SOURCES: [Basis | 'person', string][] = [
  ['knowledge', 'Your knowledge base'], ['skill', 'Your skills'], ['page', 'What was on the page'], ['general', 'General knowledge'], ['person', 'Your team'], ['none', 'No answer yet'],
];

/** Everything that needs the owner, told by the bots themselves. */
export const Home = () => {
  const { state: s, go, act, call, notice } = useDesk();
  const paths = broken(s);
  const waiting = s.conversations.filter((c) => c.status === 'waiting');
  const drafts = [...s.suggestions].sort((a, b) => b.confirmed - a.confirmed || b.asked - a.asked);
  const left = s.settings.onboarding && !s.settings.onboarding.hidden ? STEPS.filter((x) => !x.done(s)) : [];
  const need = waiting.length + drafts.length + paths.length;
  return (
    <Room picture={<Face color="#c6de41" size={34} />} title="Supportium" side={<Report />}>
      <div className="intro">
        <Face color="#c6de41" size={84} />
        <h2>{need ? `${count(need, 'thing')} ${need === 1 ? 'needs' : 'need'} you` : 'Nothing needs you right now'}</h2>
        {!need && <p>When a visitor asks for a person, or a bot solves something your knowledge base does not cover, it tells you here.</p>}
      </div>
      {notice && <Said>{notice}</Said>}
      {waiting.map((c) => <Waiting key={c.id} c={c} />)}
      {paths.map((l) => (
        <Said key={l.skill.id + l.target} wide>
          <p>{l.times} times I could not find <b>“{l.target}”</b> while I showed “{l.skill.name}”. Your website may have changed.</p>
          <div className="row"><Button look="main" onClick={() => go('skills', l.skill.id)}>Fix the path</Button><Button look="quiet" onClick={() => act(() => call('POST', `skills/${l.skill.id}/found`), 'Watching it again')}>It is still there</Button></div>
        </Said>
      ))}
      {drafts.map((d) => <Draft key={d.id} s={d} />)}
      {!!left.length && <Said wide>
        <p>{left.length === STEPS.length ? 'Let’s set things up.' : `${STEPS.length - left.length} of ${STEPS.length} steps are done.`} Still open: {left.map((x) => x.name.toLowerCase()).join(', ')}.</p>
        <div className="row"><Button look="main" onClick={() => act(() => call('PUT', 'onboarding', { step: STEPS.indexOf(left[0]), done: false }))}>Go on</Button><Button look="quiet" onClick={() => act(() => call('PUT', 'onboarding', { hidden: true }), 'You can start it again in Settings')}>Hide this</Button></div>
      </Said>}
      {!left.length && s.articles.length < 3 && <Said><p>Three short articles cover most questions. Want to write the first one?</p><div className="row"><Button look="main" onClick={() => go('knowledge', 'new')}>Write an article</Button></div></Said>}
    </Room>
  );
};

const Report = () => {
  const { state: s, go } = useDesk();
  const total = SOURCES.reduce((n, [k]) => n + s.report.by[k], 0);
  const most = Math.max(1, ...SOURCES.map(([k]) => s.report.by[k]));
  const covered = s.report.by.knowledge + s.report.by.skill;
  const { connections, main, desk } = s.settings.models;
  const plain = !main && !desk;
  const bad = connections.find((c) => s.trouble[c.id]);
  return (
    <div className="form">
      <section>
        <h3>Where answers came from</h3>
        {total ? <>
          <p className="lead"><b>{Math.round((covered / total) * 100)}%</b> from what you wrote, in {count(s.report.chats, 'chat')} over 30 days</p>
          <table className="bars"><tbody>{SOURCES.map(([k, label]) => (
            <tr key={k}><th scope="row">{label}</th><td><i style={{ width: `${(s.report.by[k] / most) * 100}%` }} className={k === 'none' ? 'gap' : ''} /></td><td>{s.report.by[k]}</td></tr>
          ))}</tbody></table>
        </> : <p className="hint">No chats yet. Pick a bot and ask it something.</p>}
      </section>
      <section>
        <h3>AI model</h3>
        <p className="hint">{plain ? 'None yet. Your bots quote articles, run skills and point at the page.' : `${s.aiToday} of ${s.settings.dailyLimit} AI replies used today.`}</p>
        {bad && <p className="hint warn">{bad.name}: {s.trouble[bad.id]}</p>}
        {(plain || bad) && <Button onClick={() => go('setup', 'models')}>{plain ? 'Connect a model' : 'Look at your models'}</Button>}
      </section>
    </div>
  );
};
