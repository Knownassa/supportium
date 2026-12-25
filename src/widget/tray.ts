// Files on their way into a message, and files that are in one.
import type { Attached } from '../core/types.ts';
import { h, ICONS, svg } from './dom.ts';
import { LARGEST, smaller } from './post.ts';
import { clock } from './voice.ts';
import type { Words } from './words.ts';

const MOST = 5;

export interface Going {
  key: number;
  name: string;
  /** Something to look at while it is on its way. */
  look?: string;
  state: 'going' | 'ready' | 'bad';
  why?: string;
  file?: Attached;
}

export const openTray = ({ w, send, drop, changed }: { w: Words; send: (data: Blob, name: string, secs: number) => Promise<Attached>; drop: (id: string) => void; changed: () => void }) => {
  let list: Going[] = [];
  let next = 1;
  const running = new Set<Promise<void>>();
  const el = h('div', { class: 'tray', hidden: true });

  const off = (g: Going) => {
    list = list.filter((x) => x !== g);
    if (g.look) URL.revokeObjectURL(g.look);
    if (g.file) drop(g.file.id);
    draw();
  };
  const draw = () => {
    el.hidden = !list.length;
    el.replaceChildren(...list.map((g) => h('div', { class: `going ${g.state}`, title: g.name },
      g.look ? h('img', { src: g.look, alt: '' }) : svg(ICONS.file),
      h('span', {}, h('b', {}, g.name), h('i', { role: g.state === 'bad' ? 'alert' : 'status' }, g.state === 'going' ? w.checking : g.state === 'bad' ? (g.why ?? '') : w.checked)),
      h('button', { type: 'button', 'aria-label': `${w.remove}: ${g.name}`, onclick: () => off(g) }, svg(ICONS.close)))));
    changed();
  };
  const one = async (g: Going, f: File) => {
    try {
      const data = await smaller(f);
      if (data.size > LARGEST) throw new Error(w.tooLarge);
      g.file = await send(data, f.name || 'picture.png', 0);
      // Taken off while it was on its way.
      if (!list.includes(g)) return drop(g.file.id);
      g.state = 'ready';
      g.name = g.file.name;
    } catch (e) {
      g.state = 'bad';
      g.why = (e as { status?: number }).status || (e as Error).message === w.tooLarge ? (e as Error).message : w.offline;
    }
    draw();
  };
  const add = (files: Iterable<File>) => {
    for (const f of files) {
      if (list.filter((g) => g.state !== 'bad').length >= MOST) {
        list.push({ key: next++, name: f.name, state: 'bad', why: w.tooMany });
        break;
      }
      const g: Going = { key: next++, name: f.name || w.picture, state: 'going', ...(/^image\/(png|jpeg|gif|webp)$/.test(f.type) && { look: URL.createObjectURL(f) }) };
      list.push(g);
      const p: Promise<void> = one(g, f).finally(() => running.delete(p));
      running.add(p);
    }
    draw();
  };
  return {
    el, add,
    get busy() { return running.size > 0; },
    get any() { return list.some((g) => g.state !== 'bad'); },
    /** Waits for what is still on its way, and empties the tray. */
    async collect() {
      await Promise.all(running);
      const files = list.flatMap((g) => g.file ?? []);
      for (const g of list) if (g.look) URL.revokeObjectURL(g.look);
      list = [];
      draw();
      return files;
    },
    /** Puts files back that could not be sent. */
    back(files: Attached[]) {
      list = [...files.map((file): Going => ({ key: next++, name: file.name, state: 'ready', file })), ...list];
      draw();
    },
    clear() {
      for (const g of list) if (g.look) URL.revokeObjectURL(g.look);
      list = [];
      draw();
    },
  };
};

const size = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

