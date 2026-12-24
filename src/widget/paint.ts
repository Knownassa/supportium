// Draws the visible part of the page as a small picture, so that a model can see it.
// It is drawn from what the browser knows about the page, not photographed: that needs
// no permission, and it lets us leave things out. What someone typed is never in it, and
// anything inside [data-supportium-private] is a grey box.

const HIDE = '[data-supportium-private]';
const SKIP = 'supportium-chat,script,style,noscript,template,head,[aria-hidden=true][hidden]';
const WIDE = 1024;
const WORDS = 1800;

interface Bit {
  z: number;
  draw: (c: CanvasRenderingContext2D) => void;
}
interface Box { left: number; top: number; right: number; bottom: number }

const clear = (color: string) => color === 'transparent' || /^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(color);
const meet = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
const empty = (b: Box) => b.right - b.left < 1 || b.bottom - b.top < 1;
const round = (c: CanvasRenderingContext2D, r: DOMRect, radius: number) => {
  c.beginPath();
  c.roundRect(r.left, r.top, r.width, r.height, Math.min(radius, r.height / 2, r.width / 2));
};
/** A picture from another website would lock the canvas, so only our own are drawn. */
const ours = (src: string) => /^(data:|blob:)/.test(src) || (URL.canParse(src) && new URL(src).origin === location.origin);

