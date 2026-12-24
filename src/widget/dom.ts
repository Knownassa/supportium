import { rich, type Inline } from '../core/rich.ts';

type Child = Node | string | false | null | undefined;
type Props = Record<string, string | boolean | ((e: any) => void) | undefined>;

export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
};

/** Only for the fixed drawings in this project, never for text from a server. */
export const svg = (markup: string, cls = '') => {
  const s = h('span', { class: cls, 'aria-hidden': 'true' });
  s.innerHTML = markup;
  return s;
};

const icon = (d: string) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  send: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M20.7 3.3a1.2 1.2 0 0 0-1.3-.2L3.6 9.6c-1.1.5-1 2 .1 2.4l5.4 1.7L19 5.6l-7.6 9.9 1.6 5c.4 1.1 1.9 1.2 2.4.1l5.6-16a1.2 1.2 0 0 0-.3-1.3Z"/></svg>',
  point: icon('<path d="M4 4l6.2 15.5 2.2-6.9 6.9-2.2L4 4Z"/>'),
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  fresh: icon('<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4.5V8h3.5"/>'),
  next: icon('<path d="m9 5 7 7-7 7"/>'),
  book: icon('<path d="M12 6.5C10 5 7.5 4.6 4 4.8v13.4c3.5-.2 6 .2 8 1.7 2-1.5 4.5-1.9 8-1.7V4.8c-3.5-.2-6 .2-8 1.7Zm0 0v13.4"/>'),
  person: icon('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5"/>'),
};

const inlines = (parts: Inline[]) =>
  parts.map((p) => {
    if (p.t === 'bold') return h('strong', {}, p.v);
    if (p.t === 'code') return h('code', {}, p.v);
    if (p.t === 'link') return h('a', { href: p.href, target: '_blank', rel: 'noopener noreferrer' }, p.v);
    return document.createTextNode(p.v);
  });

export const richText = (text: string) => {
  const box = h('div', { class: 'rich' });
  for (const b of rich(text)) {
    if (b.t === 'pre') box.append(h('pre', {}, b.v));
    else if (b.t === 'hr') box.append(h('hr', {}));
    // Pictures stay in the help center: the website around the chat may not allow them.
    else if (b.t === 'img') { if (b.alt) box.append(h('p', {}, b.alt)); }
    else if (b.t === 'quote') box.append(h('blockquote', {}, ...b.in.map((p) => h('p', {}, ...inlines(p)))));
    else if ('items' in b) box.append(h(b.t, {}, ...b.items.map((i) => h('li', {}, ...inlines(i)))));
    else box.append(h('p', b.t === 'h' ? { class: 'head' } : {}, ...inlines(b.in)));
  }
  return box;
};
