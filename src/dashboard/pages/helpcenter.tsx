import { useState } from 'react';
import type { Help } from '../../core/types.ts';
import { count, useDesk } from '../client.ts';
import { Button, Choice, Switch, Text, useDraft } from '../ui.tsx';
import { shrink } from './team.tsx';

const COLORS = ['#c6de41', '#3fb6c9', '#ff8a5c', '#1f3fd1', '#6b4fd8', '#0c6b4f', '#d23b5b', '#0b2328'];

/** The public pages made from articles. */
export const HelpPart = () => {
  const { state: s, call, act, go, base, openHelp } = useDesk();
  const saved: Help = s.settings.help ?? { on: false, title: s.settings.company ? `${s.settings.company} help center` : '', intro: 'How can we help?', color: '#c6de41', logo: '', door: s.groups[0]?.id ?? s.bots[0]?.id ?? '', base: '' };
  const { draft: d, set, changed } = useDraft(saved, JSON.stringify(saved));
  const [busy, setBusy] = useState(false);
  const open = s.articles.filter((a) => a.public && a.live).length;
  const mine = s.articles.filter((a) => a.live && !a.public && a.source !== 'imported').length;
  const save = async (next = d) => { setBusy(true); await act(() => call('PUT', 'help', { ...next, base }), next.on && !saved.on ? 'Your help center is public' : 'Saved'); setBusy(false); };
  const logo = (file?: File) => file && act(async () => set('logo')(await shrink(file)));
  return (
    <section className="form">
      <h2>Help center</h2>
      <p className="hint under-title">Your articles as public pages that people can search, share and find on Google. Your bot’s answers link to them.</p>
      <Switch label="Public help center" hint="Anyone with the address can read the articles you mark as public. The others stay between you and your bots." on={saved.on} set={(on) => void save({ ...d, on })} />
      {saved.on && <div className="helpat">
        <span><b>{base ? `${base}/help`.replace(/^https?:\/\//, '') : 'nouka.example/help'}</b><i>{open ? `${count(open, 'article')} can be read there` : 'No article is public yet'}</i></span>
        {openHelp ? <Button look="main" icon="eye" onClick={() => openHelp()}>Open it</Button> : <a className="btn main" href={`${base}/help`} target="_blank" rel="noopener noreferrer">Open it</a>}
      </div>}
      {mine > 0 && <div className="row"><Button onClick={() => act(() => call('POST', 'articles/public'), `${count(mine, 'article')} made public`)}>Make {mine === 1 ? 'the article' : `all ${mine} articles`} you wrote public</Button><Button look="quiet" onClick={() => go('knowledge')}>Pick them one by one</Button></div>}
      <Text label="Name" value={d.title} set={set('title')} max={80} />
      <Text label="Welcome line" hint="The large words on the first page." value={d.intro} set={set('intro')} max={200} />
      <fieldset className="choice"><legend>Colour</legend><div className="swatches">{COLORS.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={c} aria-pressed={d.color === c} onClick={() => set('color')(c)} />)}<label className="anycolor" style={{ background: COLORS.includes(d.color) ? undefined : d.color }}><input type="color" value={d.color} aria-label="Another colour" onChange={(e) => set('color')(e.target.value)} /></label></div></fieldset>
      <div className="row"><b>Logo</b>{d.logo && <img className="helplogo" src={d.logo} alt="" />}<label className="btn plain">{d.logo ? 'Change' : 'Add a picture'}<input type="file" accept="image/*" hidden onChange={(e) => { void logo(e.target.files?.[0]); e.target.value = ''; }} /></label>{d.logo && <Button look="quiet" onClick={() => set('logo')('')}>Remove</Button>}</div>
      <Choice label="Chat on these pages" value={d.door} set={set('door')} options={[...s.groups.map((g): [string, string] => [g.id, g.name]), ...s.bots.map((b): [string, string] => [b.id, b.name]), ['', 'No chat']]} />
      <div><Button look="main" disabled={!changed || busy} onClick={() => save()}>Save</Button></div>
    </section>
  );
};
