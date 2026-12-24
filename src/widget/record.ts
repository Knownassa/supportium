// Learns a path by watching the owner. Each press becomes a stop. The page works as
// usual, so the path can cross as many pages as it needs. Names are kept, never values.

import type { WalkStep } from '../core/types.ts';
import { h } from './dom.ts';
import { find, labelOf, PRESS, visible } from './page.ts';
import type { Words } from './words.ts';

export interface Recording {
  code: string;
  name: string;
  steps: WalkStep[];
}
const SLOT = 'supportium:recording';
const MOST = 12;

export const savedRecording = (): Recording | null => {
  try {
    return JSON.parse(sessionStorage.getItem(SLOT) ?? 'null');
  } catch {
    return null;
  }
};
const keep = (r: Recording | null) => {
  try {
    if (r) sessionStorage.setItem(SLOT, JSON.stringify(r));
    else sessionStorage.removeItem(SLOT);
  } catch {
    // Storage can be blocked. The recording then lasts for this page only.
  }
};

export const forgetRecording = () => keep(null);

/** The name a guide will find this thing by, or a selector when two things share a name. */
const targetOf = (scope: Element, el: Element) => {
  const label = labelOf(el);
  if (label && find(scope, label) === el) return label;
  if (el.id && scope.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) return `#${CSS.escape(el.id)}`;
  return label;
};

export const record = (root: ShadowRoot, scope: Element, w: Words, start: Recording, save: (steps: WalkStep[]) => Promise<void>, ended: () => void) => {
  const now = start;
  let writing = false;
  let problem = '';
  let saved = false;
  keep(now);
  const box = h('section', { class: 'rec', role: 'region', 'aria-label': w.recording(now.name) });

  const press = (e: Event) => {
    if (writing) return;
    const el = (e.composedPath()[0] as Element | undefined)?.closest?.(PRESS);
    if (!el || !scope.contains(el) || !visible(el)) return;
    const target = targetOf(scope, el);
    if (!target || now.steps.length >= MOST || now.steps.at(-1)?.target === target) return;
    const field = el.matches('select,textarea,input:not([type=button],[type=submit],[type=reset],[type=checkbox],[type=radio])');
    const label = labelOf(el) || target;
    now.steps.push({ target, say: field ? w.fillIn(label) : w.pressIt(label) });
    keep(now);
    draw();
  };
  const close = () => {
    keep(null);
    document.removeEventListener('click', press, true);
    box.remove();
    ended();
  };
  const send = async () => {
    problem = '';
    try {
      await save(now.steps.filter((s) => s.say.trim()));
      saved = true;
      keep(null);
    } catch (e) {
      problem = (e as Error).message || w.offline;
    }
    draw();
  };
  const draw = () => {
    if (saved) {
      box.replaceChildren(h('p', {}, h('b', {}, w.recorded)), h('div', { class: 'row' }, h('span', { class: 'count' }), h('button', { type: 'button', class: 'main', onclick: close }, w.close)));
      return;
    }
    box.classList.toggle('writing', writing);
    box.replaceChildren(
      h('p', {}, h('b', {}, h('i', { class: 'live' }), w.recording(now.name))),
      h('p', { class: 'soft' }, writing ? w.recordWords : now.steps.length ? w.recordMore : w.recordStart),
      ...(now.steps.length ? [h('ol', {}, ...now.steps.map((s, i) => {
        if (!writing) return h('li', {}, s.target);
        const say = h('textarea', { rows: '2', maxlength: '240', 'aria-label': `${i + 1}. ${s.target}` });
        say.value = s.say;
        say.addEventListener('input', () => {
          s.say = say.value;
          keep(now);
        });
        return h('li', {}, h('b', {}, s.target), say);
      }))] : []),
      ...(problem ? [h('p', { class: 'err', role: 'alert' }, problem)] : []),
      h('div', { class: 'row' },
        h('button', { type: 'button', onclick: close }, w.recordStop),
        h('span', { class: 'count' }),
        now.steps.length > 0 && !writing && h('button', { type: 'button', onclick: () => { now.steps.pop(); keep(now); draw(); } }, w.undo),
        writing && h('button', { type: 'button', onclick: () => { writing = false; draw(); } }, w.back),
        now.steps.length > 0 && h('button', { type: 'button', class: 'main', onclick: () => { if (writing) void send(); else { writing = true; draw(); } } }, writing ? w.recordSave : w.next)),
    );
  };
  draw();
  root.append(box);
  document.addEventListener('click', press, true);
  return close;
};
