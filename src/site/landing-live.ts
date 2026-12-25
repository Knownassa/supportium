// What moves on the landing page: the scene that follows the scroll, the face that
// follows the pointer, and a real Supportium bot in the corner.

import { mountChat, type Chat } from '../widget/chat.ts';
import { seedGuide } from './guide-data.ts';
import { REPO, team } from './landing.ts';
import { openTab } from './tab.ts';

const HOUR = 3_600_000;
const CODE = REPO.replace('https://github.com/', 'https://api.github.com/repos/');

/** One fact from GitHub. It allows few calls from one address, so each answer is kept for an hour. */
const fromGitHub = async <T>(name: string, path: string, pick: (r: any) => T | undefined): Promise<T | undefined> => {
  const key = `supportium:${name}`;
  let kept: { n: T; at: number } | null = null;
  try {
    kept = JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch { /* storage may be blocked */ }
  if (kept && Date.now() - kept.at < HOUR) return kept.n;
  try {
    const res = await fetch(CODE + path);
    const n = res.ok ? pick(await res.json()) : undefined;
    if (n === undefined) return kept?.n;
    try {
      localStorage.setItem(key, JSON.stringify({ n, at: Date.now() }));
    } catch { /* storage may be blocked */ }
    return n;
  } catch {
    return kept?.n;
  }
};
/** How many people starred the code. */
const stars = () => fromGitHub('stars', '', (r) => (Number.isInteger(r.stargazers_count) ? r.stargazers_count as number : undefined));
/** The title of the newest release, as it was published. */
const release = () => fromGitHub('release', '/releases/latest', (r) => String(r.name || r.tag_name || '').trim().slice(0, 80) || undefined);

export const startLanding = (page: HTMLElement) => {
  const $ = <T extends HTMLElement>(s: string) => page.querySelector<T>(s)!;
  const $$ = (s: string) => [...page.querySelectorAll<HTMLElement>(s)];
  const scene = $('.scene');
  const hand = $('.hand');
  const giant = $('.giant');
  const steps = $$('[data-story]');
  const grow = $$('[data-grow]');

  // The cursor in the scene goes to whatever the current step talks about.
  const point = () => {
    const at = scene.querySelector<HTMLElement>(`[data-at="${scene.dataset.step}"]`);
    if (!at) return;
    const box = scene.getBoundingClientRect();
    const r = at.getBoundingClientRect();
    hand.style.transform = `translate(${r.left - box.left + r.width * 0.7}px, ${r.top - box.top + r.height * 0.6}px)`;
  };
  const step = (n: number) => {
    if (scene.dataset.step === String(n)) return;
    scene.dataset.step = String(n);
    steps.forEach((s, i) => s.classList.toggle('now', i === n));
    point();
  };

  let queued = false;
  const measure = () => {
    queued = false;
    if (page.hidden) return;
    for (const el of grow) el.style.setProperty('--g', Math.min(1, Math.max(0, el.getBoundingClientRect().top / (innerHeight * 0.75))).toFixed(3));
    giant.style.setProperty('--sink', Math.min(1, scrollY / (innerHeight * 0.8)).toFixed(3));
    // On a wide screen the words pass beside the scene. On a phone they pass under it.
    const line = innerWidth > 900 ? innerHeight * 0.62 : innerHeight * 0.84;
    const past = steps.filter((s) => s.firstElementChild!.getBoundingClientRect().top < line).length;
    step(Math.max(0, past - 1));
  };
  const soon = () => {
    if (!queued) requestAnimationFrame(measure);
    queued = true;
  };
  // Also when the page scrolls inside the guide's frame.
  addEventListener('scroll', soon, { passive: true, capture: true });
  addEventListener('resize', () => { soon(); point(); });
  steps[0].classList.add('now');
  measure();

  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    page.addEventListener('pointermove', (e) => {
      const r = giant.getBoundingClientRect();
      if (r.bottom < 0) return;
      const x = e.clientX - (r.left + r.width * 0.4);
      const y = e.clientY - (r.top + r.height * 0.6);
      const far = Math.hypot(x, y) || 1;
      const by = Math.min(1, far / 260);
      giant.style.setProperty('--ex', `${((x / far) * 3.2 * by).toFixed(2)}px`);
      giant.style.setProperty('--ey', `${((y / far) * 2.4 * by).toFixed(2)}px`);
    }, { passive: true });

  const starred = $$('[data-stars]');
  if (starred.length)
    void stars().then((n) => {
      if (n === undefined) return;
      for (const a of starred) {
        const count = a.querySelector('b')!;
        count.textContent = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
        count.hidden = false;
        a.setAttribute('aria-label', `Star Supportium on GitHub, ${n} so far`);
      }
    });
  const news = page.querySelector('.l-new span');
  if (news) void release().then((title) => { if (title) news.textContent = title; });

  const cast = $$('.cast figure');
  const reply = $('.reply');
  const asks = $$('[data-ask]');
  asks.forEach((b, i) => b.addEventListener('click', () => {
    asks.forEach((x, k) => x.setAttribute('aria-pressed', String(k === i)));
    cast.forEach((x, k) => x.classList.toggle('l-on', k === i));
    reply.style.setProperty('--c', team[i].color);
    reply.style.setProperty('--i', String(i));
    reply.replaceChildren(Object.assign(document.createElement('b'), { textContent: team[i].name }), Object.assign(document.createElement('span'), { textContent: team[i].reply }));
  }));

  for (const b of $$('[data-copy]'))
    b.addEventListener('click', async () => {
      const code = b.previousElementSibling as HTMLElement;
      try {
        await navigator.clipboard.writeText(code.textContent ?? '');
        b.textContent = 'Copied';
      } catch {
        getSelection()?.selectAllChildren(code);
        b.textContent = 'Selected';
      }
      setTimeout(() => (b.textContent = 'Copy'), 1800);
    });

  const live = $('[data-live]');
  const join = $('[data-join]');
  join.addEventListener('click', () => {
    const on = live.classList.toggle('v-on');
    live.querySelector('[data-who]')!.textContent = on ? 'Rupa Akter' : 'Dak';
    live.querySelector('[data-state]')!.textContent = on ? 'With Rupa' : 'Waiting';
    for (const p of live.querySelectorAll<HTMLElement>('.v-came,.v-reply')) p.hidden = !on;
    join.textContent = on ? 'Give it back to Dak' : 'Join as Rupa';
  });

  // The bot lives in this tab only, so an old chat cannot be picked up again.
  try { localStorage.removeItem('supportium:bot_guide'); } catch { /* storage may be blocked */ }
  let chat: Chat | undefined;
  const { transport } = openTab(seedGuide);
  void mountChat({ door: 'bot_guide', transport, scope: page, into: page }).then((c) => (chat = c));
  for (const b of $$('[data-tour]')) b.addEventListener('click', () => void chat?.ask('Show me around'));

  const example = $<HTMLFormElement>('[data-try]');
  const done = $('.b-done');
  example.addEventListener('submit', (e) => {
    e.preventDefault();
    example.reset();
    done.hidden = false;
  });
  example.addEventListener('input', () => (done.hidden = true));
  $('[data-missing]').addEventListener('click', () => void chat?.ask('What is missing on this form?'));

  return { measure };
};
