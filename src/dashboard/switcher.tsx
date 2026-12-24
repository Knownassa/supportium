// Whoever is logged in, at the end of the list: their page, the other workspaces, and other people on this device.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useDesk } from './client.ts';
import { Avatar, Icon } from './ui.tsx';

/** A workspace, or someone who can use this dashboard on this device. */
export interface Place {
  id: string;
  name: string;
  about?: string;
  picture?: ReactNode;
  /** It is open now. */
  here?: boolean;
  open?: () => void;
  /** Takes it off the list. */
  forget?: () => void;
}

const LETTERS = ['#3fb6c9', '#ff8a5c', '#c6de41', '#b48cff', '#ffc83d', '#ff7fae'];
export const tintOf = (name: string) => LETTERS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % LETTERS.length];

export const Switcher = ({ page }: { page: string }) => {
  const { state: s, go, places, users, signOut, look, setLook } = useDesk();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const owner = s.me.role === 'owner';
  const company = s.settings.company || 'Your workspace';
  const icon = s.settings.brand?.icon;
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector<HTMLElement>('.mebar')?.focus(); } };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  const all: Place[] = places?.length ? places : [{ id: 'this', name: company, here: true }];
  const others = (users ?? []).filter((u) => !u.here);
  const badge = (p: Place) => p.picture ?? (p.here && icon ? <img className="wsicon" src={icon} alt="" /> : <span className="wsicon" style={{ background: tintOf(p.name) }}>{p.name.trim()[0]?.toUpperCase()}</span>);
  const row = (p: Place) => (
    <div key={p.id} className="wsrow"><button type="button" aria-current={p.here ? 'true' : undefined} disabled={p.here} onClick={() => { setOpen(false); p.open?.(); }}>{badge(p)}<span><b>{p.name}</b>{p.about && <i>{p.about}</i>}</span>{p.here && <Icon name="check" size={18} />}</button>
      {p.forget && <button type="button" className="off" aria-label={`Take ${p.name} off this list`} title="Take off this list" onClick={p.forget}><Icon name="x" size={15} /></button>}</div>
  );
  const act = (icon: string, name: string, run: () => void) => <button type="button" onClick={() => { setOpen(false); run(); }}><span className="wsicon plain"><Icon name={icon} size={18} /></span><span><b>{name}</b></span></button>;
  return (
    <div className="whoami" ref={box}>
      {open && <div className="menu up" role="dialog" aria-label="You and your workspaces">
        <h2>{all.length > 1 ? 'Workspaces' : 'Workspace'}</h2>
        {all.map(row)}
        {!!others.length && <><h2>Switch to</h2>{others.map(row)}</>}
        <hr />
        {act('people', 'Your page', () => go('me'))}
        {act('eye', look === 'light' ? 'Dark look' : 'Light look', () => setLook(look === 'light' ? 'dark' : 'light'))}
        {signOut && act('out', 'Log out', signOut)}
      </div>}
      <button type="button" className="mebar" aria-current={page === 'me' ? 'page' : undefined} aria-expanded={open} aria-label={`${s.me.name}, ${company}. Your page and switching`} onClick={() => setOpen(!open)}>
        <Avatar p={s.me} size={40} /><span><b>{s.me.name}</b><i>{[s.me.position || (owner ? '' : 'Answers visitors'), s.settings.company].filter(Boolean).join(', ') || 'Your page'}</i></span><Icon name="switch" size={19} />
      </button>
    </div>
  );
};
