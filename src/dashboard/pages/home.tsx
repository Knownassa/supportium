import type { Basis } from '../../core/types.ts';
import { count, useDesk, ago } from '../client.ts';
import { Button, Face, Faces, Icon } from '../ui.tsx';
import { Draft } from './learning.tsx';

const SOURCES: [Basis | 'person', string][] = [
  ['knowledge', 'Your knowledge base'], ['skill', 'Your skills'], ['page', 'What was on the page'], ['general', 'General knowledge'], ['person', 'Your team'], ['none', 'No answer yet'],
];

export const Home = () => {
  const { state: s, go, tryBot } = useDesk();
  const waiting = s.conversations.filter((c) => c.status === 'waiting');
  const drafts = [...s.suggestions].sort((a, b) => b.confirmed - a.confirmed || b.asked - a.asked);
  const need = waiting.length + drafts.length;
  const total = SOURCES.reduce((n, [k]) => n + s.report.by[k], 0);
  const most = Math.max(1, ...SOURCES.map(([k]) => s.report.by[k]));
  const covered = s.report.by.knowledge + s.report.by.skill;
  const door = s.groups[0] ?? s.bots[0];
  const team = s.groups[0] ? s.groups[0].memberIds.map((id) => s.bots.find((b) => b.id === id)!).filter(Boolean) : s.bots.slice(0, 1);
  return (
    <div className="page home">
      <h1>{need ? `${count(need, 'thing')} ${need === 1 ? 'needs' : 'need'} you` : 'Nothing needs you right now'}</h1>
      <div className="split">
        <div className="stack">
          {waiting.map((c) => (
            <button key={c.id} type="button" className="ask" onClick={() => go('inbox', c.id)}>
              <Face color={s.bots.find((b) => b.id === c.botId)?.color ?? '#c6de41'} size={44} />
              <span><b>{c.visitor} is waiting for a person</b><i>{c.last}</i></span><time>{ago(c.updatedAt)}</time>
            </button>
          ))}
          {drafts.slice(0, 2).map((d) => <Draft key={d.id} s={d} />)}
          {drafts.length > 2 && <Button onClick={() => go('learning')}>See all {drafts.length} drafts</Button>}
          {!need && <p className="calm">When a visitor asks for a person, or a bot solves something your knowledge base does not cover, it shows up here.</p>}
        </div>
        <div className="stack">
          <section className="stage">
            <Faces bots={team} size={60} />
            <h2>{door.name}</h2>
            <p>{s.settings.provider.kind === 'none' ? 'Working without an AI model: it quotes your articles, runs your skills and points at the page.' : `${s.aiToday} of ${s.settings.dailyLimit} AI replies used today.`}</p>
            <div className="row"><Button look="main" onClick={() => tryBot(door.id)}>Try it</Button>{s.settings.provider.kind === 'none' && <Button className="onstage" onClick={() => go('setup')}>Connect a model</Button>}</div>
          </section>
          <section>
            <h2>Where answers came from</h2>
            {total ? <>
              <p className="lead"><b>{Math.round((covered / total) * 100)}%</b> came from what you wrote, in {count(s.report.chats, 'chat')} over 30 days.</p>
              <table className="bars"><tbody>{SOURCES.map(([k, label]) => (
                <tr key={k}><th scope="row">{label}</th><td><i style={{ width: `${(s.report.by[k] / most) * 100}%` }} className={k === 'none' ? 'gap' : ''} /></td><td>{s.report.by[k]}</td></tr>
              ))}</tbody></table>
            </> : <p className="calm">No chats yet. Press Try it and ask something.</p>}
          </section>
          {s.articles.length < 3 && <button type="button" className="ask" onClick={() => go('knowledge')}><Icon name="knowledge" /><span><b>Write your first articles</b><i>Three short ones cover most questions.</i></span></button>}
        </div>
      </div>
    </div>
  );
};
