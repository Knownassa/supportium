import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { faceSvg, initials, inkOn } from '../core/face.ts';
import { rich, type Inline } from '../core/rich.ts';
import type { Bot, Person } from '../core/types.ts';
import { useDesk } from './client.ts';

const I: Record<string, ReactNode> = {
  home: <path d="M4 10.4 12 4l8 6.4V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7.6ZM12 15.5V17" />,
  inbox: <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-5l-2 3-2-3H5a2 2 0 0 1-2-2V7c0-1.1.9-2 2-2ZM8 10h8M8 13h5" />,
  learning: <path d="M12 3v2.5M5.6 5.6l1.7 1.7M18.4 5.6l-1.7 1.7M9 17.5h6M10 20.5h4M12 8a5 5 0 0 0-3 9h6a5 5 0 0 0-3-9Z" />,
  knowledge: <path d="M4 5.5C4 4.7 4.7 4 5.5 4H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4V5.5ZM20 5.5c0-.8-.7-1.5-1.5-1.5H14a2 2 0 0 0-2 2v14c0-1.1.9-2 2-2h6V5.5Z" />,
  bots: <path d="M8 7h8a5 5 0 0 1 5 5v0a5 5 0 0 1-5 5l-3 3.5L10 17H8a5 5 0 0 1-5-5v0a5 5 0 0 1 5-5ZM9 11v2M15 11v2M12 7V3.5" />,
  skills: <path d="m13 3-8 11h6l-1 7 9-12h-6.5L13 3Z" />,
  setup: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4" />,
  search: <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.8-4.8" />,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  panel: <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 5 5ZM14.5 5v14" />,
  eye: <path d="M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6ZM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  analytics: <path d="M5 20v-7M12 20V4M19 20v-10" />,
  copy: <path d="M9 9h10v10H9zM15 9V5H5v10h4" />,
  point: <path d="m5 4 5.9 14.7 2.1-6.5 6.5-2.1L5 4Z" />,
  form: <path d="M5 4h14v16H5zM8.5 9h7M8.5 13h7M8.5 16.5h3" />,
  record: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  send: <path d="M20 4 4 10.5l6 2.5 2.5 6L20 4Z" />,
  people: <path d="M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11ZM3 19.5c.5-3.3 3-5 6-5s5.5 1.7 6 5M15.5 5a3 3 0 0 1 0 5.7M17.5 14.9c2 .6 3.2 2.2 3.5 4.6" />,
  globe: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3.5 9.5h17M3.5 14.5h17M12 3c2.6 2.6 3.8 5.6 3.8 9S14.6 18.4 12 21c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3Z" />,
  pencil: <path d="m4 20 1-4.5L16.5 4a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19 4 20ZM14.5 6l3.5 3.5" />,
  spark: <path d="M11 4.5 12.8 10l5.7 1.8-5.7 1.9L11 19.5l-1.8-5.8-5.7-1.9L9.2 10 11 4.5ZM18.5 3.5v4M16.5 5.5h4" />,
  stack: <path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4ZM4 13l8 4.2L20 13" />,
  shield: <path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.4 7 9 4.1-1.6 7-4.7 7-9V6l-7-2.5ZM9 12l2.2 2.2L15.3 10" />,
  clip: <path d="m20 11.5-8 8a5 5 0 0 1-7-7l8.3-8.4a3.4 3.4 0 0 1 4.8 4.8L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4" />,
  mic: <path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  file: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6M9 16.5h4" />,
  ticket: <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v2.3a2.2 2.2 0 0 0 0 4.4v2.3a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-2.3a2.2 2.2 0 0 0 0-4.4V7.5ZM14 6v2.5M14 10.8v2.5M14 15.5V18" />,
  switch: <path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4" />,
  screen: <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5ZM9 19.5h6M12 16v3.5" />,
  slash: <path d="M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4ZM14 8l-4 8" />,
  saved: <path d="M7 4h10a1.5 1.5 0 0 1 1.5 1.5V20L12 15.8 5.5 20V5.5A1.5 1.5 0 0 1 7 4ZM9 8.5h6" />,
  smile: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 14.2c.8 1.3 2 2 3.5 2s2.7-.7 3.5-2M9 9.5v.6M15 9.5v.6" />,
  lock: <path d="M7 11h10a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 17 20H7a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 7 11ZM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />,
  bin: <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12" />,
  play: <path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" />,
  pause: <path d="M8 5.5v13M16 5.5v13" strokeWidth="3.4" />,
  get: <path d="M12 4v11M7.5 11 12 15.5l4.5-4.5M5 19.5h14" />,
  up: <path d="m6 14.5 6-6 6 6" />,
  down: <path d="m6 9.5 6 6 6-6" />,
  out: <path d="M14 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8M10 12h10M17 8.5l3.5 3.5-3.5 3.5" />,
};
export type IconName = keyof typeof I;
export const Icon = ({ name, size = 20 }: { name: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[name]}</svg>
);

export const Face = ({ color, size = 40 }: { color: string; size?: number }) => (
  // faceSvg only accepts a checked #rrggbb colour, so this markup is fixed.
  <span className="facebox" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: faceSvg(color) }} />
);
/** Someone from the team: their picture, or their first letters. */
export const Avatar = ({ p, size = 40 }: { p: Pick<Person, 'name' | 'color' | 'photo'>; size?: number }) => (
  <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: p.color, color: inkOn(p.color) }} aria-hidden="true">{p.photo ? <img src={p.photo} alt="" /> : initials(p.name)}</span>
);
/** A group's picture: its bots huddled together. */
export const Faces = ({ bots, size = 46 }: { bots: Bot[]; size?: number }) => (
  <span className={`faces n${Math.min(4, bots.length)}`} style={{ width: size, height: size }}>{bots.slice(0, 4).map((b) => <Face key={b.id} color={b.color} size={size * (bots.length > 1 ? 0.58 : 1)} />)}</span>
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: string; look?: 'main' | 'plain' | 'quiet' | 'danger' };
export const Button = ({ icon, look = 'plain', children, className = '', ...p }: ButtonProps) => (
  <button type="button" className={`btn ${look} ${children ? '' : 'only'} ${className}`} {...p}>{icon && <Icon name={icon} size={18} />}{children}</button>
);

