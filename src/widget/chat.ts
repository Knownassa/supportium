import type { Door, VisitorConversation, VisitorMessage } from '../core/api.ts';
import type { FaceOf } from '../core/live.ts';
import type { Attached, PageMap, Pin } from '../core/types.ts';
import { faceSvg, initials, inkOn, near } from '../core/face.ts';
import { HOME } from '../core/links.ts';
import { h, ICONS, richText, svg } from './dom.ts';
import { Guide, type GuideState } from './guide.ts';
import { nameable, readPage } from './page.ts';
import { forgetRecording, record, savedRecording } from './record.ts';
import { canShoot, shoot } from './shot.ts';
import { css } from './styles.ts';
import { openTray, openViewer } from './tray.ts';
import { canRecord, clock, startVoice, type Recording } from './voice.ts';
import { watchStuck } from './watch.ts';
import { speak } from './words.ts';

export interface Transport {
  get(path: string, token?: string): Promise<any>;
  /** wrote hears a bot's answer so far, while the bot is still writing it. */
  post(path: string, body: unknown, token?: string, wrote?: (text: string, bot: string) => void): Promise<any>;
  /** Sends a file into a chat. */
  file(path: string, data: Blob, about: { name: string; secs?: number }, token?: string): Promise<Attached>;
  /** Opens a file of a chat. */
  open(path: string, token?: string): Promise<Blob>;
}
export interface Options {
  door: string;
  transport: Transport;
  /** The part of the page the bot may see and point at. */
  scope?: Element;
  /** Where the chat is added. */
  into?: Element;
  /** The chat fills this from the start, in place of the bubble in the corner. */
  fill?: Element;
  /** Off for an app that opens the chat from its own menu, as a page. */
  bubble?: boolean;
  /** Shows a way back at the top of the page. */
  back?: () => void;
  /** Fired after every change, for the live demo. */
  onChange?: (c: VisitorConversation) => void;
}

interface Saved {
  id: string;
  token: string;
  guide?: GuideState & { messageId: string };
}

const JOY = ['🎉', '✨', '💚', '🥳', '⭐', '🙌', '🎊'];

