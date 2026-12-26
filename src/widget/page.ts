// Reads what is on the visitor's page: the names of things they can press, and headings.
// It never reads what someone typed, only whether a field still needs something, and it
// skips anything inside [data-supportium-private].

import type { PageMap, Problem } from '../core/types.ts';
import { risky } from '../core/careful.ts';
import { paint } from './paint.ts';

export const PRESS =
  'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=switch],[role=checkbox],[role=radio],[data-supportium],[data-supportium-say]';
const SKIP = 'supportium-chat,[data-supportium-private],[aria-hidden=true],[inert]';

const refs = new WeakMap<Element, string>();
const byRef = new Map<string, WeakRef<Element>>();
let count = 0;
const refOf = (el: Element) => {
  let r = refs.get(el);
  if (!r) {
    r = `e${++count}`;
    refs.set(el, r);
    byRef.set(r, new WeakRef(el));
  }
  return r;
};

export const visible = (el: Element) => {
  if (!el.isConnected || el.closest(SKIP)) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  return typeof el.checkVisibility === 'function' ? el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) : true;
};

const tidy = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

export const labelOf = (el: Element): string => {
  const by = el.getAttribute('aria-labelledby');
  const named = by && by.split(/\s+/).map((id) => tidy(el.ownerDocument.getElementById(id)?.textContent)).join(' ');
  const field = el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;
  const button = el instanceof HTMLInputElement && /^(button|submit|reset)$/.test(el.type) ? el.value : '';
  const label = field ? tidy([...(el.labels ?? [])].map((l) => l.textContent).join(' ')) : '';
  // A field's own text can hold what someone typed, so only its label counts.
  const own = field ? '' : tidy((el as HTMLElement).innerText ?? el.textContent);
  return tidy(
    el.getAttribute('data-supportium') || el.getAttribute('aria-label') || named || label || button || own ||
      el.getAttribute('placeholder') || el.getAttribute('title') || el.querySelector('img[alt]')?.getAttribute('alt') || el.getAttribute('name'),
  ).slice(0, 80);
};

/** Does a press here delete or cancel something? The site can say so with data-supportium-careful. Every name it has counts, also the one a visitor reads when the site gave the bot another. */
export const carefulOf = (el: Element) =>
  !!el.closest('[data-supportium-careful]') ||
  [labelOf(el), el.getAttribute('aria-label'), el.getAttribute('title'), el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement ? '' : ((el as HTMLElement).innerText ?? el.textContent)].some((l) => risky(tidy(l).slice(0, 200)));

const roleOf = (el: Element) => {
  const role = el.getAttribute('role');
  if (role) return role;
  if (el instanceof HTMLAnchorElement) return 'link';
  if (el instanceof HTMLInputElement) return /^(button|submit|reset)$/.test(el.type) ? 'button' : el.type === 'checkbox' ? 'checkbox' : el.type === 'radio' ? 'radio' : 'field';
  if (el instanceof HTMLSelectElement) return 'menu';
  if (el instanceof HTMLTextAreaElement) return 'field';
  return el.tagName === 'BUTTON' || el.tagName === 'SUMMARY' ? 'button' : 'item';
};

const says = (el: Element) => tidy(el.getAttribute('data-supportium-say')).slice(0, 240);

/** What a field still needs, from what the browser and the page say about it. Never its value. */
export const problemOf = (el: Element): Problem | undefined => {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) || el.disabled) return;
  if (el instanceof HTMLInputElement && /^(button|submit|reset|image)$/.test(el.type)) return;
  const v = el.validity;
  const pick = el instanceof HTMLSelectElement || /^(radio|checkbox)$/.test(el.type);
  if (v?.valueMissing || (!pick && el.getAttribute('aria-required') === 'true' && !el.value.trim())) return pick ? 'choose' : 'empty';
  if (v?.badInput) return 'number';
  if (v?.typeMismatch) return el.type === 'email' ? 'email' : el.type === 'url' ? 'link' : 'wrong';
  if (v?.tooShort) return 'short';
  if (v?.tooLong) return 'long';
  if (v?.rangeUnderflow || v?.rangeOverflow || v?.stepMismatch) return 'range';
  if (v?.patternMismatch) return 'pattern';
  if (v?.customError || el.getAttribute('aria-invalid') === 'true') return 'wrong';
};

const MENU = 'nav,[role=navigation],[role=tablist],[role=menubar]';
const pressable = (scope: Element) => [...scope.querySelectorAll(PRESS)].filter(visible);

