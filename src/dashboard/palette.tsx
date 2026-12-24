// The list that opens above the message field: commands after "/", names after "@",
// and the panels behind the field's buttons.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from './ui.tsx';

/** What an item may do with the field it was picked in. */
export interface Writing {
  text: string;
  /** Puts words where the cursor is, in place of what opened the list. */
  insert(words: string): void;
  /** Other words for all of it. The old ones can be taken back. */
  rewrite(work: () => Promise<string>, said: string): Promise<void>;
  open(panel: string): void;
  clear(): void;
}
export interface Item {
  key: string;
  icon?: string;
  picture?: ReactNode;
  name: string;
  about?: string;
  /** Other words it is found by. */
  find?: string;
  /** A second thing to do with it. */
  also?: { label: string; run: (w: Writing) => void };
  run: (w: Writing) => void;
}
export interface Panel {
  id: string;
  icon: string;
  /** On its button. */
  label: string;
  /** Without this, there is nothing to type in. */
  search?: string;
  /** Signs instead of lines. */
  signs?: boolean;
  items: (q: string) => Item[] | Promise<Item[]>;
  empty: string;
  foot?: (w: Writing, done: () => void) => ReactNode;
}

/** Items that fit what was typed, the ones that begin with it first. */
export const sift = (items: Item[], q: string) => {
  const want = q.trim().toLowerCase();
  if (!want) return items;
  const rank = (i: Item) => {
    const name = i.name.toLowerCase();
    return name.startsWith(want) ? 3 : name.split(/\s+/).some((w) => w.startsWith(want)) ? 2 : `${name} ${i.find ?? ''}`.toLowerCase().includes(want) ? 1 : 0;
  };
  return items.map((i) => ({ i, r: rank(i) })).filter((x) => x.r).sort((a, b) => b.r - a.r).map((x) => x.i);
};

/** Which row the arrow keys are on. */
export const useRows = (items: Item[], pick: (i: Item) => void, close: () => void) => {
  const [at, setAt] = useState(0);
  const names = items.map((i) => i.key).join();
  useEffect(() => setAt(0), [names]);
  const now = Math.min(at, items.length - 1);
  return {
    at: now, setAt,
    /** True when the key was for the list. */
    keys: (e: React.KeyboardEvent, wide = 1) => {
      if (e.nativeEvent.isComposing) return false;
      const step = { ArrowDown: wide, ArrowUp: -wide, ...(wide > 1 && { ArrowRight: 1, ArrowLeft: -1 }) }[e.key];
      if (e.key === 'Escape') close();
      else if (step && items.length) setAt((now + step + items.length) % items.length);
      else if (e.key === 'Enter' && !e.shiftKey && items[now]) pick(items[now]);
      else return false;
      e.preventDefault();
      e.stopPropagation();
      return true;
    },
  };
};

export const Rows = ({ id, label, items, at, hover, pick, also, signs }: { id: string; label: string; items: Item[]; at: number; hover: (n: number) => void; pick: (i: Item) => void; also: (i: Item) => void; signs?: boolean }) => {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { void box.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  return (
    <div className={signs ? 'signs' : 'rows'} role="listbox" id={id} aria-label={label} ref={box}>{items.map((x, n) => (
      <div key={x.key} role="option" id={`${id}-${n}`} aria-selected={n === at} aria-label={x.about && !signs ? `${x.name}. ${x.about}` : x.name} title={signs ? x.name : undefined}
        onMouseMove={() => n !== at && hover(n)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x)}>
        {signs ? x.picture : <>{x.picture ?? <span className="ic"><Icon name={x.icon ?? 'spark'} size={18} /></span>}<span className="wo"><b>{x.name}</b>{x.about && <i>{x.about}</i>}</span>
          {x.also && <button type="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); also(x); }}>{x.also.label}</button>}</>}
      </div>))}</div>
  );
};

/** A panel behind one of the buttons, with a field of its own to look for things. */
export const PanelBox = ({ panel, w, close }: { panel: Panel; w: Writing; close: () => void }) => {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [bad, setBad] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const load = useMemo(() => panel.items, [panel.id]);
  useEffect(() => {
    let off = false;
    const found = load(q);
    if (Array.isArray(found)) return setItems(found);
    // Not at every letter.
    const t = setTimeout(() => found.then((f) => { if (!off) { setItems(f); setBad(''); } }, (e) => !off && setBad((e as Error).message)), q ? 140 : 0);
    return () => { off = true; clearTimeout(t); };
  }, [load, q]);
  const pick = (i: Item) => { close(); i.run(w); };
  const list = items ?? [];
  const { at, setAt, keys } = useRows(list, pick, close);
  useEffect(() => {
    if (!panel.search) box.current?.focus();
    const out = (e: Event) => { const t = e.composedPath(); if (box.current && !t.includes(box.current) && !(t[0] as Element).closest?.('.tool')) close(); };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [panel.id]);
  const on = list[at] ? { 'aria-activedescendant': `pane-${at}` } : {};
  return (
    <div className={`palette ${panel.signs ? 'tiny' : ''}`} ref={box} role="dialog" aria-label={panel.label} tabIndex={-1} onKeyDown={(e) => { if ((e.target as Element).closest('.pfoot')) { if (e.key === 'Escape') close(); return; } keys(e, panel.signs ? 8 : 1); }} {...(!panel.search && on)}>
      {panel.search && <label className="pfind"><Icon name="search" size={18} /><input type="search" autoFocus value={q} placeholder={panel.search} aria-label={panel.search} aria-controls="pane" autoComplete="off" {...on} onChange={(e) => setQ(e.target.value)} /></label>}
      <Rows id="pane" label={panel.label} items={list} at={at} hover={setAt} pick={pick} also={(i) => { close(); i.also!.run(w); }} signs={panel.signs} />
      {(bad || (items && !items.length)) && <p className="none" role="status">{bad || panel.empty}</p>}
      {panel.foot && <div className="pfoot">{panel.foot(w, close)}</div>}
    </div>
  );
};