/** marks are the things a bot can point at, with their refs. */
export const paint = (scope: Element, marks: { el: Element; ref: string }[]): string | undefined => {
  const screen: Box = { left: 0, top: 0, right: document.documentElement.clientWidth || innerWidth, bottom: innerHeight };
  const canvas = document.createElement('canvas');
  const scale = Math.min(1.5, WIDE / screen.right);
  canvas.width = Math.round(screen.right * scale);
  canvas.height = Math.round(screen.bottom * scale);
  const c = canvas.getContext('2d');
  if (!c || typeof c.roundRect !== 'function') return;
  const bits: Bit[] = [];
  let words = 0;
  /** What is really in view, and not scrolled away inside a box of its own. */
  const shown = new Set<Element>();

  const inside = (clip: Box, draw: Bit['draw']): Bit['draw'] => (x) => {
    x.save();
    x.beginPath();
    x.rect(clip.left, clip.top, clip.right - clip.left, clip.bottom - clip.top);
    x.clip();
    draw(x);
    x.restore();
  };
  const write = (node: Text, s: CSSStyleDeclaration, z: number, clip: Box) => {
    const range = document.createRange();
    for (const m of node.data.matchAll(/\S+/g)) {
      if (words > WORDS) return;
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const r = range.getBoundingClientRect();
      if (r.bottom < clip.top || r.top > clip.bottom || r.right < clip.left || r.left > clip.right || !r.width) continue;
      words++;
      const said = s.textTransform === 'uppercase' ? m[0].toUpperCase() : m[0];
      bits.push({ z, draw: inside(clip, (x) => {
        x.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        x.fillStyle = clear(s.webkitTextFillColor || s.color) ? s.color : s.webkitTextFillColor || s.color;
        x.textBaseline = 'middle';
        x.fillText(said, r.left, r.top + r.height / 2, r.width + 2);
      }) });
    }
  };

  const walk = (el: Element, z: number, clip: Box) => {
    if (el.matches(SKIP)) return;
    const s = getComputedStyle(el);
    if (s.display === 'none' || Number(s.opacity) < 0.05) return;
    const r = el.getBoundingClientRect();
    const own = Number(s.zIndex);
    if (s.position !== 'static' && own) z += own;
    else if (s.position === 'fixed' || s.position === 'sticky') z += 0.5;
    const seen = s.visibility !== 'hidden' && !empty(meet(r, clip));
    if (seen) {
      shown.add(el);
      if (el.matches(HIDE)) {
        bits.push({ z, draw: inside(clip, (x) => { x.fillStyle = '#8a9699'; round(x, r, 8); x.fill(); }) });
        return;
      }
      const radius = parseFloat(s.borderTopLeftRadius) || 0;
      const back = clear(s.backgroundColor) ? /rgba?\([^)]+\)/.exec(s.backgroundImage.startsWith('none') ? '' : s.backgroundImage)?.[0] : s.backgroundColor;
      const line = parseFloat(s.borderBottomWidth) || 0;
      const sides = [s.borderTopWidth, s.borderLeftWidth].every((w) => parseFloat(w) > 0);
      if (back) bits.push({ z, draw: inside(clip, (x) => { x.fillStyle = back; round(x, r, radius); x.fill(); }) });
      if (line && !clear(s.borderBottomColor))
        bits.push({ z, draw: inside(clip, (x) => {
          x.strokeStyle = s.borderBottomColor;
          x.lineWidth = line;
          if (sides) round(x, r, radius);
          else { x.beginPath(); x.moveTo(r.left, r.bottom - line / 2); x.lineTo(r.right, r.bottom - line / 2); }
          x.stroke();
        }) });
      if (el instanceof HTMLImageElement) {
        const drawn = el.complete && el.naturalWidth > 0 && ours(el.currentSrc || el.src);
        bits.push({ z, draw: inside(clip, (x) => {
          if (drawn) return x.drawImage(el, r.left, r.top, r.width, r.height);
          x.fillStyle = '#d5dcdd'; round(x, r, radius); x.fill();
          x.fillStyle = '#44575b'; x.font = '13px sans-serif'; x.textBaseline = 'top';
          x.fillText(el.alt ? `Picture: ${el.alt.slice(0, 60)}` : 'Picture', r.left + 8, r.top + 8, Math.max(10, r.width - 16));
        }) });
        return;
      }
      if (el instanceof SVGSVGElement) {
        // A sign without words. Its shape says little, that it is there says enough.
        if (r.width <= 60) bits.push({ z, draw: inside(clip, (x) => { x.strokeStyle = s.color; x.lineWidth = 1.6; round(x, new DOMRect(r.left + r.width * 0.2, r.top + r.height * 0.2, r.width * 0.6, r.height * 0.6), 4); x.stroke(); }) });
        return;
      }
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        const button = el instanceof HTMLInputElement && /^(button|submit|reset)$/.test(el.type);
        const tick = el instanceof HTMLInputElement && /^(checkbox|radio)$/.test(el.type);
        const says = button ? el.value : tick ? '' : el instanceof HTMLSelectElement ? 'Choice' : el.value ? '(filled in)' : el.placeholder;
        if (!back && !line) bits.push({ z, draw: inside(clip, (x) => { x.strokeStyle = '#8a9699'; x.lineWidth = 1; round(x, r, tick ? 3 : 4); x.stroke(); }) });
        if (says) bits.push({ z, draw: inside(clip, (x) => { x.font = `${s.fontSize} ${s.fontFamily}`; x.fillStyle = el.value && !button ? '#6b7b7f' : s.color; x.textBaseline = 'middle'; x.fillText(says, r.left + (parseFloat(s.paddingLeft) || 6), r.top + Math.min(r.height / 2, 24), r.width - 10); }) });
        return;
      }
      if (el instanceof HTMLVideoElement || el instanceof HTMLCanvasElement || el instanceof HTMLIFrameElement) {
        bits.push({ z, draw: inside(clip, (x) => { x.fillStyle = '#c3cccd'; round(x, r, radius); x.fill(); }) });
        return;
      }
    }
    const cut = /hidden|clip|auto|scroll/.test(`${s.overflowX}${s.overflowY}`) ? meet(clip, r) : clip;
    if (empty(cut)) return;
    for (const n of el.shadowRoot && !el.matches('supportium-chat') ? el.shadowRoot.childNodes : el.childNodes) {
      if (n instanceof Element) walk(n, z, cut);
      else if (n instanceof Text && s.visibility !== 'hidden' && n.data.trim()) write(n, s, z, cut);
    }
  };

  try {
    // What is behind the part we may show.
    for (let el: Element | null = scope; el; el = el.parentElement) {
      const color = getComputedStyle(el).backgroundColor;
      if (!clear(color)) {
        c.fillStyle = color;
        break;
      }
      c.fillStyle = '#fff';
    }
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.scale(scale, scale);
    walk(scope, 0, screen);
    bits.sort((a, b) => a.z - b.z);
    for (const b of bits) b.draw(c);
    c.font = 'bold 12px sans-serif';
    c.textBaseline = 'middle';
    for (const { el, ref } of marks) {
      if (!shown.has(el)) continue;
      const r = el.getBoundingClientRect();
      const w = c.measureText(ref).width + 8;
      const x = Math.max(0, Math.min(screen.right - w, r.left - 4));
      const y = Math.max(0, r.top - 9);
      c.strokeStyle = '#d4006a';
      c.lineWidth = 1.5;
      c.strokeRect(r.left, r.top, r.width, r.height);
      c.fillStyle = '#d4006a';
      c.fillRect(x, y, w, 16);
      c.fillStyle = '#fff';
      c.fillText(ref, x + 4, y + 8.5);
    }
    for (const q of [0.6, 0.45, 0.3]) {
      const out = canvas.toDataURL('image/jpeg', q);
      if (out.length < 180_000) return out;
    }
  } catch {
    // The names of things are still sent, so the bot goes on without a picture.
  }
};
