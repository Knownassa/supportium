import { useEffect, useState } from 'react';
import { brandOf, chatColor, letterIcon } from '../../core/brand.ts';
import { inkOn } from '../../core/face.ts';
import type { Brand } from '../../core/types.ts';
import { mainOf, useDesk } from '../client.ts';
import { hides, makeIcon, makeLogo } from '../logo.ts';
import { Button, Face, Icon, Switch, Text, useDraft } from '../ui.tsx';

const COLORS = ['#c6de41', '#3fb6c9', '#ff8a5c', '#1f3fd1', '#6b4fd8', '#0c6b4f', '#d23b5b', '#0b2328'];

const Pick = ({ children, take, id }: { children: string; take: (f: File) => void; id: string }) => (
  <label className="btn plain">{children}<input id={id} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) take(f); e.target.value = ''; }} /></label>
);

/** The business itself: its name, what it is, and how it looks. */
export const BrandPart = () => {
  const { state, call, act, openHelp, base } = useDesk();
  const s = state.settings;
  const main = mainOf(state);
  const saved = { company: s.company, about: s.about, ...brandOf(s), ...(main && { color: chatColor(s, main) }) };
  const { draft: d, set, setDraft, changed } = useDraft<Brand & { company: string; about: string }>(saved, JSON.stringify(saved));
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  // Whether the logo can be seen on the colour is worked out again when one of them changes.
  useEffect(() => {
    let off = false;
    hides(d.logo, d.color).then((plate) => !off && setDraft((x) => (!!x.plate === plate ? x : { ...x, plate })), () => {});
    return () => { off = true; };
  }, [d.logo, d.color, setDraft]);
  const logo = (f: File) => act(async () => { const { wide, ...made } = await makeLogo(f); setDraft((x) => ({ ...x, ...made, nameless: wide })); });
  const icon = (f: File) => act(async () => { const made = await makeIcon(f); setDraft((x) => ({ ...x, icon: made })); });
  const save = async () => { setBusy(true); await act(() => call('PUT', 'brand', d), 'Saved'); setBusy(false); };
  const name = d.company || 'Your business';
  const title = s.help?.title || `${name} help center`;
  const tab = d.icon || `data:image/svg+xml,${encodeURIComponent(letterIcon(name, d.color))}`;
  return (
    <section className="form">
      <h2>Brand</h2>
      <p className="hint under-title">Your name, your logo and a few words about you, in one place. They show in every chat, in your help center and on its browser tab.</p>
      <figure className="brandview" style={{ '--c': d.color, '--on': inkOn(d.color) } as React.CSSProperties} aria-label="How it looks">
        <div className="btabs"><span><img src={tab} alt="" />{title}<Icon name="x" size={13} /></span></div>
        <div className="bhead"><span className={d.plate && d.logo ? 'plate' : ''}>{d.logo && <img src={d.logo} alt="" />}{!d.nameless && <b>{title}</b>}</span><strong>{s.help?.intro || 'How can we help?'}</strong></div>
        <div className="bchat"><div><Face color={main?.color ?? d.color} size={26} /><b>{main?.name ?? name}</b></div><p>{main?.welcome || 'Hi! What can I help you with?'}</p><p className="bask">Where is my order?</p></div>
      </figure>
      <Text label="Name" value={d.company} set={set('company')} max={80} />
      <div className="field"><span className="label">Logo</span><p className="hint">A PNG, a JPG or an SVG. Empty edges and a white background are cut off for you.</p>
        <div className={`logodrop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void logo(f); }}>
          {d.logo ? <img src={d.logo} alt="Your logo" /> : <span className="hint">Drop your logo here</span>}
          <div className="row"><Pick id="logo" take={logo}>{d.logo ? 'Change logo' : 'Choose a file'}</Pick>{d.logo && <Button look="quiet" onClick={() => setDraft({ ...d, logo: '', icon: '', nameless: false, plate: false })}>Remove</Button>}</div>
        </div>
      </div>
      {d.logo && <Switch label="My logo has the name in it" hint="Then the name is not written beside it." on={!!d.nameless} set={set('nameless')} />}
      <div className="field"><span className="label">Tab icon</span><p className="hint">{d.icon ? 'Made from your logo. You can give your own, square works best.' : 'Your first letter, until you add a logo or an icon of your own.'}</p>
        <div className="row"><img className="tabicon" src={tab} alt="" /><Pick id="tabicon" take={icon}>Use another picture</Pick>{d.icon && <Button look="quiet" onClick={() => set('icon')('')}>Use my first letter</Button>}</div>
      </div>
      <fieldset className="choice"><legend>Colour</legend><p className="hint">The main colour of every chat, whichever bot answers, and of your help center.</p><div className="swatches">{COLORS.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={c} aria-pressed={d.color === c} onClick={() => set('color')(c)} />)}<label className="anycolor" style={{ background: COLORS.includes(d.color) ? undefined : d.color }}><input type="color" value={d.color} aria-label="Another colour" onChange={(e) => set('color')(e.target.value)} /></label></div></fieldset>
      <Switch label="Celebrate with emoji" hint="They fly through the chat when a visitor presses Done. Switch it off if your business is a serious one." on={!d.calm} set={(v) => set('calm')(!v)} />
      <Text label="About you, for everyone" hint="One or two sentences at the end of your help center." value={d.line} set={set('line')} rows={2} max={300} />
      <Text label="What every bot should know" hint="Only your bots read this: what you sell, to whom, and from where." value={d.about} set={set('about')} rows={3} max={4000} />
      <div className="row"><Button look="main" disabled={!changed || busy} onClick={save}>Save</Button>{s.help?.on && (openHelp ? <Button look="quiet" onClick={() => openHelp()}>See it in the help center</Button> : <a className="btn quiet" href={`${base}/help`} target="_blank" rel="noopener noreferrer">See it in the help center</a>)}</div>
    </section>
  );
};
