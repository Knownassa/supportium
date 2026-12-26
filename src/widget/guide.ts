// The second cursor. It travels to each thing, leaves a comment beside it, and
// moves on when the visitor has pressed it. It never presses anything itself.

import type { WalkStep } from '../core/types.ts';
import { faceSvg } from '../core/face.ts';
import { h, svg, ICONS } from './dom.ts';
import { canFrame, frame, roomNow } from './frame.ts';
import { carefulOf, find, labelOf, problemOf } from './page.ts';
import type { Words } from './words.ts';

const ARROW = '<svg viewBox="0 0 28 30" width="28" height="30"><path d="M3.2 2.6 24 12.1c1.4.6 1.3 2.6-.1 3.1l-8 2.6c-.5.2-.9.5-1.1 1l-3.4 7.7c-.6 1.4-2.6 1.2-3-.2L1.1 4.7c-.4-1.4.9-2.7 2.1-2.1Z" fill="var(--c)" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';

export interface GuideState {
  steps: WalkStep[];
  index: number;
}

export class Guide {
  private layer = h('div', { class: 'guide', hidden: true });
  private cursor: HTMLElement;
  private ring = h('div', { class: 'ring' });
  private note = h('div', { class: 'note', role: 'status', 'aria-live': 'polite' });
  /** All around the page, so that nobody wonders whose cursor this is. */
  private edge = h('div', { class: 'edge', 'aria-hidden': 'true' });
  private bar = h('div', { class: 'lead', role: 'status' });
  private state: GuideState | null = null;
  private target: Element | null = null;
  private frame = 0;
  private at = { x: 0, y: 0 };
  private from = { x: 0, y: 0 };
  private began = 0;
  private arrived = false;
  private lookSince = 0;
  private quiet = matchMedia('(prefers-reduced-motion: reduce)');
  private scope: Element;
  private words: Words;
  private save: (s: GuideState | null) => void;
  /** pressed: the visitor pressed Done, and did not only do the last thing on the page. */
  private end: (finished: boolean, pressed: boolean) => void = () => {};
  private said = false;
  /** Called when the visitor leaves a stop that never showed up. */
  private missed: (index: number) => void = () => {};
  /** Called when the visitor would rather have a person at a stop the cursor stays away from. */
  private person: () => void = () => {};
  private lost = false;
  /** The stop now deletes or cancels something. */
  private held = false;
  private checked = 0;
  /** Puts the page back to its own size. */
  private unframe: ((atOnce?: boolean) => void) | null = null;
  /** The owner may leave the page as it is, and have the border only. */
  private shrink: boolean;

  constructor(root: ShadowRoot, scope: Element, words: Words, save: (s: GuideState | null) => void, shrink = true) {
    this.shrink = shrink;
    this.scope = scope;
    this.words = words;
    this.save = save;
    this.cursor = h('div', { class: 'cursor', 'aria-hidden': 'true' }, svg(ARROW), h('span', { class: 'tag' }));
    this.layer.append(this.edge, this.ring, this.cursor, this.note, this.bar);
    root.append(this.layer);
  }

  get running() {
    return !!this.state;
  }

  start(state: GuideState, who: { name: string; color: string; ink: string; /** The brand's colour, for the border. */ tint: string; on: string }, from: { x: number; y: number }, end: (finished: boolean, pressed: boolean) => void, missed: (index: number) => void = () => {}, person: () => void = () => {}) {
    this.stop(false, true);
    this.end = end;
    this.person = person;
    this.missed = missed;
    for (const [el, c, on] of [[this.layer, who.tint, who.on], [this.cursor, who.color, who.ink]] as const) {
      el.style.setProperty('--c', c);
      el.style.setProperty('--on', on);
    }
    this.cursor.querySelector('.tag')!.textContent = who.name;
    this.bar.replaceChildren(svg(faceSvg(who.color), 'pic'), h('b', {}, this.words.guiding(who.name)), h('span', { class: 'steps' }), h('button', { type: 'button', onclick: () => this.stop(false) }, this.words.end));
    this.bar.classList.remove('low');
    this.layer.hidden = false;
    if (canFrame()) {
      // In the browser's top layer it is above everything, and stays its own size.
      this.layer.popover = 'manual';
      this.layer.showPopover();
      if (this.shrink) this.unframe = frame(this.quiet.matches);
    }
    this.fit();
    addEventListener('resize', this.fit);
    this.at = { ...from };
    document.addEventListener('click', this.pressed, true);
    document.addEventListener('change', this.changed, true);
    document.addEventListener('keydown', this.key, true);
    this.go(state);
    this.frame = requestAnimationFrame(this.tick);
  }

