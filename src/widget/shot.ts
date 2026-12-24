// A picture of the page, taken by the browser itself after the visitor allows it, and cut to the part they mean.
import { h } from './dom.ts';
import type { Words } from './words.ts';

export const canShoot = () => typeof navigator.mediaDevices?.getDisplayMedia === 'function' && matchMedia('(hover: hover)').matches;

const jpeg = (c: HTMLCanvasElement) => new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9));

/** hide takes the chat out of the picture and returns a way to bring it back. */
export const shoot = async (root: ShadowRoot, w: Words, hide: () => () => void): Promise<Blob | null> => {
  let stream: MediaStream;
  try {
    // The browser asks which window to show. It offers this one first where it can.
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser' }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' } as DisplayMediaStreamOptions);
  } catch {
    return null;
  }
  const back = hide();
  const still = document.createElement('canvas');
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    // Time for the chat to leave the screen, and for the next frame to come in.
    await new Promise((ok) => setTimeout(ok, 420));
    const scale = Math.min(1, 2400 / video.videoWidth);
    still.width = Math.round(video.videoWidth * scale);
    still.height = Math.round(video.videoHeight * scale);
    still.getContext('2d')!.drawImage(video, 0, 0, still.width, still.height);
  } catch {
    back();
    return null;
  } finally {
    for (const t of stream.getTracks()) t.stop();
  }
  const part = await cut(root, w, still);
  back();
  if (!part) return null;
  const out = document.createElement('canvas');
  out.width = part.w;
  out.height = part.h;
  out.getContext('2d')!.drawImage(still, part.x, part.y, part.w, part.h, 0, 0, part.w, part.h);
  return jpeg(out);
};

/** The visitor drags over the part they mean. One press takes all of it. */
const cut = (root: ShadowRoot, w: Words, still: HTMLCanvasElement) =>
  new Promise<{ x: number; y: number; w: number; h: number } | null>((done) => {
    const hole = h('div', { class: 'hole', hidden: true });
    const stage = h('div', { class: 'stage' }, still, hole);
    const all = h('button', { type: 'button', onclick: () => end({ x: 0, y: 0, w: still.width, h: still.height }) }, w.shotAll);
    const layer = h('div', { class: 'cut', role: 'dialog', 'aria-label': w.shot }, stage, h('div', { class: 'cutbar' }, h('span', {}, w.shotHint), all, h('button', { type: 'button', class: 'quiet', onclick: () => end(null) }, w.cancel)));
    let from: { x: number; y: number } | null = null;
    const end = (part: { x: number; y: number; w: number; h: number } | null) => {
      removeEventListener('keydown', esc, true);
      layer.remove();
      done(part);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); end(null); } };
    const at = (e: PointerEvent) => {
      const r = still.getBoundingClientRect();
      return { x: Math.min(r.width, Math.max(0, e.clientX - r.left)), y: Math.min(r.height, Math.max(0, e.clientY - r.top)) };
    };
    const box = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    stage.addEventListener('pointerdown', (e) => { from = at(e); stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => {
      if (!from) return;
      const b = box(from, at(e));
      hole.hidden = false;
      hole.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`;
    });
    stage.addEventListener('pointerup', (e) => {
      if (!from) return;
      const b = box(from, at(e));
      from = null;
      const k = still.width / still.getBoundingClientRect().width;
      if (b.w < 12 || b.h < 12) { hole.hidden = true; return; }
      end({ x: Math.round(b.x * k), y: Math.round(b.y * k), w: Math.max(1, Math.round(b.w * k)), h: Math.max(1, Math.round(b.h * k)) });
    });
    addEventListener('keydown', esc, true);
    root.append(layer);
    all.focus();
  });
