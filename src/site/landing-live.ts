// What moves on the landing page: the scene that follows the scroll, the face that
// follows the pointer, and a real Supportium bot in the corner.

import { mountChat, type Chat } from '../widget/chat.ts';
import { seedGuide } from './guide-data.ts';
import { team } from './landing.ts';
import { openTab } from './tab.ts';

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
  addEventListener('scroll', soon, { passive: true });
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
