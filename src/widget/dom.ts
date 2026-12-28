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
  check: icon('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: icon('<path d="M15 5l-7 7 7 7"/>'),
  fresh: icon('<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4.5V8h3.5"/>'),
  next: icon('<path d="m9 5 7 7-7 7"/>'),
  book: icon('<path d="M12 6.5C10 5 7.5 4.6 4 4.8v13.4c3.5-.2 6 .2 8 1.7 2-1.5 4.5-1.9 8-1.7V4.8c-3.5-.2-6 .2-8 1.7Zm0 0v13.4"/>'),
  clip: icon('<path d="m20 11.5-8 8a5 5 0 0 1-7-7l8.3-8.4a3.4 3.4 0 0 1 4.8 4.8L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4"/>'),
  shot: icon('<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3.2"/>'),
  mic: icon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>'),
  file: icon('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Zm0 0v5h5M9 13h6M9 16.5h4"/>'),
  eye: icon('<path d="M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.5"/>'),
  get: icon('<path d="M12 4v11m-4.5-4L12 15.5 16.5 11M5 20h14"/>'),
  bin: icon('<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12"/>'),
  play: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8a1 1 0 0 0 0-1.8L9.6 4.3A1 1 0 0 0 8 5.2Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.3"/><rect x="13.5" y="5" width="4" height="14" rx="1.3"/></svg>',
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
