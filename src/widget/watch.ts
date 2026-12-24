// Notices when someone is stuck, without telling anyone. It counts presses and refused
// forms in the visitor's own browser. Nothing leaves the page unless they accept help.

import { labelOf } from './page.ts';

const PRESSES = 4;
const WITHIN = 3000;

export type Stuck = { kind: 'form' } | { kind: 'press'; label: string };

/** Calls back once, the first time the visitor seems stuck. Returns a way to stop watching. */
export const watchStuck = (scope: Element, tell: (s: Stuck) => void) => {
  let last: { el: Element; label: string; times: number[] } | null = null;
  let refused = 0;
  let refusedAt = 0;
  const stop = () => {
    scope.removeEventListener('click', press, true);
    scope.removeEventListener('invalid', refuse, true);
  };
  const found = (s: Stuck) => {
    stop();
    tell(s);
  };
  const press = (e: Event) => {
    const el = (e.composedPath()[0] as Element | undefined)?.closest?.('button,[role=button],a[href],input[type=submit],input[type=button]');
    if (!el || el.closest('[data-supportium-private],supportium-chat')) return;
    const now = performance.now();
    const label = labelOf(el);
    // The page may draw a new button in the same place, so the name counts too.
    if (!last || (last.el !== el && last.label !== label)) last = { el, label, times: [] };
    last.times = [...last.times.filter((t) => now - t < WITHIN), now];
    // Plus, Next and the like are meant to be pressed many times.
    if (last.times.length >= PRESSES && label.length > 1 && !/^(next|previous|back|add|more|plus|minus|up|down|\+|-|পরের|আগের)/i.test(label)) found({ kind: 'press', label });
  };
  const refuse = (e: Event) => {
    if ((e.target as Element).closest('[data-supportium-private]')) return;
    const now = performance.now();
    // A form turns down all its fields at once: that is one refusal.
    if (now - refusedAt > 400) refused++;
    refusedAt = now;
    if (refused >= 2) found({ kind: 'form' });
  };
  scope.addEventListener('click', press, true);
  scope.addEventListener('invalid', refuse, true);
  return stop;
};