  stop(finished: boolean, silent = false) {
    if (!this.state) return;
    if (this.lost && !silent) this.missed(this.state.index);
    this.lost = false;
    this.state = null;
    this.target = null;
    this.save(null);
    this.layer.hidden = true;
    if (this.layer.matches('[popover]')) this.layer.hidePopover();
    this.unframe?.(silent);
    this.unframe = null;
    removeEventListener('resize', this.fit);
    cancelAnimationFrame(this.frame);
    document.removeEventListener('click', this.pressed, true);
    document.removeEventListener('change', this.changed, true);
    document.removeEventListener('keydown', this.key, true);
    if (!silent) this.end(finished, this.said);
    this.said = false;
  }

  private fit = () => {
    this.layer.style.setProperty('--side', `${roomNow()}px`);
  };

  private go(state: GuideState) {
    if (state.index >= state.steps.length) return this.stop(true);
    this.state = state;
    this.save(state);
    this.bar.querySelector('.steps')?.replaceChildren(...(state.steps.length > 1 ? state.steps : []).map((_, i) => h('i', { class: i < state.index ? 'was' : i === state.index ? 'now' : '' })));
    this.target = null;
    this.held = false;
    this.arrived = false;
    this.lookSince = performance.now();
    this.note.classList.remove('in');
    this.ring.classList.remove('in');
  }

  private move = (by: number) => {
    if (!this.state) return;
    if (this.lost && by > 0) this.missed(this.state.index);
    this.lost = false;
    this.go({ ...this.state, index: Math.max(0, this.state.index + by) });
  };