/** Where something stands on the screen, in words. */
const placeOf = (el: Element) => {
  const r = el.getBoundingClientRect();
  if (r.bottom < 0) return 'above the screen';
  if (r.top > innerHeight) return 'below the screen';
  for (let p = el.parentElement; p; p = p.parentElement) {
    const box = p.getBoundingClientRect();
    if ((r.bottom <= box.top || r.top >= box.bottom || r.right <= box.left || r.left >= box.right) && /auto|scroll|hidden/.test(getComputedStyle(p).overflow)) return 'scrolled out of sight';
  }
  const y = (r.top + r.height / 2) / innerHeight;
  const x = (r.left + r.width / 2) / (document.documentElement.clientWidth || innerWidth);
  return [y < 0.33 ? 'top' : y > 0.67 ? 'bottom' : 'middle', x < 0.33 ? 'left' : x > 0.67 ? 'right' : 'center'].join(' ');
};

/** view adds a picture of what is on the screen: marked with the refs that a bot points at, or plain. */
export const readPage = (scope: Element, view?: 'marked' | 'plain'): PageMap => {
  const seen = new Set<string>();
  const middle = innerHeight / 2;
  const items = pressable(scope)
    .map((el) => ({ el, role: roleOf(el), label: labelOf(el), problem: problemOf(el), says: says(el), far: Math.max(0, Math.abs(el.getBoundingClientRect().top - middle) - middle) }))
    .filter((i) => i.label && !seen.has(`${i.role}|${i.label}`) && seen.add(`${i.role}|${i.label}`))
    // On a long page, what is near and what needs attention comes first.
    .sort((a, b) => Number(!(a.problem || a.says)) - Number(!(b.problem || b.says)) || a.far - b.far)
    .slice(0, 80);
  const picture = view ? paint(scope, view === 'marked' ? items.map(({ el }) => ({ el, ref: refOf(el) })) : []) : undefined;
  return {
    ...(picture && { picture }),
    title: tidy(document.title),
    path: location.pathname,
    headings: [...scope.querySelectorAll('h1,h2,h3')].filter(visible).map((e) => tidy(e.textContent)).filter(Boolean).slice(0, 12),
    items: items.map(({ el, role, label, problem, says }) => ({ ref: refOf(el), role, label, at: placeOf(el), ...(problem && { problem }), ...(says && { says }), ...(el.closest(MENU) && { menu: true }), ...(carefulOf(el) && { careful: true }) })),
  };
};

/** Finds a guide target: "e12|Label", a CSS selector, or a visible label. */
export const find = (scope: Element, target: string): Element | null => {
  const m = target.match(/^(e\d+)\|(.*)$/);
  if (m) {
    const el = byRef.get(m[1])?.deref();
    if (el && visible(el) && labelOf(el) === m[2]) return el;
    return m[2] ? byLabel(scope, m[2]) : null;
  }
  if (/^[#.[]/.test(target)) {
    try {
      const el = scope.querySelector(target);
      return el && visible(el) ? el : null;
    } catch {
      return null;
    }
  }
  return byLabel(scope, target);
};

const byLabel = (scope: Element, label: string) => {
  const want = tidy(label).toLowerCase();
  const all = [...pressable(scope), ...[...scope.querySelectorAll('h1,h2,h3,label,th,legend')].filter(visible)].map((el) => ({ el, l: (PRESS && el.matches(PRESS) ? labelOf(el) : tidy(el.textContent)).toLowerCase() }));
  return (all.find((x) => x.l === want) ?? all.find((x) => x.l.startsWith(want)) ?? all.find((x) => x.l.includes(want)))?.el ?? null;
};

/** The nearest thing with a name around the pointer, for "point at something". */
export const nameable = (from: Element | null, scope: Element) => {
  for (let el = from; el && scope.contains(el) && el !== scope; el = el.parentElement) {
    if (el.closest(SKIP)) return null;
    if (el.matches(PRESS) || el.matches('h1,h2,h3,h4,p,li,td,th,label,img,figure')) {
      const label = el.matches(PRESS) ? labelOf(el) : tidy(el.getAttribute('alt') || el.textContent).slice(0, 80);
      if (label) return { el, label, role: el.matches(PRESS) ? roleOf(el) : 'text', ...(says(el) && { says: says(el) }) };
    }
  }
  return null;
};
