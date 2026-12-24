import { useEffect, useState } from 'react';
import { chatColor } from '../../core/brand.ts';
import { inkOn } from '../../core/face.ts';
import type { Person } from '../../core/types.ts';
import { ask } from '../ask.ts';
import { count, left, mainOf, useDesk } from '../client.ts';
import { Avatar, Button, Choice, Face, Icon, Text, Top } from '../ui.tsx';
import { shrink } from './team.tsx';

const COLORS = ['#c6de41', '#3fb6c9', '#ff8a5c', '#f2c14e', '#ff9ec7', '#8f7bf0', '#2f9e6b', '#1c4149'];

/** How someone logs in, where Supportium keeps the logins itself. */
const Account = () => {
  const { act } = useDesk();
  const blank = { name: '', email: '', now: '', password: '' };
  const [saved, setSaved] = useState(blank);
  const [f, setF] = useState(blank);
  useEffect(() => {
    let off = false;
    ask('GET', '/api/auth/me').then((me) => { if (!off) { const was = { ...blank, name: me.name ?? '', email: me.email ?? '' }; setSaved(was); setF(was); } }, () => {});
    return () => { off = true; };
  }, []);
  const save = () => act(() => ask('POST', '/api/auth/account', f), f.password ? 'Saved. Other devices are logged out' : 'Saved').then((r) => { if (r) { const was = { ...f, now: '', password: '' }; setSaved(was); setF(was); } });
  const changed = f.email !== saved.email || !!f.password;
  return (
    <section className="form">
      <h2>How you log in</h2>
      <Text label="Email" type="email" hint={saved.email ? undefined : 'Add one, and you log in with it from then on.'} value={f.email} set={(email) => setF({ ...f, email })} max={200} />
      <Text label="New password" type="password" hint="At least 10 characters. Leave it empty to keep the one you have." value={f.password} set={(password) => setF({ ...f, password })} />
      {changed && <Text label="Current password" type="password" value={f.now} set={(now) => setF({ ...f, now })} />}
      <div><Button disabled={!changed || !f.now || !f.email.trim() || (!!f.password && f.password.length < 10)} onClick={save}>Save my login</Button></div>
    </section>
  );
};

/** Everything about whoever is logged in: their picture, how visitors see them, and how they log in. */
export const Me = () => {
  const { state: s, call, act, go, base, signOut, account, look, setLook } = useDesk();
  const { me } = s;
  const owner = me.role === 'owner';
  const [name, setName] = useState(me.name);
  const [position, setPosition] = useState(me.position ?? '');
  const [over, setOver] = useState(false);
  const dirty = name.trim() !== me.name || position.trim() !== (me.position ?? '');
  const save = (body: Partial<Person>) => act(() => call('PUT', 'me', body), 'Saved');
  const pick = (file?: File) => file && act(async () => {
    const photo = await shrink(file).catch(() => { throw new Error('That picture could not be opened. Try a JPG or a PNG.'); });
    return call('PUT', 'me', { photo });
  }, 'Your picture is in');
  const mine = s.conversations.filter((c) => c.status === 'person' && c.personId === me.id);
  const seen = { ...me, name: name.trim() || me.name };
  const main = mainOf(s);
  const tint = chatColor(s.settings, main ?? { color: '#c6de41' });
  return (
    <div className="page setup mepage">
      <div className="head"><Top title="You" /></div>
      <section className="mecard">
        <label className={`mepic ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void pick(e.dataTransfer.files[0]); }}>
          <span className="turning" key={me.photo || me.color}><Avatar p={seen} size={116} /></span>
          <i><Icon name="pencil" size={17} /></i>
          <input type="file" id="photo" accept="image/*" aria-label={me.photo ? 'Change your picture' : 'Add your picture'} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <div className="mewho">
          <h2>{seen.name}</h2>
          <p>{[position.trim(), owner ? 'Owner' : 'Answers visitors'].filter(Boolean).join(', ')}</p>
          {me.email && <p>{me.email}</p>}
          {me.photo ? <Button look="quiet" onClick={() => save({ photo: '' })}>Remove picture</Button>
            : <div className="swatches minis" role="group" aria-label="Colour behind your letters">{[...new Set([...COLORS, me.color])].map((c) => <button key={c} type="button" style={{ background: c }} aria-label={c} aria-pressed={me.color === c} onClick={() => save({ color: c })} />)}</div>}
        </div>
      </section>
      {!!mine.length && <section className="form"><h2>With you now</h2>
        <div className="slips withme">{mine.slice(0, 5).map((c) => <button key={c.id} type="button" className="slip" onClick={() => go('inbox', c.id)}><strong>#{c.ticket} {c.visitor}</strong><span>{c.last}</span>{c.until && <time>{left(c.until)} left</time>}</button>)}</div>
        {mine.length > 5 && <p className="hint">And {count(mine.length - 5, 'more ticket', 'more tickets')}, under Tickets.</p>}</section>}
      <section className="form">
        <h2>How visitors see you</h2>
        <p className="hint under-title">When you join a chat, its logo turns into you.</p>
        <div className="joins" style={{ '--c': tint, '--on': inkOn(tint) } as React.CSSProperties} aria-label="An example">
          <span><Face color={main?.color ?? '#c6de41'} size={38} /><b>{main?.name ?? 'Supportium'}</b></span><Icon name="back" />
          <span><Avatar p={seen} size={42} /><b>{seen.name}<i>{position.trim() || s.settings.company || 'Your team'}</i></b></span>
        </div>
        <Text label="Name" value={name} set={setName} max={40} />
        <Text label="Position" value={position} set={setPosition} max={60} placeholder="Customer care" />
        <div><Button look="main" disabled={!dirty || !name.trim()} onClick={() => save({ name, position })}>Save</Button></div>
      </section>
      <section className="form"><h2>This dashboard</h2><Choice label="Look" hint="Only on this device." value={look} set={setLook} options={[['dark', 'Dark'], ['light', 'Light'], ['auto', 'Match my device']]} /></section>
      {signOut && base === location.origin && <Account />}
      {!owner && account}
      {signOut && <div className="row"><Button icon="out" onClick={signOut}>Log out</Button></div>}
    </div>
  );
};