export const Field = ({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) => {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p className="hint">{hint}</p>}
      {children(id)}
    </div>
  );
};
interface TextProps { label: string; hint?: ReactNode; value: string; set: (v: string) => void; rows?: number; placeholder?: string; type?: string; max?: number; list?: string }
export const Text = ({ label, hint, value, set, rows, ...rest }: TextProps) => {
  const { max, ...p } = rest;
  return (
    <Field label={label} hint={hint}>
      {(id) => rows ? <Area id={id} rows={rows} value={value} maxLength={max} placeholder={p.placeholder} onChange={(e) => set(e.target.value)} /> : <input id={id} value={value} maxLength={max} onChange={(e) => set(e.target.value)} autoComplete="off" {...p} />}
    </Field>
  );
};
/** A text box that grows with its text. */
export const Area = ({ rows = 3, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(520, el.scrollHeight + 3)}px`;
  }, [p.value]);
  return <textarea ref={ref} rows={rows} {...p} />;
};
export const Switch = ({ label, hint, on, set }: { label: string; hint?: string; on: boolean; set: (v: boolean) => void }) => {
  const id = useId();
  return (
    <div className="switch">
      <div><label htmlFor={id}>{label}</label>{hint && <p className="hint">{hint}</p>}</div>
      <button id={id} type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)}><i /></button>
    </div>
  );
};
export const Choice = <T extends string>({ label, hint, value, set, options }: { label: string; hint?: string; value: T; set: (v: T) => void; options: [T, string][] }) => (
  <fieldset className="choice">
    <legend>{label}</legend>
    {hint && <p className="hint">{hint}</p>}
    <div>{options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => set(v)}>{l}</button>)}</div>
  </fieldset>
);
export const Empty = ({ title, children, color = '#c6de41' }: { title: string; children?: ReactNode; color?: string }) => (
  <div className="empty"><Face color={color} size={72} /><h2>{title}</h2><div>{children}</div></div>
);

const inlines = (parts: Inline[]) => parts.map((p, i) =>
  p.t === 'bold' ? <strong key={i}>{p.v}</strong> : p.t === 'code' ? <code key={i}>{p.v}</code> : p.t === 'em' ? <em key={i}>{p.v}</em> : p.t === 'del' ? <del key={i}>{p.v}</del> : p.t === 'link' ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer">{p.v}</a> : p.v);
/** Pictures stay away: this shows words from strangers too, and a picture would tell its owner who looked. */
export const Rich = ({ text }: { text: string }) => (
  <div className="rich">{rich(text).map((b, i) => 'items' in b
    ? b.t === 'ol' ? <ol key={i}>{b.items.map((x, j) => <li key={j}>{inlines(x)}</li>)}</ol> : <ul key={i}>{b.items.map((x, j) => <li key={j}>{inlines(x)}</li>)}</ul>
    : b.t === 'pre' ? <pre key={i}>{b.v}</pre> : b.t === 'hr' ? <hr key={i} /> : b.t === 'img' ? <p key={i}>{b.alt || 'Picture'}</p> : b.t === 'quote' ? <blockquote key={i}>{b.in.map((x, j) => <p key={j}>{inlines(x)}</p>)}</blockquote> : <p key={i} className={b.t === 'h' ? 'head' : ''}>{inlines(b.in)}</p>)}</div>
);

/** The top of a page that has its own list. */
export const Top = ({ title }: { title: string }) => {
  const { leave } = useDesk();
  return <div className="top"><Button className="narrow" icon="back" look="quiet" aria-label="Back to your bots" onClick={leave} /><h1>{title}</h1></div>;
};

/** The highlight in a list slides from the row that was open to the one that is opened now. */
export const useGlide = <T extends HTMLElement>(now: string | undefined) => {
  const box = useRef<T>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const place = () => {
      const row = el.querySelector<HTMLElement>('[aria-current]:not([aria-current=false])');
      el.style.setProperty('--gy', `${row?.offsetTop ?? 0}px`);
      el.style.setProperty('--gh', `${row?.offsetHeight ?? 0}px`);
      el.style.setProperty('--gx', `${row?.offsetLeft ?? 0}px`);
      el.style.setProperty('--gw', `${row?.offsetWidth ?? 0}px`);
      // The first time it only appears. After that it moves.
      requestAnimationFrame(() => el.classList.toggle('glides', !!row));
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(place);
    for (const c of el.children) watch.observe(c);
    return () => watch.disconnect();
  });
  void now;
  return box;
};

/** Two presses to delete, so one slip costs nothing. */
export const Delete = ({ what, word = 'Delete', run }: { what: string; word?: string; run: () => void }) => {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(t);
  }, [sure]);
  return <Button look="danger" onClick={() => (sure ? run() : setSure(true))}>{sure ? `Press again to ${word.toLowerCase()}` : `${word} ${what}`.trim()}</Button>;
};

/** Holds an editable copy, and says whether it differs from what is saved. */
export const useDraft = <T extends object>(saved: T, key: string) => {
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(saved), [key]);
  const set = <K extends keyof T>(k: K) => (v: T[K]) => setDraft((d) => ({ ...d, [k]: v }));
  return { draft, set, setDraft, changed: JSON.stringify(draft) !== JSON.stringify(saved) };
};