  private key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this.stop(false);
  };
  private pressed = (e: Event) => {
    if (!this.target || !this.state || !e.composedPath().includes(this.target)) return;
    if (this.target.matches('input:not([type=button],[type=submit],[type=checkbox],[type=radio]),select,textarea')) return;
    // Saved before the page can change, so the guide carries on after a full page load.
    this.save({ ...this.state, index: this.state.index + 1 });
    const now = this.state;
    setTimeout(() => this.state === now && this.move(1), 150);
  };
  private changed = (e: Event) => {
    if (!this.target || !e.composedPath().includes(this.target)) return;
    if (this.target.matches('select')) return void this.move(1);
    // A field that is filled in well is done. Pressing Next at the same moment counts once.
    if (!this.target.matches('input:not([type=checkbox],[type=radio]),textarea') || !(this.target as HTMLInputElement).value.trim() || problemOf(this.target)) return;
    const now = this.state;
    setTimeout(() => this.state === now && this.move(1), 150);
  };

  private write(lost: boolean) {
    const { state, words: w } = this;
    if (!state) return;
    const step = state.steps[state.index];
    this.lost = lost;
    const last = state.index === state.steps.length - 1;
    const label = step.target.replace(/^e\d+\|/, '');
    this.note.replaceChildren(
      h('p', {}, lost ? w.lost(label) : step.say),
      h('div', { class: 'row' },
        h('span', { class: 'count' }, state.steps.length > 1 ? w.step(state.index + 1, state.steps.length) : ''),
        state.index > 0 && h('button', { type: 'button', onclick: () => this.move(-1) }, w.back),
        h('button', { type: 'button', class: 'main', onclick: () => { this.said = last; this.move(1); } }, last ? w.done : w.next),
        h('button', { type: 'button', class: 'x', 'aria-label': w.end, onclick: () => this.stop(false) }, svg(ICONS.close)),
      ),
    );
    this.note.classList.add('in');
  }

  /** Here the cursor stops. What comes after this press is not for a guide either. */
  private hold(el: Element) {
    const { state, words: w } = this;
    if (!state || this.held) return;
    this.held = true;
    this.lost = false;
    this.target = null;
    this.ring.classList.remove('in');
    this.note.replaceChildren(
      h('p', {}, w.careful(labelOf(el) || state.steps[state.index].target.replace(/^e\d+\|/, ''))),
      h('div', { class: 'row' },
        h('span', { class: 'count' }),
        state.index > 0 && h('button', { type: 'button', onclick: () => this.move(-1) }, w.back),
        h('button', { type: 'button', class: 'main', onclick: () => this.person() }, w.person),
        h('button', { type: 'button', class: 'x', 'aria-label': w.end, onclick: () => this.stop(false) }, svg(ICONS.close)),
      ),
    );
    this.note.classList.add('in');
  }

  private tick = (now: number) => {
    if (!this.state) return;
    // A site that swaps its views hides or drops the chat with one of them. The page must not stay in the frame.
    if (!this.layer.isConnected || this.layer.checkVisibility?.() === false) {
      this.unframe?.(true);
      this.unframe = null;
      return this.stop(false);
    }
    this.frame = requestAnimationFrame(this.tick);
    if (this.held) return this.place(null);
    const step = this.state.steps[this.state.index];
    // The page may give a button another name while the cursor stands at it.
    if (this.target?.isConnected && now - this.checked > 400) {
      this.checked = now;
      if (carefulOf(this.target)) return this.hold(this.target);
    }
    if (!this.target?.isConnected) {
      const el = find(this.scope, step.target);
      if (el && carefulOf(el)) return this.hold(el);
      if (el) {
        this.target = el;
        this.arrived = false;
        this.began = now;
        this.from = { ...this.at };
        this.note.classList.remove('in');
        const r = el.getBoundingClientRect();
        if (r.top < 120 || r.bottom > innerHeight - 90) el.scrollIntoView({ block: 'center', behavior: this.quiet.matches ? 'auto' : 'smooth' });
      } else {
        this.target = null;
        this.ring.classList.remove('in');
        if (now - this.lookSince > 1500 && !this.note.classList.contains('in')) this.write(true);
        this.place(null);
        return;
      }
    }
    const r = this.target!.getBoundingClientRect();
    const to = { x: r.left + Math.min(r.width * 0.72, r.width - 6), y: r.top + r.height * 0.62 };
    if (!this.arrived) {
      const far = Math.hypot(to.x - this.from.x, to.y - this.from.y);
      const time = this.quiet.matches ? 0 : Math.min(620, 240 + far * 0.4);
      const t = time ? Math.min(1, (now - this.began) / time) : 1;
      const ease = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      // A hand does not move in a straight line.
      const bend = Math.sin(Math.PI * ease) * Math.min(60, far * 0.14);
      const nx = far ? -(to.y - this.from.y) / far : 0;
      const ny = far ? (to.x - this.from.x) / far : 0;
      this.at = { x: this.from.x + (to.x - this.from.x) * ease + nx * bend, y: this.from.y + (to.y - this.from.y) * ease + ny * bend };
      if (t >= 1) {
        this.arrived = true;
        this.ring.classList.add('in');
        this.write(false);
      }
    } else this.at = to;
    this.cursor.style.transform = `translate(${this.at.x - 3}px, ${this.at.y - 3}px)`;
    this.ring.style.transform = `translate(${r.left - 6}px, ${r.top - 6}px)`;
    this.ring.style.width = `${r.width + 12}px`;
    this.ring.style.height = `${r.height + 12}px`;
    const round = parseFloat(getComputedStyle(this.target!).borderTopLeftRadius) || 4;
    this.ring.style.borderRadius = `${Math.min(round + 6, (r.height + 12) / 2)}px`;
    this.place(r);
  };

  /** Puts the comment where it covers neither the target nor the bot's name, inside the screen. */
  private place(r: DOMRect | null) {
    // Without the scroll bar, which would cover the end of the comment, and inside the frame.
    const side = roomNow();
    const bar = this.bar.getBoundingClientRect();
    const wide = this.unframe ? innerWidth - side - (document.body.offsetWidth - document.body.clientWidth) : document.documentElement.clientWidth || innerWidth;
    const w = this.note.offsetWidth;
    const hgt = this.note.offsetHeight;
    let x = wide - w - 20;
    let y = innerHeight - hgt - 96;
    if (r) {
      const spots = [
        { x: this.at.x + 22, y: r.bottom + 34 },
        { x: this.at.x + 22, y: r.top - hgt - 16 },
        { x: r.right + 34, y: r.top + r.height / 2 - 10 },
        { x: r.left - w - 20, y: r.top + r.height / 2 - 10 },
      ];
      const inside = spots
        .map((s) => ({ x: Math.min(Math.max(side + 12, s.x), wide - w - 12), y: Math.min(Math.max(side + 12, s.y), innerHeight - side - hgt - 12) }))
        .filter((s) => s.x + w < r.left - 4 || s.x > r.right + 4 || s.y + hgt < r.top - 4 || s.y > r.bottom + 4);
      const name = { left: this.at.x, right: this.at.x + this.cursor.offsetWidth, top: this.at.y, bottom: this.at.y + this.cursor.offsetHeight };
      const free = inside.filter((s) => s.x + w < bar.left - 8 || s.x > bar.right + 8 || s.y + hgt < bar.top - 8 || s.y > bar.bottom + 8);
      const clear = free.find((s) => s.x + w < name.left || s.x > name.right || s.y + hgt < name.top || s.y > name.bottom - 4) ?? free[0] ?? inside[0];
      if (clear) ({ x, y } = clear);
    }
    this.note.style.transform = `translate(${x}px, ${y}px)`;
    // The notch keeps out of the way of what is being shown, and hangs at the bottom for that long.
    const beside = !r || r.right < bar.left - 12 || r.left > bar.right + 12;
    const high = beside ? innerHeight : r.top - 8;
    const deep = beside ? 0 : r.bottom + 8;
    if (high < 60 && deep < innerHeight - 72) this.bar.classList.add('low');
    else if (high >= 60) this.bar.classList.remove('low');
  }

  destroy() {
    this.stop(false, true);
    this.layer.remove();
  }
}
