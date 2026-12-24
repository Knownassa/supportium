// While a bot guides, the page steps back into a frame. The page itself keeps its size and
// is only drawn a little smaller, so nothing in it moves to another line. For that time the
// body scrolls instead of the window: things that are fixed to the screen then stay inside
// the frame too. Everything is put back the way it was at the end.

/** The frame around the page, in pixels. The top is taller, because the bot's name is there. */
export interface Room { side: number; top: number }
export const roomNow = (): Room => (innerWidth < 600 ? { side: 7, top: 46 } : { side: 12, top: 48 });

const TIME = 380;
type Saved = [HTMLElement, string, string, string][];
let undoing: (() => void) | undefined;

/** Browsers without a top layer would shrink the guide along with the page. */
export const canFrame = () => typeof HTMLElement.prototype.showPopover === 'function' && document.body?.parentElement === document.documentElement;

export const frame = (calm: boolean): ((at_once?: boolean) => void) | null => {
  undoing?.();
  const html = document.documentElement;
  const { body } = document;
  const wide = innerWidth;
  const s = getComputedStyle(body);
  // A page whose body is a narrow column cannot scroll by its body without looking odd.
  if (body.getBoundingClientRect().width < html.clientWidth * 0.94 || getComputedStyle(html).transform !== 'none') return null;

  const kept: Saved = [];
  const put = (el: HTMLElement, rules: Record<string, string>) => {
    for (const [k, v] of Object.entries(rules)) {
      if (!kept.some(([e, name]) => e === el && name === k)) kept.push([el, k, el.style.getPropertyValue(k), el.style.getPropertyPriority(k)]);
      el.style.setProperty(k, v, 'important');
    }
  };
  const back = () => {
    const y = body.scrollTop;
    for (const [el, k, v, p] of kept.splice(0)) {
      if (v) el.style.setProperty(k, v, p);
      else el.style.removeProperty(k);
    }
    for (const el of [html, body]) if (!el.getAttribute('style')) el.removeAttribute('style');
    scrollTo({ top: y, behavior: 'instant' });
  };

  const top = scrollY;
  const tall = html.scrollHeight;
  const fit = () => {
    const { side, top: head } = roomNow();
    const scale = (innerWidth - 2 * side) / innerWidth;
    return { height: `${Math.floor((innerHeight - head - side) / scale)}px`, transform: `translate(${side}px, ${head}px) scale(${scale})` };
  };
  put(html, { overflow: 'hidden', width: `${wide}px`, height: fit().height, 'min-height': '0', 'max-width': 'none', margin: '0', 'transform-origin': '0 0', transition: 'none', transform: 'translate(0px, 0px) scale(1)', 'scroll-behavior': 'auto' });
  put(body, {
    'box-sizing': 'border-box', height: `calc(100% - ${parseFloat(s.marginTop) + parseFloat(s.marginBottom) || 0}px)`, 'min-height': '0', 'max-height': 'none', 'overflow-x': 'hidden', 'overflow-y': 'auto',
    'scroll-padding-top': getComputedStyle(html).scrollPaddingTop, ...(s.position === 'static' && { position: 'relative' }),
  });
  body.scrollTop = top;
  // Some pages lay themselves out in a way that does not survive this. They keep their size.
  if (Math.abs(body.scrollHeight - tall) > tall * 0.12 + 160) {
    back();
    return null;
  }

  const size = () => put(html, { width: `${innerWidth}px`, ...fit() });
  void html.offsetWidth;
  if (!calm) put(html, { transition: `transform ${TIME}ms cubic-bezier(.3,1.1,.4,1)` });
  put(html, { transform: fit().transform });
  addEventListener('resize', size);

  let timer = 0;
  const end = () => {
    clearTimeout(timer);
    removeEventListener('resize', size);
    undoing = undefined;
    back();
  };
  undoing = end;
  return (atOnce = false) => {
    if (undoing !== end) return;
    if (atOnce || calm) return end();
    put(html, { transform: 'translate(0px, 0px) scale(1)' });
    timer = window.setTimeout(end, TIME);
  };
};