export const mountChat = async ({ door: doorId, transport, scope = document.body, into = document.body, fill, bubble: corner = true, back, onChange }: Options) => {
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
  /** The chat fills a place of its own. There is nothing beside it to show or to point at then. */
  let page = false;
  let leave: (() => void) | undefined;
  let sending = false;
  let hushed = false;
  let problem = '';
  /** The answer that a bot is writing right now, and the bubble it stands in. */
  let draft = { text: '', bot: '' };
  let bubble: HTMLElement | null = null;
  let pin: Pin | null = null;
  let shown = 0;
  /** Goes out when the answer under way is in. Empty means whatever is in the box by then. */
  let queued: string | null = null;
  let poll = 0;
  /** When something last happened in this chat. */
  let moved = 0;
  let gone = false;

  // ------------------------------------------------------------- frame
  const wrap = h('div', { class: 'wrap' });
  // The brand's colour is the chat's. Each bot keeps its own on its face and its cursor.
  let tint = '';
  const crew = h('div', { class: 'crew', 'aria-hidden': 'true' });
  const dye = (color: string) => {
    tint = color;
    wrap.style.setProperty('--c', tint);
    wrap.style.setProperty('--on', inkOn(tint));
    // Everyone who may answer looks over the edge. White is for whoever would vanish on the colour behind them.
    crew.replaceChildren(...[lead, ...door.bots.filter((b) => b.id !== lead.id).slice(0, 2)].map((b) => svg(faceSvg(!near(b.color, tint) ? b.color : near('#ffffff', tint) ? '#2d6e7e' : '#ffffff'))));
  };
  dye(door.color || lead.color);
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const paint = () => {
    const page = document.documentElement.dataset.theme;
    wrap.classList.toggle('dark', door.theme === 'dark' || (door.theme === 'auto' && (page ? page === 'dark' : dark.matches)));
  };
  paint();
  dark.addEventListener('change', paint);

  const pic = (id: string | undefined) => svg(faceSvg(bot(id).color), 'pic');
  // Someone from the team: their picture, or their first letters until it is here.
  const photos = new Map<string, Promise<string>>();
  const human = (f: FaceOf | undefined, cls = 'pic') => {
    if (!f) return svg(ICONS.person, `${cls} human`);
    const el = h('span', { class: `${cls} human`, 'aria-hidden': 'true' }, initials(f.name));
    el.style.background = f.color;
    el.style.color = inkOn(f.color);
    if (f.photo) {
      const key = `${f.id}:${f.photo}`;
      if (!photos.has(key)) photos.set(key, transport.get(`/api/face/${f.id}`).then((r) => String(r.photo ?? ''), () => ''));
      void photos.get(key)!.then((src) => {
        if (!src.startsWith('data:image/')) return;
        const img = h('img', { src, alt: '' });
        // A website may not allow the picture. The letters stay then.
        img.addEventListener('load', () => el.replaceChildren(img));
      });
    }
    return el;
  };
  const known = (id?: string | null) => talk?.people?.find((x) => x.id === id);
  const dot = h('span', { class: 'dot', hidden: true });
  const launch = h('button', { class: 'launch', type: 'button', hidden: !corner, 'aria-label': w.open, onclick: () => show(true) }, svg(faceSvg(lead.color), 'is'), dot);
  const log = h('div', { class: 'log', role: 'log', 'aria-live': 'polite' });
  const status = h('span', {}, w.online);
  const box = h('textarea', { rows: '1', placeholder: w.type, 'aria-label': w.type, maxlength: '2000' });
  const go = h('button', { class: 'go', type: 'submit', 'aria-label': w.send, disabled: true }, svg(ICONS.send));
  const held = h('div', { class: 'held', hidden: true });
  const { takes } = door;
  const tray = openTray({
    w,
    send: async (data, name) => {
      await begin();
      return transport.file(`/api/chat/${saved!.id}/file`, data, { name }, saved!.token);
    },
    drop: (id) => { if (saved) void transport.post(`/api/chat/${saved.id}/drop`, { id }, saved.token).catch(() => {}); },
    changed: () => { if (tray.any && oops.textContent === w.noMic) tellOff(); ready(); },
  });
  const viewer = openViewer(root, w, (id) => transport.open(`/api/chat/${saved!.id}/file/${id}`, saved!.token));
  const kept = h('p', { class: 'kept', hidden: true }, w.trayNote);
  const tool = (icon: string, label: string, press: () => void) => h('button', { class: 'tool', type: 'button', title: label, 'aria-label': label, onclick: press }, svg(icon));
  const picker = h('input', { type: 'file', multiple: true, hidden: true, accept: `image/*,.txt,.log,.csv,.md${takes.documents ? ',.pdf,.docx,.xlsx,.pptx' : ''}`, onchange: () => { tray.add([...(picker.files ?? [])]); picker.value = ''; box.focus(); } });
  const files = takes.pictures || takes.documents;
  const mic = takes.voice && canRecord() && h('button', { class: 'go mic', type: 'button', title: w.voice, 'aria-label': w.voice, onclick: () => void speakUp() }, svg(ICONS.mic));
  /** Something about the file or the voice message, right where they are looking. */
  const oops = h('p', { class: 'oops', role: 'alert', hidden: true });
  /** A line in the input box: what went wrong with it just now. */
  const tellOff = (words = '') => { oops.textContent = words; oops.hidden = !words; };
  const talkbar = h('div', { class: 'talkbar', hidden: true });
  /** What only makes sense with a page around the chat. */
  const beside = [
    takes.pictures && canShoot() && tool(ICONS.shot, w.shot, () => void snap()),
    door.guide && tool(ICONS.point, w.point, () => aim()),
  ].filter((x) => x !== false);
  const bar = h('form', { class: 'bar', onsubmit: (e: Event) => { e.preventDefault(); void send(box.value); } },
    oops, files && tray.el, files && kept, box,
    h('div', { class: 'tools' },
      files && picker, files && tool(ICONS.clip, w.attach, () => picker.click()),
      ...beside, h('span', { class: 'gap' }), mic, go),
    talkbar);
  const head = h('div', { class: 'headpic' }, svg(faceSvg(lead.color), 'pic'));
  const title = h('b', {}, door.name);
  const reach = h('button', { class: 'tool', type: 'button', title: w.person, 'aria-label': w.person, onclick: () => void call('person', {}) }, svg(ICONS.person));
  const stub = h('div', { class: 'stub', hidden: true });
  const again = h('button', { class: 'tool', type: 'button', title: w.fresh, 'aria-label': w.fresh, onclick: () => fresh() }, svg(ICONS.fresh));
  const close = h('button', { class: 'tool', type: 'button', title: w.close, 'aria-label': w.close, onclick: () => show(false) }, svg(ICONS.close));
  const goBack = h('button', { class: 'tool back', type: 'button', title: w.back, 'aria-label': w.back, hidden: true, onclick: () => leave?.() }, svg(ICONS.back));
  const welcome = door.welcome || w.type;
  const panel = h('section', { class: 'panel', role: 'dialog', 'aria-label': door.name, hidden: true },
    h('div', { class: 'hat' },
      h('header', { class: 'top' }, goBack, head,
        h('div', { class: 'who' }, title, status),
        reach, again, close),
      h('div', { class: `hello${welcome.length > 110 ? ' long' : ''}` }, h('div', {}, richText(welcome), crew))),
    h('div', { class: 'sheet' }, stub, log, held, bar, h('div', { class: 'drop', 'aria-hidden': 'true' }, svg(ICONS.file), w.dropHere),
      h('a', { class: 'foot', href: HOME, target: '_blank', rel: 'noopener', 'aria-label': `${w.by} ${w.site}` }, w.by, svg(faceSvg('#3fb6c9')), h('b', {}, 'Supportium'))));
  wrap.append(panel, launch);
  root.append(wrap);
  into.append(host);

  /** Send is there when there is something to send. Until then, its place belongs to the microphone. */
  const ready = () => {
    const some = !!box.value.trim() || tray.any;
    kept.hidden = !tray.any;
    go.disabled = !some || sending;
    if (mic) { mic.hidden = some; go.hidden = !some; }
  };
  ready();
  box.addEventListener('input', () => {
    tellOff();
    ready();
    box.style.height = '40px';
    box.style.height = `${Math.min(140, box.scrollHeight)}px`;
  });
  if (files) {
    box.addEventListener('paste', (e) => {
      const got = [...(e.clipboardData?.files ?? [])];
      // Some programs copy a text and a picture of it. The text is what is meant.
      if (!got.length || e.clipboardData!.getData('text/plain')) return;
      e.preventDefault();
      tray.add(got);
    });
    let over = 0;
    const carries = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    panel.addEventListener('dragenter', (e) => { if (carries(e)) { over++; panel.classList.add('over'); } });
    panel.addEventListener('dragleave', (e) => { if (carries(e) && --over <= 0) { over = 0; panel.classList.remove('over'); } });
    panel.addEventListener('dragover', (e) => { if (carries(e)) e.preventDefault(); });
    panel.addEventListener('drop', (e) => {
      if (!carries(e)) return;
      e.preventDefault();
      over = 0;
      panel.classList.remove('over');
      tray.add([...(e.dataTransfer?.files ?? [])]);
    });
  }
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
  }, door.shrink);
  const showGuide = (m: VisitorMessage, index = 0) => {
    if (!m.guide || !saved || page) return;
    saved.guide = { steps: m.guide.steps, index, messageId: m.id };
    const r = launch.hidden ? panel.getBoundingClientRect() : launch.getBoundingClientRect();
    const b = bot(m.botId);
    const again = m.guide.state === 'done';
    guide.start({ steps: m.guide.steps, index }, { name: b.name, color: b.color, ink: inkOn(b.color), tint, on: inkOn(tint) }, { x: r.right - 50, y: r.bottom - 50 }, (finished, pressed) => {
      // They said it themselves, so no bot has to look whether it worked.
      const answer = () => (again && !finished ? undefined : call('guided', { messageId: m.id, finished: finished && !pressed && !again, page: look() }, pressed));
      // The last press may still be changing the page, so look a moment later.
      setTimeout(answer, finished && !pressed ? 700 : 0);
      if (finished) setTimeout(() => {
        if (gone || guide.running) return;
        show(true);
        // One Done is enough: the chat takes it from there.
        if (pressed) setTimeout(() => log.querySelector<HTMLElement>('.did')?.click(), 420);
      }, 800);
    }, (i) => {
      // The owner hears about a stop that is not on the page. The visitor's chat stays as it is.
      if (saved) void transport.post(`/api/chat/${saved.id}/lost`, { messageId: m.id, index: i, page: location.pathname }, saved.token).catch(() => {});
    }, () => {
      guide.stop(false, true);
      show(true);
      void call('person', {});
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
      if (open || !corner || guide.running) return;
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
    const same = !live && !problem && JSON.stringify(c) === JSON.stringify(talk);
    talk = c;
    problem = '';
    // Looking again must not disturb someone who is typing in a form.
    if (!same) {
      draw();
      onChange?.(c);
    }
    const added = c.messages.slice(before).filter((m) => m.from === 'bot' || m.from === 'person');
    if (!open && added.length && !guide.running) dot.hidden = false;
    // They said yes for the whole chat, so the picture goes out as soon as a bot asks.
    const wants = c.always && c.messages.findLast((x) => x.look?.state === 'asking' && x.look.by === 'bot');
    if (wants && !answered.has(wants.id)) { answered.add(wants.id); setTimeout(() => !gone && void share(wants, true)); }
    const m = added.findLast((x) => x.guide);
    if (live && m?.guide?.start && open) setTimeout(() => open && !gone && showGuide(m), 260);
    clearTimeout(poll);
    if (!same) moved = Date.now();
    if (c.status === 'waiting' || c.status === 'person') poll = window.setTimeout(refresh, open ? 2500 : 10000);
    // Someone on the team can step in while a bot answers. After a quiet quarter of an hour nobody looks any more.
    else if (c.messages.length && Date.now() - moved < 9e5) poll = window.setTimeout(refresh, open && !document.hidden ? 5000 : 20000);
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
    // What they just asked stays on screen while the answer is being written.
    talk = { ...r.conversation, messages: [...r.conversation.messages, ...(talk?.messages ?? []).filter((m) => m.id === 'now')] };
    keep();
  };
  const write = (text: string, by: string) => {
    if (gone || !sending) return;
    const same = draft.text && text && draft.bot === by && bubble?.isConnected;
    draft = { text, bot: by };
    if (!same) return draw();
    const near = log.scrollHeight - log.scrollTop - log.clientHeight < 120;
    bubble!.replaceChildren(richText(text));
    if (near) log.scrollTop = log.scrollHeight;
  };
  /** quiet: nothing is being looked up, so nobody seems to be thinking. */
  const call = async (what: string, body: unknown, quiet = false) => {
    if (sending) return false;
    sending = true;
    hushed = quiet;
    draft = { text: '', bot: '' };
    problem = '';
    draw();
    try {
      await begin();
      const c = await transport.post(`/api/chat/${saved!.id}/${what}`, body, saved!.token, write);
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
  /** Nobody from the team is there: what to say about it. */
  const absent = () => (talk?.id ? talk.away : door.away) ?? null;
  const absence = () => {
    const a = absent();
    return a && h('p', { class: 'away' }, a.until ? w.backThen(new Date(a.until)) : w.away, a.note && h('span', {}, a.note));
  };
  /** What is on the page, in words. A picture of it only goes out after a yes. */
  const look = () => (page ? null : readPage(scope));
  const send = async (words: string, voice?: Attached) => {
    const said = words.trim();
    const typed = said === box.value.trim();
    if (!said && !voice && !tray.any) return;
    if (sending) {
      queued = typed ? '' : said;
      return;
    }
    // What was picked goes along with what is typed, not with a question that was pressed.
    if (typed && tray.busy) {
      sending = true;
      go.disabled = true;
    }
    const along: Attached[] = voice ? [voice] : typed ? await tray.collect() : [];
    sending = false;
    if (!said && !along.length) return void draw();
    const held = pin;
    pin = null;
    box.value = '';
    box.dispatchEvent(new Event('input'));
    talk = talk ?? { id: '', status: 'bot', botId: lead.id, messages: [] };
    talk.messages.push({ id: 'now', from: 'visitor', text: said, at: '', unsure: false, ...(along.length && { files: along }), ...(held && { pin: held }) });
    const ok = await call('message', { text: said, page: look(), ...(page && { alone: true }), ...(along.length && { files: along.map((f) => f.id) }), ...(held && { pin: held }) });
    if (!ok) {
      talk.messages = talk.messages.filter((m) => m.id !== 'now');
      if (!box.value) box.value = said;
      tray.back(along);
      pin = held;
      box.dispatchEvent(new Event('input'));
      draw();
    }
  };
  const fresh = () => {
    guide.stop(false);
    hush();
    tray.clear();
    viewer.clear();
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

  // ------------------------------------------------------------- pictures and voice
  const snap = async () => {
    const shot = await shoot(root, w, () => { wrap.style.visibility = 'hidden'; return () => { wrap.style.visibility = ''; }; });
    if (shot && !gone) tray.add([new File([shot], 'screenshot.jpg', { type: 'image/jpeg' })]);
    if (!gone) box.focus();
  };
  let recording: Recording | null = null;
  /** Ends a recording without sending it. */
  const hush = () => {
    recording?.cancel();
    recording = null;
    talkbar.hidden = true;
    bar.classList.remove('speaking');
  };
  const speakUp = async () => {
    if (recording || sending) return;
    tellOff();
    const time = h('b', { role: 'timer' }, '0:00');
    const wave = h('span', { class: 'wave', 'aria-hidden': 'true' });
    const over = h('button', { class: 'go', type: 'button', title: w.voiceSend, 'aria-label': w.voiceSend, onclick: () => void done() }, svg(ICONS.send));
    const done = async () => {
      const r = recording;
      if (!r) return;
      recording = null;
      over.disabled = true;
      const said = await r.stop();
      wave.replaceChildren(w.checking);
      try {
        await begin();
        const file = await transport.file(`/api/chat/${saved!.id}/file`, said.data, { name: said.name, secs: said.secs }, saved!.token);
        hush();
        await send('', file);
      } catch (e) {
        hush();
        tellOff((e as { status?: number }).status ? (e as Error).message : w.offline);
      }
    };
    try {
      recording = await startVoice((secs, loud) => {
        time.textContent = clock(secs);
        wave.append(h('s', { style: `height:${Math.round(12 + loud * 88)}%` }));
        while (wave.childElementCount > 44) wave.firstElementChild!.remove();
      }, () => void done());
    } catch {
      return tellOff(w.noMic);
    }
    if (gone || !open) return hush();
    talkbar.replaceChildren(tool(ICONS.bin, w.voiceStop, () => { hush(); box.focus(); }), h('i', { class: 'live' }), time, wave, over);
    talkbar.hidden = false;
    bar.classList.add('speaking');
    over.focus();
  };

  // ------------------------------------------------------------- pointing
  const aim = () => {
    show(false);
    const ring = h('div', { class: 'ring', hidden: true });
    ring.style.setProperty('--c', tint);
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

  // ------------------------------------------------------------- who is here
  let facing = '';
  /** The logo turns into the person who joined, and back into the bot when they leave. */
  const turnHead = () => {
    const f = talk?.status === 'person' ? known(talk.person) : undefined;
    const key = f ? `${f.id}:${f.photo}:${f.name}` : '';
    title.textContent = f?.name ?? door.name;
    if (key === facing) return;
    facing = key;
    head.replaceChildren(f ? human(f) : svg(faceSvg(lead.color), 'pic'));
    launch.querySelector('.is')!.replaceWith(f ? human(f, 'is') : svg(faceSvg(lead.color), 'is'));
    launch.setAttribute('aria-label', f ? `${w.open}: ${f.name}` : w.open);
    for (const el of [head, launch.querySelector<HTMLElement>('.is')!]) {
      el.classList.remove('turn');
      void el.offsetWidth;
      el.classList.add('turn');
    }
  };

  // ------------------------------------------------------------- drawing
  const show = (want: boolean) => {
    // A page has no bubble to go back into.
    if (open === want || (page && !want)) return;
    open = want;
    panel.hidden = !want;
    launch.hidden = want || !corner;
    wrap.classList.toggle('open', want);
    if (want) {
      nudge(null);
      dot.hidden = true;
      guide.stop(false);
      draw();
      if (!page && matchMedia('(hover: hover)').matches) box.focus();
      if (saved && talk) void refresh();
    } else {
      hush();
      if (!guide.running && corner) launch.focus({ preventScroll: true });
    }
  };
  /** The same chat, as a page that fills a place, or back in the corner. */
  const place = (where: Element | null, back?: () => void) => {
    guide.stop(false, true);
    nudge(null);
    page = !!where;
    leave = back;
    goBack.hidden = !page || !back;
    close.hidden = page;
    for (const b of beside) b.hidden = page;
    host.toggleAttribute('page', page);
    wrap.classList.toggle('page', page);
    panel.setAttribute('role', page ? 'region' : 'dialog');
    (where ?? into).append(host);
    if (page && open) draw();
    show(page);
  };

  /** The ticket a visitor fills in to reach a person. */
  const ticketFor = (m: VisitorMessage) => {
    const err = h('span', { class: 'err', role: 'alert' });
    const asked = talk?.messages.slice(0, talk.messages.findIndex((x) => x.id === m.id)).findLast((x) => x.from === 'visitor')?.text ?? '';
    const kept = forms.get(m.id) ?? { about: asked.replace(/\*\*/g, '').slice(0, 300) };
    forms.set(m.id, kept);
    const row = (name: string, label: string, el: HTMLInputElement | HTMLTextAreaElement) => {
      el.name = name;
      el.value = kept[name] ?? '';
      el.addEventListener('input', () => forms.set(m.id, { ...forms.get(m.id), [name]: el.value }));
      return h('label', {}, label, el);
    };
    return h('form', { class: 'ask ticket', novalidate: true, onsubmit: (e: Event) => {
      e.preventDefault();
      const v = forms.get(m.id)!;
      const f = e.target as HTMLFormElement;
      const wrong = (['name', 'email', 'about'] as const).find((k) => !v[k]?.trim() || (k === 'email' && !/^\S+@\S+\.\S+$/.test(v[k].trim())));
      if (wrong) {
        err.textContent = wrong === 'email' && v.email?.trim() ? w.badEmail : `${{ name: w.name, email: w.email, about: w.need }[wrong]}: ${w.required}`;
        (f.elements.namedItem(wrong) as HTMLElement).focus();
        return;
      }
      void call('ticket', v);
    } },
      h('b', { class: 'tname' }, w.ticket), absence(),
      row('name', w.name, h('input', { type: 'text', autocomplete: 'name', maxlength: '60' })),
      row('email', w.email, h('input', { type: 'email', autocomplete: 'email', maxlength: '200' })),
      row('about', w.need, h('textarea', { maxlength: '1000' })),
      err,
      h('button', { class: 'chip main', type: 'submit' }, w.makeTicket));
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

  /** The pictures that visitors are asked about. What they see is what goes out. */
  const shots = new Map<string, PageMap>();
  const shotFor = (m: VisitorMessage, again = false) => {
    let page = again ? undefined : shots.get(m.id);
    // A bot gets the names of things drawn on it. A person needs the page as it is.
    if (!page) shots.set(m.id, (page = readPage(scope, m.look!.by === 'bot' ? 'marked' : 'plain')));
    return page;
  };
  const share = (m: VisitorMessage, yes: boolean, always = false) => {
    const page = yes ? shotFor(m) : look();
    return call('look', { messageId: m.id, yes, page, ...(always && { always }) }).then((ok) => { if (ok) { shots.delete(m.id); cards.delete(m.id); } });
  };
  const cards = new Map<string, HTMLElement>();
  const lookFor = (m: VisitorMessage) => {
    const kept = cards.get(m.id);
    if (kept) return kept;
    const img = h('img', { alt: w.lookTitle });
    const note = h('p', {});
    const put = (again = false) => {
      const { picture } = shotFor(m, again);
      img.hidden = !picture;
      if (picture) img.src = picture;
      note.textContent = picture ? w.lookNote : w.lookNone;
    };
    // Its height is only known once it is there, and the buttons are below it.
    img.addEventListener('load', () => { if (log.scrollHeight - log.scrollTop - log.clientHeight < 420) log.scrollTop = log.scrollHeight; });
    put();
    const always = h('input', { type: 'checkbox' });
    const card = h('div', { class: 'ask look', role: 'group', 'aria-label': w.lookTitle }, h('div', { class: 'ltop' }, h('b', {}, w.lookTitle), h('button', { type: 'button', onclick: () => put(true) }, w.lookFresh)), img, note,
      m.look!.by === 'bot' && h('label', {}, always, w.lookAlways),
      h('div', { class: 'row' }, h('button', { class: 'chip main', type: 'button', onclick: () => void share(m, true, always.checked) }, w.lookShare), h('button', { class: 'chip', type: 'button', onclick: () => void share(m, false) }, w.later)));
    cards.set(m.id, card);
    return card;
  };
  /** It worked: emoji fly up from what was pressed, and the bot jumps. Someone who asked for less motion gets the words alone. */
  const party = (from: HTMLElement) => {
    if (!door.cheer || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const all = panel.getBoundingClientRect();
    const at = from.getBoundingClientRect();
    const sky = h('div', { class: 'sky', 'aria-hidden': 'true', style: `--x:${Math.round(at.left - all.left + at.width / 2)}px;--y:${Math.round(at.top - all.top)}px` },
      ...Array.from({ length: 28 }, (_, i) => h('i', { style: `--dx:${Math.round((Math.random() - 0.5) * all.width * 1.15)}px;--up:${-Math.round(90 + Math.random() * Math.max(120, at.top - all.top - 60))}px;--r:${Math.round((Math.random() - 0.5) * 260)}deg;--s:${(0.75 + Math.random() * 0.8).toFixed(2)};--d:${(i % 7) * 45}ms` }, JOY[i % JOY.length])));
    panel.append(sky);
    wrap.classList.remove('joy');
    void wrap.offsetWidth;
    wrap.classList.add('joy');
    setTimeout(() => { sky.remove(); if (!panel.querySelector('.sky')) wrap.classList.remove('joy'); }, 2600);
  };
  /** Questions that were answered by the yes from before. */
  const answered = new Set<string>();

  const done = (m: VisitorMessage, main: boolean) => h('button', { class: `chip${main ? ' main' : ''} did`, type: 'button', onclick: (e: Event) => { party(e.currentTarget as HTMLElement); void call('helped', { messageId: m.id, helped: true }, true); } }, svg(ICONS.check), w.solved);
  const extras = (m: VisitorMessage, last: boolean) => {
    const out: Node[] = [];
    if (m.sources?.length)
      out.push(h('span', { class: 'src' }, h('span', { class: 'mark', role: 'img', 'aria-label': w.from }, svg(ICONS.book)), ...m.sources.map((s) => (/^https?:\/\//.test(s.url) ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title) : h('span', {}, s.title)))));
    if (m.guide && !page) out.push(h('button', { class: `chip${m.guide.state === 'offered' ? ' main' : ''}`, type: 'button', onclick: () => showGuide(m) }, svg(ICONS.point), m.guide.state === 'offered' ? w.show : w.again));
    if (m.confirm?.state === 'asking') {
      out.push(h('button', { class: 'chip main', type: 'button', onclick: () => void call('confirm', { messageId: m.id, yes: true }) }, w.yes));
      out.push(h('button', { class: 'chip', type: 'button', onclick: () => void call('confirm', { messageId: m.id, yes: false }) }, w.no));
    }
    if (!last || sending) return out;
    const asking = (m.form && !m.form.sent) || m.ticket === 'asking' || m.confirm?.state === 'asking' || m.look?.state === 'asking';
    const talking = talk?.status === 'bot' || talk?.status === 'solved';
    if (((m.unsure || m.offer) && !m.ticket && m.helped !== true) || m.helped === false) {
      if (talking && m.offer && m.helped === undefined) out.push(h('p', { class: 'offer' }, m.offer.thing ? w.keepsOff(m.offer.thing) : w.mayBeWrong));
      if (talking) out.push(h('button', { class: 'chip main', type: 'button', onclick: () => void call('person', {}) }, w.person));
      if (talking && m.offer && m.helped === undefined && !asking) out.push(done(m, false));
    } else if (m.helped === undefined && !asking && talking && talk!.messages.some((x) => x.from === 'visitor')) {
      out.push(done(m, m.guide?.state !== 'offered'));
      out.push(h('button', { class: 'chip', type: 'button', onclick: () => void call('helped', { messageId: m.id, helped: false }, true) }, w.stuck));
    }
    return out;
  };

  const draw = () => {
    turnHead();
    if (!open) {
      shown = talk?.messages.length ?? 0;
      return;
    }
    const all = talk?.messages ?? [];
    const near = log.scrollHeight - log.scrollTop - log.clientHeight < 120;
    const rows: Node[] = [];
    wrap.classList.toggle('talking', all.length > 0 || sending);
    again.hidden = !all.length;
    const lastBot = all.findLastIndex((m) => m.from !== 'note');
    // They watched this answer being written, so it does not arrive a second time.
    const watched = !sending && draft.text ? lastBot : -1;
    all.forEach((m, i) => {
      const isNew = i >= shown && i !== watched ? ' new' : '';
      if (m.from === 'note') return void rows.push(h('div', { class: `line${m.personId ? ' came' : ''}${isNew}` }, m.personId && known(m.personId) && human(known(m.personId)), h('span', {}, m.text, known(m.personId)?.position && h('small', {}, known(m.personId)!.position!))));
      const mine = m.from === 'visitor';
      const was = all[i - 1];
      const first = !was || was.from !== m.from || was.botId !== m.botId || was.personId !== m.personId;
      rows.push(
        h('div', { class: `m${mine ? ' mine' : ''}${m.from === 'person' ? ' human' : ''}${isNew}` },
          m.from === 'bot' && first && h('div', { class: 'from' }, pic(m.botId), bot(m.botId).name),
          m.from === 'person' && first && h('div', { class: 'from' }, human(known(m.personId)), h('span', {}, known(m.personId)?.name ?? w.withPerson, known(m.personId)?.position && h('small', {}, known(m.personId)!.position!))),
          h('div', { class: 'b' }, m.pin && h('span', { class: 'pin' }, svg(ICONS.point), m.pin.label), m.text && richText(m.text), ...(m.files ?? []).map(viewer.show))),
      );
      if (m.shared && talk!.always && i === all.findLastIndex((x) => x.shared)) rows.push(h('div', { class: 'after mine' }, h('button', { class: 'chip', type: 'button', onclick: () => void call('look', { stop: true }) }, w.lookStop)));
      if (m.look?.state === 'asking' && !(talk!.always && m.look.by === 'bot') && !sending) rows.push(lookFor(m));
      if (m.from !== 'bot') return;
      const more = extras(m, i === lastBot);
      if (more.length) rows.push(h('div', { class: `after${isNew}` }, ...more));
      if (m.form && !m.form.sent) rows.push(formFor(m));
      if (m.ticket === 'asking') rows.push(ticketFor(m));
      if (m.helped === true && i === lastBot) rows.push(h('div', { class: 'line glad' }, door.cheer && h('button', { class: 'again', type: 'button', 'aria-label': w.party, onclick: (e: Event) => party(e.currentTarget as HTMLElement) }, '🎉'), h('span', {}, w.glad)));
      if (m.helped === false && i === lastBot) rows.push(h('div', { class: 'line' }, w.sorry));
    });
    // A person has nothing to look up, so nobody seems to be thinking.
    if (sending && draft.text && talk?.status !== 'person') {
      // A screen reader hears the answer once, when it is whole.
      rows.push(h('div', { class: 'm draft', 'aria-hidden': 'true' }, h('div', { class: 'from' }, pic(draft.bot), bot(draft.bot).name), (bubble = h('div', { class: 'b' }, richText(draft.text)))));
    } else if (sending && !hushed && talk?.status !== 'person') rows.push(h('div', { class: 'think' }, pic(talk?.botId), w.thinking(bot(talk?.botId).name)));
    const here = talk?.status === 'person' ? known(talk.person) : undefined;
    if (talk?.writing && here) rows.push(h('div', { class: 'think' }, human(here), w.writing(here.name), h('span', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))));
    if (talk?.status === 'waiting' && !sending && absent()) rows.push(absence()!);
    if (problem) rows.push(h('div', { class: 'err', role: 'alert' }, problem));
    if (!all.length && door.quickReplies.length)
      rows.push(h('div', { class: 'quick' }, h('h2', {}, w.askAbout), ...door.quickReplies.map((q) => h('button', { type: 'button', onclick: () => void send(q) }, q, svg(ICONS.next)))));
    log.replaceChildren(...rows);
    if (!sending) draft = { text: '', bot: '' };
    if (near || all.length !== shown || sending) log.scrollTop = log.scrollHeight;
    shown = all.length;
    reach.hidden = sending || talk?.status === 'person' || talk?.status === 'waiting' || !!talk?.messages.some((m) => m.ticket === 'asking');
    stub.hidden = !talk?.ticket || talk.status === 'bot';
    if (talk?.ticket) stub.replaceChildren(h('b', {}, `#${talk.ticket.number}`), h('span', {}, talk.ticket.about || w.ticket, talk.ticket.until && h('small', {}, w.until(new Date(talk.ticket.until)))), h('i', { class: talk.status }, talk.status === 'person' ? (here ? w.withWho(here.name.split(' ')[0]) : w.withPerson) : talk.status === 'solved' ? w.isSolved : w.waitingShort));
    status.textContent = talk?.status === 'person' ? (here ? [here.position, door.company].filter(Boolean).join(', ') || w.online : w.withPerson) : talk?.status === 'waiting' ? (absent()?.until ? w.backAt(new Date(absent()!.until)) : w.waiting) : door.company && door.company !== door.name ? door.company : w.online;
    held.hidden = !pin;
    if (pin) held.replaceChildren(svg(ICONS.point), h('b', {}, pin.label), ...(door.explain ? [h('button', { class: 'chip', type: 'button', onclick: () => void send(w.whatIs) }, w.whatIs)] : []), h('button', { class: 'tool', type: 'button', 'aria-label': w.close, onclick: () => { pin = null; draw(); } }, svg(ICONS.close)));
    ready();
  };

  if (fill) place(fill, back);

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
    /** Fills a place with the chat, such as the Support page of an app. Nothing puts it back in the corner. */
    page: place,
    /** Another main colour, at once. A website gets it with the next page. */
    dye,
    destroy() {
      gone = true;
      unwatch();
      stopRecording();
      hush();
      viewer.clear();
      clearTimeout(poll);
      guide.destroy();
      removeEventListener('pointermove', watch);
      dark.removeEventListener('change', paint);
      host.remove();
    },
  };
};
export type Chat = Awaited<ReturnType<typeof mountChat>>;