/** Shows the files of a message. Each is fetched once, when it is first seen. */
export const openViewer = (root: ShadowRoot, w: Words, get: (id: string) => Promise<Blob>) => {
  const kept = new Map<string, Promise<string>>();
  const blobs = new Map<string, Blob>();
  const blob = async (id: string) => { await at(id); return blobs.get(id)!; };
  const at = (id: string) => {
    let p = kept.get(id);
    if (!p) {
      p = get(id).then((b) => { blobs.set(id, b); return URL.createObjectURL(b); });
      p.catch(() => kept.delete(id));
      kept.set(id, p);
    }
    return p;
  };
  const save = async (f: Attached) => {
    const a = h('a', { href: await at(f.id), download: f.name });
    root.append(a);
    a.click();
    a.remove();
  };
  const large = async (f: Attached, from: HTMLElement) => {
    const src = await at(f.id).catch(() => '');
    if (!src) return;
    const end = () => { removeEventListener('keydown', esc, true); layer.remove(); from.focus(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } };
    const shut = h('button', { type: 'button', 'aria-label': w.close, onclick: end }, svg(ICONS.close));
    const get = h('button', { type: 'button', class: 'get', 'aria-label': `${w.save}: ${f.name}`, onclick: () => void save(f).catch(() => {}) }, svg(ICONS.get));
    // Plain text is shown as it is. The most of it fits here, and the rest is in the file.
    const inside = f.kind === 'text' ? h('pre', { tabindex: '0' }, (await (await blob(f.id)).text()).slice(0, 200_000)) : h('img', { src, alt: f.name });
    const layer = h('div', { class: 'large', role: 'dialog', 'aria-label': f.name, onclick: (e: Event) => e.target === layer && end() }, inside, get, shut);
    addEventListener('keydown', esc, true);
    root.append(layer);
    shut.focus();
  };
  let playing: HTMLAudioElement | null = null;
  const made = new Map<string, HTMLElement>();

  const voice = (f: Attached) => {
    const long = f.secs ?? 1;
    const time = h('i', {}, clock(long));
    // Every voice message has its own look, always the same for the same one.
    let seed = [...f.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
    const bars = Array.from({ length: 28 }, () => { seed = (seed * 16807) % 2147483647; return h('s', { style: `height:${22 + (seed % 78)}%` }); });
    let audio: HTMLAudioElement | null = null;
    const show = (on: boolean) => { play.replaceChildren(svg(on ? ICONS.pause : ICONS.play)); play.setAttribute('aria-label', on ? w.pause : w.play); };
    const play = h('button', { type: 'button', 'aria-label': w.play, onclick: async () => {
      if (!audio) {
        audio = new Audio(await at(f.id).catch(() => ''));
        audio.ontimeupdate = () => {
          time.textContent = clock(audio!.currentTime);
          bars.forEach((b, i) => b.classList.toggle('on', i / bars.length < audio!.currentTime / long));
        };
        audio.onpause = () => show(false);
        audio.onplay = () => show(true);
        audio.onended = () => { time.textContent = clock(long); for (const b of bars) b.classList.remove('on'); };
      }
      if (!audio.paused) return audio.pause();
      playing?.pause();
      playing = audio;
      // A website may not allow sound from here. Then it is saved instead.
      await audio.play().catch(() => save(f));
    } }, svg(ICONS.play));
    return h('div', { class: 'voice' }, play, h('span', { class: 'bars', 'aria-hidden': 'true' }, ...bars), time);
  };
  const show = (f: Attached) => {
    if (f.kind === 'picture') {
      const img = h('img', { alt: f.name, ...(f.width && { width: String(f.width), height: String(f.height) }) });
      const b = h('button', { type: 'button', class: 'pictured', 'aria-label': `${w.openIt}: ${f.name}`, onclick: () => void large(f, b) }, img);
      if (f.width) b.style.aspectRatio = `${f.width} / ${f.height}`;
      at(f.id).then((src) => { img.onerror = () => b.replaceWith(row(f)); img.src = src; }, () => b.replaceWith(row(f)));
      return b;
    }
    return f.kind === 'voice' ? h('div', {}, voice(f), f.words && h('p', { class: 'heard' }, f.words)) : row(f);
  };
  const row = (f: Attached) => h('button', { type: 'button', class: 'filed', 'aria-label': `${f.kind === 'text' ? w.openIt : w.save}: ${f.name}`, onclick: (e: Event) => void (f.kind === 'text' ? large(f, e.currentTarget as HTMLElement) : save(f)).catch(() => {}) }, svg(ICONS.file), h('span', {}, h('b', {}, f.name), h('i', {}, size(f.size))), svg(f.kind === 'text' ? ICONS.eye : ICONS.get));
  return {
    /** The same element each time, so that drawing the chat again does not stop a voice message. */
    show: (f: Attached) => { let el = made.get(f.id); if (!el) made.set(f.id, (el = h('div', { class: 'afile' }, show(f)))); return el; },
    clear() {
      playing?.pause();
      for (const p of kept.values()) void p.then((u) => URL.revokeObjectURL(u), () => {});
      kept.clear();
      blobs.clear();
      made.clear();
    },
  };
};
