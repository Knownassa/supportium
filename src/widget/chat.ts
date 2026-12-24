import type { Door, VisitorConversation, VisitorMessage } from '../core/api.ts';
import type { Pin } from '../core/types.ts';
import { faceSvg, inkOn } from '../core/face.ts';
import { h, ICONS, richText, svg } from './dom.ts';
import { Guide, type GuideState } from './guide.ts';
import { nameable, readPage } from './page.ts';
import { forgetRecording, record, savedRecording } from './record.ts';
import { css } from './styles.ts';
import { watchStuck } from './watch.ts';
import { speak } from './words.ts';

export interface Transport {
  get(path: string, token?: string): Promise<any>;
  post(path: string, body: unknown, token?: string): Promise<any>;
}
export interface Options {
  door: string;
  transport: Transport;
  /** The part of the page the bot may see and point at. */
  scope?: Element;
  /** Where the chat is added. */
  into?: Element;
  /** Fired after every change, for the live demo. */
  onChange?: (c: VisitorConversation) => void;
}

interface Saved {
  id: string;
  token: string;
  guide?: GuideState & { messageId: string };
}

export const mountChat = async ({ door: doorId, transport, scope = document.body, into = document.body, onChange }: Options) => {
  const w = speak();
  const door: Door = await transport.get(`/api/door/${doorId}`);
  const host = document.createElement('supportium-chat');
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  root.append(style);

  const lead = door.bots.find((b) => b.id === door.lead) ?? door.bots[0];
  const bot = (id?: string) => door.bots.find((b) => b.id === id) ?? lead;
  const slot = `supportium:${door.id}`;
  let saved: Saved | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(slot) ?? 'null');
  } catch {
    // Storage can be blocked. The chat still works, it just starts fresh on the next page.
  }
  const keep = () => {
    try {
      if (saved) localStorage.setItem(slot, JSON.stringify(saved));
      else localStorage.removeItem(slot);
    } catch {
      // Same as above.
    }
  };

  let talk: VisitorConversation | null = null;
  let open = false;
  let sending = false;
  let problem = '';
  let pin: Pin | null = null;
  let shown = 0;
  /** Goes out when the answer under way is in. Empty means whatever is in the box by then. */
  let queued: string | null = null;
  let poll = 0;
  let gone = false;

  // ------------------------------------------------------------- frame
  const wrap = h('div', { class: 'wrap' });
  wrap.style.setProperty('--c', lead.color);
  wrap.style.setProperty('--on', inkOn(lead.color));
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const paint = () => {
    const page = document.documentElement.dataset.theme;
    wrap.classList.toggle('dark', door.theme === 'dark' || (door.theme === 'auto' && (page ? page === 'dark' : dark.matches)));
  };
  paint();
  dark.addEventListener('change', paint);

  const pic = (id: string | undefined, gone = false) => svg(faceSvg(bot(id).color), gone ? 'pic gone' : 'pic');
  const dot = h('span', { class: 'dot', hidden: true });
  const launch = h('button', { class: 'launch', type: 'button', 'aria-label': w.open, onclick: () => show(true) }, svg(faceSvg(lead.color)), dot);
  const log = h('div', { class: 'log', role: 'log', 'aria-live': 'polite' });
  const status = h('span', {}, w.online);
  const box = h('textarea', { rows: '1', placeholder: w.type, 'aria-label': w.type, maxlength: '2000' });
  const go = h('button', { class: 'go', type: 'submit', 'aria-label': w.send, disabled: true }, svg(ICONS.send));
  const held = h('div', { class: 'held', hidden: true });
  const bar = h('form', { class: 'bar', onsubmit: (e: Event) => { e.preventDefault(); void send(box.value); } },
    door.guide && h('button', { class: 'tool', type: 'button', title: w.point, 'aria-label': w.point, onclick: () => aim() }, svg(ICONS.point)), box, go);
  const panel = h('section', { class: 'panel', role: 'dialog', 'aria-label': door.name, hidden: true },
    h('header', { class: 'top' }, svg(faceSvg(lead.color), 'pic'),
      h('div', { class: 'who' }, h('b', {}, door.name), status),
      h('button', { class: 'tool', type: 'button', title: w.fresh, 'aria-label': w.fresh, onclick: () => fresh() }, svg(ICONS.fresh)),
      h('button', { class: 'tool', type: 'button', title: w.close, 'aria-label': w.close, onclick: () => show(false) }, svg(ICONS.close))),
    h('div', { class: 'sheet' }, log, held, bar),
    h('div', { class: 'foot' }, `${w.by} `, h('b', {}, 'Supportium')));
  wrap.append(panel, launch);
  root.append(wrap);
  into.append(host);

  box.addEventListener('input', () => {
    go.disabled = !box.value.trim() || sending;
    box.style.height = '42px';
    box.style.height = `${Math.min(120, box.scrollHeight)}px`;
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      void send(box.value);
    }
  });
  panel.addEventListener('keydown', (e) => e.key === 'Escape' && show(false));

  // The eyes follow the visitor's own cursor.
  const watch = (e: PointerEvent) => {
    const r = launch.getBoundingClientRect();
    const dx = e.clientX - r.left - r.width / 2;
    const dy = e.clientY - r.top - r.height / 2;
    const far = Math.hypot(dx, dy) || 1;
    const pull = Math.min(1, far / 220);
    launch.style.setProperty('--ex', `${((dx / far) * 2.6 * pull).toFixed(2)}px`);
    launch.style.setProperty('--ey', `${((dy / far) * 1.8 * pull).toFixed(2)}px`);
  };
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) addEventListener('pointermove', watch, { passive: true });

  // ------------------------------------------------------------- guide
  const guide = new Guide(root, scope, w, (s) => {
    if (!saved) return;
    saved.guide = s && saved.guide ? { ...s, messageId: saved.guide.messageId } : undefined;
    keep();
  });
  const showGuide = (m: VisitorMessage, index = 0) => {
    if (!m.guide || !saved) return;
    saved.guide = { steps: m.guide.steps, index, messageId: m.id };
    const r = launch.hidden ? panel.getBoundingClientRect() : launch.getBoundingClientRect();
    const b = bot(m.botId);
    const again = m.guide.state === 'done';
    guide.start({ steps: m.guide.steps, index }, { name: b.name, color: b.color, ink: inkOn(b.color) }, { x: r.right - 50, y: r.bottom - 50 }, (finished) => {
      const answer = () => (again && !finished ? undefined : call('guided', { messageId: m.id, finished: finished && !again, page: readPage(scope) }));
      // The last press may still be changing the page, so look a moment later.
      setTimeout(answer, finished ? 700 : 0);
      if (finished) setTimeout(() => !gone && !guide.running && show(true), 800);
    }, (i) => {
      // The owner hears about a stop that is not on the page. The visitor's chat stays as it is.
      if (saved) void transport.post(`/api/chat/${saved.id}/lost`, { messageId: m.id, index: i, page: location.pathname }, saved.token).catch(() => {});
    });
    show(false);
  };

  // ------------------------------------------------------------- noticing
  const NUDGED = `supportium:nudged:${door.id}`;
  let tip: HTMLElement | null = null;
  const nudge = (words: string | null, accept?: () => void) => {
    tip?.remove();
    tip = null;
    if (!words) return;
    tip = h('div', { class: 'tip', role: 'status' }, h('p', {}, words),
      h('div', { class: 'row' }, accept && h('button', { class: 'chip main', type: 'button', onclick: () => { nudge(null); accept(); } }, w.helpMe),
        h('button', { class: 'chip', type: 'button', onclick: () => nudge(null) }, accept ? w.later : w.close)));
    wrap.append(tip);
  };
  let unwatch = () => {};
  const nudged = () => {
    try {
      return sessionStorage.getItem(NUDGED);
    } catch {
      return null;
    }
  };
  if (door.stuck && !nudged())
    unwatch = watchStuck(scope, (s) => {
      if (open || guide.running) return;
      try {
        sessionStorage.setItem(NUDGED, '1');
      } catch {
        // Then it may be offered once more on the next page.
      }
      if (s.kind === 'form') return nudge(w.stuckForm, () => { show(true); void send(w.helpForm); });
      nudge(w.stuckPress(s.label), () => { pin = { label: s.label, role: 'button' }; show(true); void send(w.helpPress); });
    });

  // ------------------------------------------------------------- recording
  let stopRecording = () => {};
  const startRecording = async (code: string) => {
    const was = savedRecording();
    try {
      const { name } = await transport.get(`/api/record/${code}`);
      if (gone) return;
      show(false);
      nudge(null);
      unwatch();
      wrap.hidden = true;
      stopRecording();
      stopRecording = record(root, scope, w, { code, name, steps: was?.code === code ? was.steps : [] },
        async (steps) => void (await transport.post(`/api/record/${code}`, { walkthrough: steps })),
        () => { wrap.hidden = false; stopRecording = () => {}; });
    } catch (e) {
      forgetRecording();
      nudge((e as Error).message);
    }
  };

  // ------------------------------------------------------------- talking
  const accept = (c: VisitorConversation, live: boolean) => {
    const before = shown;
    talk = c;
    problem = '';
    draw();
    onChange?.(c);
    const added = c.messages.slice(before).filter((m) => m.from === 'bot' || m.from === 'person');
    if (!open && added.length && !guide.running) dot.hidden = false;
    const m = added.findLast((x) => x.guide);
    if (live && m?.guide?.start && open) setTimeout(() => open && !gone && showGuide(m), 1100);
    clearTimeout(poll);
    if (c.status === 'waiting' || c.status === 'person') poll = window.setTimeout(refresh, open ? 3000 : 12000);
  };
  const refresh = async () => {
    if (gone || !saved) return;
    if (sending) {
      poll = window.setTimeout(refresh, 3000);
      return;
    }
    try {
      accept(await transport.get(`/api/chat/${saved.id}`, saved.token), false);
    } catch (e) {
      if ((e as { status?: number }).status === 404) {
        saved = null;
        talk = null;
        keep();
        draw();
      } else poll = window.setTimeout(refresh, 15000);
    }
  };
  const begin = async () => {
    if (saved) return;
    const r = await transport.post('/api/chat', { door: door.id, page: location.pathname });
    saved = { id: r.conversation.id, token: r.token };
    talk = r.conversation;
    keep();
  };
  const call = async (what: string, body: unknown) => {
    if (sending) return false;
    sending = true;
    problem = '';
    draw();
    try {
      await begin();
      const c = await transport.post(`/api/chat/${saved!.id}/${what}`, body, saved!.token);
      sending = false;
      if (!gone) {
        accept(c, true);
        const next = queued;
        if (next !== null) setTimeout(() => void send(next || box.value));
      }
      queued = null;
      return true;
    } catch (e) {
      sending = false;
      queued = null;
      problem = (e as { status?: number }).status ? (e as Error).message : w.offline;
      draw();
      return false;
    }
  };
  const send = async (words: string) => {
    const said = words.trim();
    if (!said) return;
    if (sending) {
      queued = said === box.value.trim() ? '' : said;
      return;
    }
    const held = pin;
    pin = null;
    box.value = '';
    box.dispatchEvent(new Event('input'));
    talk = talk ?? { id: '', status: 'bot', botId: lead.id, messages: [] };
    talk.messages.push({ id: 'now', from: 'visitor', text: said, at: '', unsure: false, ...(held && { pin: held }) });
    const ok = await call('message', { text: said, page: readPage(scope), ...(held && { pin: held }) });
    if (!ok) {
      talk.messages = talk.messages.filter((m) => m.id !== 'now');
      if (!box.value) box.value = said;
      pin = held;
      box.dispatchEvent(new Event('input'));
      draw();
    }
  };
  const fresh = () => {
    guide.stop(false);
    saved = null;
    talk = null;
    pin = null;
    shown = 0;
    problem = '';
    clearTimeout(poll);
    keep();
    draw();
    box.focus();
  };

  // ------------------------------------------------------------- pointing
  const aim = () => {
    show(false);
    const ring = h('div', { class: 'ring', hidden: true });
    ring.style.setProperty('--c', lead.color);
    const cover = h('div', { class: 'aim' }, ring, h('div', { class: 'hint', role: 'status' }, w.pointing));
    let hit: ReturnType<typeof nameable> = null;
    const under = (e: MouseEvent) => {
      cover.style.pointerEvents = 'none';
      hit = nameable(document.elementFromPoint(e.clientX, e.clientY), scope);
      cover.style.pointerEvents = '';
      ring.hidden = !hit;
      if (!hit) return;
      const r = hit.el.getBoundingClientRect();
      ring.style.cssText += `;transform:translate(${r.left - 6}px,${r.top - 6}px);width:${r.width + 12}px;height:${r.height + 12}px`;
    };
    const finish = () => {
      cover.remove();
      removeEventListener('keydown', esc, true);
      show(true);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && finish();
    cover.addEventListener('pointermove', under);
    cover.addEventListener('click', (e) => {
      under(e);
      if (hit) pin = { label: hit.label, role: hit.role, ...(hit.says && { says: hit.says }) };
      finish();
      draw();
    });
    addEventListener('keydown', esc, true);
    root.append(cover);
  };

  // ------------------------------------------------------------- drawing
  const show = (want: boolean) => {
    if (open === want) return;
    open = want;
    panel.hidden = !want;
    launch.hidden = want;
    wrap.classList.toggle('open', want);
    if (want) {
      nudge(null);
      dot.hidden = true;
      guide.stop(false);
      draw();
      if (matchMedia('(hover: hover)').matches) box.focus();
      if (talk?.status === 'waiting' || talk?.status === 'person') void refresh();
    } else if (!guide.running) launch.focus({ preventScroll: true });
  };

  const formFor = (m: VisitorMessage) => {
    const err = h('span', { class: 'err', role: 'alert' });
    return h('form', { class: 'ask', novalidate: true, onsubmit: (e: Event) => {
      e.preventDefault();
      const f = e.target as HTMLFormElement;
      const values = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v)]));
      const empty = m.form!.fields.find((x) => x.required && !values[x.name]?.trim());
      if (empty) {
        err.textContent = `${empty.label}: ${w.required}`;
        (f.elements.namedItem(empty.name) as HTMLElement).focus();
        return;
      }
      forms.set(m.id, values);
      void call('form', { messageId: m.id, values });
    } },
      ...m.form!.fields.map((f) => {
        const kept = forms.get(m.id)?.[f.name] ?? '';
        const field = f.type === 'long' ? h('textarea', { name: f.name }) : h('input', { name: f.name, type: f.type === 'email' ? 'email' : 'text', inputmode: f.type === 'number' ? 'decimal' : undefined, autocomplete: f.type === 'email' ? 'email' : 'off' });
        field.value = kept;
        field.addEventListener('input', () => forms.set(m.id, { ...forms.get(m.id), [f.name]: field.value }));
        return h('label', {}, f.label, field);
      }),
      err,
      h('button', { class: 'chip main', type: 'submit' }, w.sendForm));
  };
  const forms = new Map<string, Record<string, string>>();

  const extras = (m: VisitorMessage, last: boolean) => {
    const out: Node[] = [];
    if (m.sources?.length)
      out.push(h('span', { class: 'src' }, `${w.from}: `, ...m.sources.flatMap((s, i) => [i ? ', ' : '', /^https?:\/\//.test(s.url) ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title) : s.title])));
    if (m.guide) out.push(h('button', { class: `chip${m.guide.state === 'offered' ? ' main' : ''}`, type: 'button', onclick: () => showGuide(m) }, m.guide.state === 'offered' ? w.show : w.again));
    if (m.confirm?.state === 'asking') {
      out.push(h('button', { class: 'chip main', type: 'button', onclick: () => void call('confirm', { messageId: m.id, yes: true }) }, w.yes));
      out.push(h('button', { class: 'chip', type: 'button', onclick: () => void call('confirm', { messageId: m.id, yes: false }) }, w.no));
    }
    if (!last || sending) return out;
    const asking = m.form && !m.form.sent ? true : m.confirm?.state === 'asking';
    const talking = talk?.status === 'bot' || talk?.status === 'solved';
    if (m.unsure || m.helped === false) {
      if (talking) out.push(h('button', { class: 'chip main', type: 'button', onclick: () => void call('person', {}) }, w.person));
    } else if (m.helped === undefined && !asking && talking && talk!.messages.some((x) => x.from === 'visitor')) {
      out.push(h('button', { class: 'chip', type: 'button', onclick: () => void call('helped', { messageId: m.id, helped: true }) }, w.solved));
      out.push(h('button', { class: 'chip', type: 'button', onclick: () => void call('helped', { messageId: m.id, helped: false }) }, w.stuck));
    }
    return out;
  };

  const draw = () => {
    if (!open) {
      shown = talk?.messages.length ?? 0;
      return;
    }
    const all = talk?.messages ?? [];
    const near = log.scrollHeight - log.scrollTop - log.clientHeight < 120;
    const rows: Node[] = [h('div', { class: 'm' }, pic(lead.id), h('div', { class: 'b' }, richText(door.welcome || w.type)))];
    const lastBot = all.findLastIndex((m) => m.from !== 'note');
    all.forEach((m, i) => {
      const isNew = i >= shown ? ' new' : '';
      if (m.from === 'note') return void rows.push(h('div', { class: `line${isNew}` }, m.text));
      const mine = m.from === 'visitor';
      const next = all[i + 1];
      rows.push(
        h('div', { class: `m${mine ? ' mine' : ''}${m.from === 'person' ? ' human' : ''}${isNew}` },
          m.from === 'bot' && pic(m.botId, next?.from === 'bot' && next.botId === m.botId),
          m.from === 'person' && svg(ICONS.person, 'pic'),
          h('div', { class: 'b' }, m.pin && h('span', { class: 'pin' }, svg(ICONS.point), m.pin.label), richText(m.text))),
      );
      if (m.from !== 'bot') return;
      const more = extras(m, i === lastBot);
      if (more.length) rows.push(h('div', { class: `after${isNew}` }, ...more));
      if (m.form && !m.form.sent) rows.push(formFor(m));
      if (m.helped === true && i === lastBot) rows.push(h('div', { class: 'line' }, w.glad));
      if (m.helped === false && i === lastBot) rows.push(h('div', { class: 'line' }, w.sorry));
    });
    if (sending) rows.push(h('div', { class: 'think' }, pic(talk?.botId), w.thinking(bot(talk?.botId).name)));
    if (problem) rows.push(h('div', { class: 'err', role: 'alert' }, problem));
    if (!all.length && door.quickReplies.length)
      rows.push(h('div', { class: 'quick' }, ...door.quickReplies.map((q) => h('button', { class: 'chip', type: 'button', onclick: () => void send(q) }, q))));
    log.replaceChildren(...rows);
    if (near || all.length !== shown || sending) log.scrollTop = log.scrollHeight;
    shown = all.length;
    status.textContent = talk?.status === 'person' ? w.withPerson : talk?.status === 'waiting' ? w.waiting : door.company && door.company !== door.name ? door.company : w.online;
    held.hidden = !pin;
    if (pin) held.replaceChildren(svg(ICONS.point), h('b', {}, pin.label), ...(door.explain ? [h('button', { class: 'chip', type: 'button', onclick: () => void send(w.whatIs) }, w.whatIs)] : []), h('button', { class: 'tool', type: 'button', 'aria-label': w.close, onclick: () => { pin = null; draw(); } }, svg(ICONS.close)));
    go.disabled = !box.value.trim() || sending;
  };

  // Pick up where the last page left off, including half-way through a guide.
  if (saved) {
    const was = saved.guide;
    await refresh();
    const m = was && (talk as VisitorConversation | null)?.messages.find((x) => x.id === was.messageId);
    if (m && was) showGuide(m, was.index);
  }

  // The dashboard opens the website with a code in the address. It stays out of the history.
  const asked = /^#supportium-record=(\w+)$/.exec(location.hash)?.[1];
  if (asked) history.replaceState(null, '', location.pathname + location.search);
  const recordCode = asked ?? savedRecording()?.code;
  if (recordCode) void startRecording(recordCode);

  return {
    /** Learn a path by watching: each press becomes a stop of the skill behind this code. */
    record: startRecording,
    open: () => show(true),
    close: () => show(false),
    ask: (words: string) => {
      show(true);
      return send(words);
    },
    reset: fresh,
    destroy() {
      gone = true;
      unwatch();
      stopRecording();
      clearTimeout(poll);
      guide.destroy();
      removeEventListener('pointermove', watch);
      dark.removeEventListener('change', paint);
      host.remove();
    },
  };
};
export type Chat = Awaited<ReturnType<typeof mountChat>>;
