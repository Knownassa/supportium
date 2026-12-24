// The public help center: articles that the owner marked as public, as plain web pages.
// It returns HTML text, so the server and the demo on the website show the same thing.

import { brandOf } from './brand.ts';
import { HOME } from './links.ts';
import { faceSvg, inkOn } from './face.ts';
import { plainText, rich, type Inline } from './rich.ts';
import type { Store } from './store.ts';
import { clip, search } from './text.ts';
import type { Article, Collection, Settings } from './types.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const short = (id: string) => id.replace(/^[a-z]+_/, '');
const slug = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export const articlePath = (a: Pick<Article, 'id' | 'title'>) => `a/${short(a.id)}/${encodeURIComponent(slug(a.title))}`;
const collectionPath = (c: Pick<Collection, 'id' | 'name'>) => `c/${short(c.id)}/${encodeURIComponent(slug(c.name))}`;

/** Where a visitor can read this article. Empty when it is not public. */
export const helpLink = (s: Settings, a: Article) => (s.help?.on && s.help.base && a.public && a.live ? `${s.help.base}/help/${articlePath(a)}` : '');

const publicOnes = (store: Store) => store.list('articles').filter((a) => a.public && a.live).sort((a, b) => b.used - a.used || a.title.localeCompare(b.title));

const inlines = (parts: Inline[]) =>
  parts.map((p) => {
    if (p.t === 'text') return esc(p.v).replace(/\n/g, '<br>');
    if (p.t === 'link') return `<a href="${esc(p.href)}" rel="noopener">${esc(p.v)}</a>`;
    const tag = { bold: 'strong', code: 'code', em: 'em', del: 'del' }[p.t];
    return `<${tag}>${esc(p.v)}</${tag}>`;
  }).join('');
const wordsOf = (parts: Inline[]) => parts.map((p) => p.v).join('');

/** An article as HTML, and the headings in it. */
export const articleHtml = (body: string) => {
  const heads: { id: string; text: string }[] = [];
  const html = rich(body).map((b) => {
    if (b.t === 'h') {
      const text = wordsOf(b.in);
      const level = b.level <= 2 ? 2 : 3;
      const id = `${slug(text) || 'part'}${heads.some((h) => h.id === slug(text)) ? `-${heads.length}` : ''}`;
      if (level === 2) heads.push({ id, text });
      return `<h${level} id="${esc(id)}">${inlines(b.in)}</h${level}>`;
    }
    if (b.t === 'p') return `<p>${inlines(b.in)}</p>`;
    if (b.t === 'pre') return `<pre><code>${esc(b.v)}</code></pre>`;
    if (b.t === 'hr') return '<hr>';
    if (b.t === 'img') return `<figure><img src="${esc(b.src)}" alt="${esc(b.alt)}" loading="lazy">${b.alt ? `<figcaption>${esc(b.alt)}</figcaption>` : ''}</figure>`;
    if (b.t === 'quote') return b.tone === 'quote' ? `<blockquote>${b.in.map((p) => `<p>${inlines(p)}</p>`).join('')}</blockquote>` : `<div class="call ${b.tone}">${b.in.map((p) => `<p>${inlines(p)}</p>`).join('')}</div>`;
    return `<${b.t}${b.start ? ` start="${b.start}"` : ''}>${b.items.map((x, i) => `<li${b.depth?.[i] ? ` class="in${b.depth[i]}"` : ''}>${inlines(x)}</li>`).join('')}</${b.t}>`;
  }).join('\n');
  return { html, heads };
};

const STYLE = `
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth;scroll-padding-top:24px}
.help{--bg:light-dark(#f6faf8,#071c21);--card:light-dark(#fff,#0f2a30);--ink:light-dark(#0b2328,#eaf4f1);--mute:light-dark(#50686c,#9db4b6);--line:light-dark(#d9e5e1,#1d3d45);--soft:light-dark(#e6f0ed,#143138);color-scheme:light dark;margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font:17px/1.65 "Plus Jakarta Sans Variable","Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Bengali",sans-serif}
.help a{color:inherit}.help :focus-visible{outline:3px solid var(--brand);outline-offset:3px;border-radius:8px}
.help .hero{background:var(--brand);color:var(--on);padding:22px 24px 26px;position:relative}.help .hero .in{position:relative}.help .peek{position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none}.help .peek svg{position:absolute;right:max(24px,calc(50% - 540px));bottom:-46px;width:330px;height:330px}.help .hero.big{padding-bottom:68px;border-radius:0 0 56px 14px}.help .in{width:100%;max-width:1040px;margin:0 auto}
.help .hbar{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:44px}.help .home{display:flex;align-items:center;gap:11px;font-size:18px;font-weight:750;text-decoration:none;letter-spacing:-.01em}.help .home img{display:block;width:auto;height:auto;max-width:min(210px,52vw);max-height:42px;object-fit:contain}.help .home.pic img{padding:7px 13px;box-sizing:content-box;border-radius:16px 16px 5px 16px;background:#fff}.help .site{padding:9px 16px;border-radius:22px;background:color-mix(in srgb,var(--on) 12%,transparent);font-size:15px;font-weight:650;text-decoration:none}
.help h1{margin:52px 0 0;max-width:17ch;font-size:clamp(34px,5.4vw,58px);line-height:1.06;letter-spacing:-.035em;font-weight:760;text-wrap:balance}.help .lead{margin:14px 0 0;max-width:52ch;font-size:19px;opacity:.86}
.help .seek{position:relative;display:flex;align-items:center;margin-top:28px;max-width:640px;height:62px;padding:0 8px 0 22px;border-radius:31px 31px 10px 31px;background:light-dark(#fff,#0b2328);color:var(--ink)}.help .small .seek{margin:14px 0 0;height:50px;max-width:460px}
.help .seek input{flex:1;min-width:0;height:100%;border:0;background:none;color:inherit;font:inherit;outline:none}.help .seek:focus-within{outline:3px solid color-mix(in srgb,var(--on) 55%,transparent);outline-offset:2px}.help .seek button{height:calc(100% - 16px);padding:0 20px;border:0;border-radius:24px 24px 7px 24px;background:var(--ink);color:var(--bg);font:inherit;font-weight:700;font-size:16px;cursor:pointer}
.help .hits{position:absolute;z-index:3;left:0;right:0;top:calc(100% + 8px);margin:0;padding:8px;list-style:none;border-radius:22px;background:light-dark(#fff,#0f2a30);box-shadow:0 18px 50px #04141833}.help .hits:empty{display:none}.help .hits a{display:block;padding:11px 14px;border-radius:15px;text-decoration:none}.help .hits a:hover,.help .hits a:focus-visible{background:var(--soft)}.help .hits b{display:block;line-height:1.35}.help .hits small{display:block;overflow:hidden;color:var(--mute);font-size:14.5px;white-space:nowrap;text-overflow:ellipsis}
.help main{flex:1;padding:40px 24px 80px}.help h2{font-size:25px;line-height:1.25;letter-spacing:-.02em}
.help .shelf .rows{margin-top:-13px}.help .shelf{display:grid;grid-template-columns:minmax(200px,.8fr) 2fr;gap:14px 44px;padding:32px 0;border-top:1.5px solid var(--line)}.help .shelf:first-child{border:0;padding-top:4px}.help .shelf h2{margin:0}.help .shelf h2 a{text-decoration:none}.help .shelf h2 a:hover{text-decoration:underline;text-underline-offset:4px}.help .shelf>div>p{margin:6px 0 0;color:var(--mute);font-size:16px}
.help .rows{margin:0;padding:0;list-style:none}.help .rows a{display:flex;align-items:baseline;gap:18px;padding:13px 18px;margin:0 -18px;border-radius:18px 18px 18px 6px;text-decoration:none;transition:background .16s}.help .rows a:hover{background:var(--card)}.help .rows b{font-weight:650}.help .rows span{flex:1}.help .rows small{display:block;color:var(--mute);font-size:15px;line-height:1.5}.help .rows svg{flex:none;align-self:center;opacity:.5;transition:transform .2s}.help .rows a:hover svg{transform:translateX(4px);opacity:1}
.help .more{display:inline-block;margin-top:10px;font-weight:650}
.help .path{display:flex;flex-wrap:wrap;gap:4px 10px;margin:0 0 18px;font-size:15px;color:var(--mute)}.help .path a{text-underline-offset:3px}
.help .read{display:grid;grid-template-columns:minmax(0,720px) 220px;gap:60px;justify-content:space-between}.help article h1,.help .plain h1{margin:0;max-width:22ch;font-size:clamp(30px,4.2vw,44px);line-height:1.12}.help .about{margin:14px 0 0;color:var(--mute);font-size:19px}.help .when{margin:14px 0 30px;color:var(--mute);font-size:15px}
.help .body h2{margin:44px 0 10px}.help .body h3{margin:30px 0 6px;font-size:19px}.help .body p{margin:0 0 18px}.help .body a{text-decoration-color:var(--brand);text-decoration-thickness:2px;text-underline-offset:4px}.help .body ul,.help .body ol{margin:0 0 20px;padding-left:26px}.help .body li{margin:7px 0;padding-left:5px}.help .body li::marker{font-weight:700}.help .body .in1{margin-left:24px}.help .body .in2{margin-left:48px}.help .body .in3{margin-left:72px}
.help .body figure{margin:26px 0}.help .body img{display:block;max-width:100%;height:auto;border-radius:18px;border:1.5px solid var(--line)}.help .body figcaption{margin-top:9px;font-size:15px;color:var(--mute)}.help .body code{padding:2px 6px;border-radius:7px;background:var(--soft);font-size:.9em}.help .body pre{overflow:auto;margin:0 0 20px;padding:18px 20px;border-radius:18px;background:light-dark(#0b2328,#0f2a30);color:#eaf4f1;font-size:15px;line-height:1.6}.help .body pre code{padding:0;background:none}.help .body hr{margin:36px 0;border:0;border-top:1.5px solid var(--line)}
.help blockquote,.help .call{margin:22px 0;padding:18px 22px;border-radius:22px 22px 22px 7px;background:var(--soft)}.help blockquote p:last-child,.help .call p:last-child{margin:0}.help .call{position:relative;padding-left:58px;background:light-dark(#dff1f5,#123741)}.help .call::before{content:"i";position:absolute;left:21px;top:21px;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:light-dark(#2d6e7e,#3fb6c9);color:light-dark(#fff,#071c21);font-size:14px;font-weight:800;line-height:1}.help .call.tip::before{content:"✓";background:light-dark(#5d7410,#c6de41)}.help .call.warning::before{content:"!";background:light-dark(#b3470f,#ff8a5c)}.help .call.tip{background:light-dark(#edf6c4,#2c3a10)}.help .call.warning{background:light-dark(#ffe5d6,#43240f)}
.help .toc{position:sticky;top:28px;align-self:start;font-size:15.5px}.help .toc b{display:block;margin-bottom:8px}.help .toc a{display:block;padding:6px 0;color:var(--mute);text-decoration:none;line-height:1.4}.help .toc a:hover{color:var(--ink)}
.help .vote{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:48px;padding:20px 24px;border-radius:26px 26px 26px 8px;background:var(--card);border:1.5px solid var(--line)}.help .vote b{margin-right:auto}.help .vote button{min-width:76px;min-height:44px;padding:0 18px;border:1.5px solid var(--line);border-radius:22px;background:none;color:inherit;font:inherit;font-weight:650;cursor:pointer;transition:transform .16s,background .16s}.help .vote button:hover{background:var(--soft)}.help .vote button:active{transform:scale(.96)}
.help .next{margin-top:48px}.help .next h2{margin:0 0 6px;font-size:20px}.help .us{display:flex;align-items:center;gap:20px;margin-bottom:26px;padding-top:26px;border-top:1.5px solid var(--line);color:var(--ink)}.help .us img{flex:none;max-width:120px;max-height:52px;object-fit:contain}.help .us p{margin:2px 0 0;max-width:62ch;color:var(--mute)}.help footer{padding:26px 24px 34px;color:var(--mute);font-size:15px}.help mark{background:color-mix(in srgb,var(--brand) 45%,transparent);color:inherit;border-radius:4px}
@media (max-width:860px){.help .peek{display:none}.help .shelf .rows{margin-top:0}.help .read{grid-template-columns:minmax(0,1fr)}.help .toc{display:none}.help .shelf{grid-template-columns:1fr}.help h1{margin-top:34px}.help .hero.big{padding-bottom:44px;border-radius:0 0 38px 12px}}
@media (prefers-reduced-motion:reduce){.help *{transition:none!important;scroll-behavior:auto!important}}
`;

const ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';

export interface HelpPage {
  status: number;
  title: string;
  about: string;
  /** What goes inside body. */
  html: string;
  /** Tells search engines what this is. */
  data?: Record<string, unknown>;
  /** The address of this page inside the help center. */
  path: string;
}

/** One page of the help center. at is where it lives, such as "/help". */
export const helpPage = (store: Store, s: Settings, path: string, q = '', at = '/help'): HelpPage | null => {
  const h = s.help;
  if (!h?.on) return null;
  const look = brandOf(s);
  const all = publicOnes(store);
  const shelves = store.list('collections').sort((a, b) => a.order - b.order).map((c) => ({ c, list: all.filter((a) => a.collectionId === c.id) })).filter((x) => x.list.length);
  const loose = all.filter((a) => !shelves.some((x) => x.c.id === a.collectionId));
  const site = s.origins[0] ?? '';
  const rows = (list: Article[]) => `<ul class="rows">${list.map((a) => `<li><a href="${at}/${articlePath(a)}"><span><b>${esc(a.title)}</b>${a.about ? `<small>${esc(a.about)}</small>` : ''}</span>${ARROW}</a></li>`).join('')}</ul>`;
  const wrap = (hero: string, main: string, big = false) => `<div class="help" style="--brand:${look.color};--on:${inkOn(look.color)}">
<header class="hero ${big ? 'big' : 'small'}">${big && h.door ? `<div class="peek">${faceSvg('#ffffff')}</div>` : ''}<div class="in"><div class="hbar"><a class="home${look.plate && look.logo ? ' pic' : ''}" href="${at}"${look.nameless ? ` aria-label="${esc(h.title)}"` : ''}>${look.logo ? `<img src="${esc(look.logo)}" alt="">` : ''}${look.nameless ? '' : esc(h.title)}</a>${site ? `<a class="site" href="${esc(site)}">${esc(new URL(site).hostname.replace(/^www\./, ''))}</a>` : ''}</div>
${hero}<form class="seek" role="search" action="${at}"><input name="q" type="search" value="${esc(q)}" placeholder="Search for an answer" aria-label="Search for an answer" autocomplete="off"><button>Search</button><ul class="hits"></ul></form></div></header>
<main><div class="in">${main}</div></main>
<footer><div class="in">${look.line || look.logo ? `<div class="us">${look.logo ? `<img src="${esc(look.logo)}" alt="">` : ''}<div><b>${esc(s.company || h.title)}</b>${look.line ? `<p>${esc(look.line)}</p>` : ''}</div></div>` : ''}Powered by <a href="${HOME}">Supportium</a></div></footer></div>`;
  const [kind, id] = path.replace(/^\/+/, '').split('/');

  if (q.trim() && !kind) {
    const seen = new Set<string>();
    const found = search(all, q.slice(0, 200), 20).filter((p) => !seen.has(p.article.id) && seen.add(p.article.id));
    return {
      status: 200, title: `${q.slice(0, 60)}, ${h.title}`, about: '', path: '',
      html: wrap('', `<div class="plain"><h1>${found.length ? `${count(found.length, 'answer')} for “${esc(q.slice(0, 80))}”` : `Nothing matches “${esc(q.slice(0, 80))}”`}</h1>${found.length ? `<div style="margin-top:24px">${rows(found.map((p) => ({ ...p.article, about: p.article.about || clip(plainText(p.text).replace(/\s+/g, ' '), 150) })))}</div>` : `<p class="about">Try other words${h.door ? ', or ask in the chat' : ''}.</p>`}</div>`),
    };
  }
  if (kind === 'a') {
    const a = all.find((x) => short(x.id) === id);
    if (a) {
      const { html, heads } = articleHtml(a.body);
      const c = shelves.find((x) => x.c.id === a.collectionId);
      const near = (c?.list ?? loose).filter((x) => x.id !== a.id).slice(0, 4);
      const about = a.about || clip(plainText(a.body).replace(/\s+/g, ' '), 155);
      return {
        status: 200, title: `${a.title}, ${h.title}`, about, path: articlePath(a),
        data: { '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: about, dateModified: a.updatedAt, datePublished: a.createdAt, publisher: { '@type': 'Organization', name: s.company || h.title } },
        html: wrap('', `<div class="read"><article><nav class="path" aria-label="Where you are"><a href="${at}">${esc(h.title)}</a>${c ? `<span>/</span><a href="${at}/${collectionPath(c.c)}">${esc(c.c.name)}</a>` : ''}</nav>
<h1>${esc(a.title)}</h1>${a.about ? `<p class="about">${esc(a.about)}</p>` : ''}<p class="when">Updated <time datetime="${a.updatedAt}">${new Date(a.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time></p>
<div class="body">${html}</div>
<div class="vote" data-vote="${esc(a.id)}"><b>Did this help?</b><button type="button" value="yes">Yes</button><button type="button" value="no">No</button></div>
${near.length ? `<section class="next"><h2>${c ? `More in ${esc(c.c.name)}` : 'Read next'}</h2>${rows(near)}</section>` : ''}</article>
${heads.length > 1 ? `<nav class="toc" aria-label="On this page"><b>On this page</b>${heads.map((x) => `<a href="#${esc(x.id)}">${esc(x.text)}</a>`).join('')}</nav>` : ''}</div>`),
      };
    }
  }
  if (kind === 'c') {
    const x = shelves.find((y) => short(y.c.id) === id);
    if (x)
      return {
        status: 200, title: `${x.c.name}, ${h.title}`, about: x.c.about, path: collectionPath(x.c),
        html: wrap('', `<div class="plain"><nav class="path" aria-label="Where you are"><a href="${at}">${esc(h.title)}</a></nav><h1>${esc(x.c.name)}</h1>${x.c.about ? `<p class="about">${esc(x.c.about)}</p>` : ''}<div style="margin-top:26px">${rows(x.list)}</div></div>`),
      };
  }
  if (kind)
    return { status: 404, title: `Not found, ${h.title}`, about: '', path: '', html: wrap('', `<div class="plain"><h1>This page is not here</h1><p class="about">It may have moved. Search for it above, or start from <a href="${at}">the first page</a>.</p></div>`) };

  const shelf = (title: string, about: string, list: Article[], href = '') => `<section class="shelf"><div><h2>${href ? `<a href="${href}">${esc(title)}</a>` : esc(title)}</h2>${about ? `<p>${esc(about)}</p>` : ''}</div><div>${rows(href ? list.slice(0, 6) : list)}${list.length > 6 && href ? `<a class="more" href="${href}">All ${list.length} articles</a>` : ''}</div></section>`;
  return {
    status: 200, title: h.title, about: h.intro, path: '',
    html: wrap(`<h1>${esc(h.intro || 'How can we help?')}</h1>`, all.length
      ? shelves.map((x) => shelf(x.c.name, x.c.about, x.list, `${at}/${collectionPath(x.c)}`)).join('') + (loose.length ? shelf(shelves.length ? 'More answers' : 'Articles', '', loose) : '')
      : '<div class="plain"><h1>The first articles are on their way</h1></div>', true),
  };
};

/** The first few answers while someone types. */
export const helpHits = (store: Store, s: Settings, q: string, at = '/help') => {
  if (!s.help?.on || !q.trim()) return [];
  const seen = new Set<string>();
  return search(publicOnes(store), q.slice(0, 200), 12).filter((p) => !seen.has(p.article.id) && seen.add(p.article.id)).slice(0, 5)
    .map((p) => ({ title: p.article.title, about: p.article.about || clip(plainText(p.text).replace(/\s+/g, ' '), 110), href: `${at}/${articlePath(p.article)}` }));
};

/** A reader said whether an article helped. */
export const helpVote = (store: Store, s: Settings, id: string, yes: boolean) => {
  const a = store.get('articles', id);
  if (!s.help?.on || !a?.public || !a.live) return false;
  const votes = a.votes ?? { yes: 0, no: 0 };
  // updatedAt stays, because the words are the same.
  store.put('articles', { ...a, votes: { ...votes, [yes ? 'yes' : 'no']: votes[yes ? 'yes' : 'no'] + 1 } });
  return true;
};

export const helpStyle = STYLE;

/** Search while you type, and the two buttons under an article. Runs in the reader's browser. */
export const helpScript = (root: Document | ShadowRoot, ask: (q: string) => Promise<{ title: string; about: string; href: string }[]>, vote: (id: string, yes: boolean) => void) => {
  const box = root.querySelector<HTMLInputElement>('.seek input');
  const hits = root.querySelector<HTMLElement>('.hits');
  let turn = 0;
  box?.addEventListener('input', () => {
    const mine = ++turn;
    setTimeout(async () => {
      if (mine !== turn || !hits) return;
      const found = box.value.trim().length > 1 ? await ask(box.value).catch(() => []) : [];
      if (mine !== turn) return;
      hits.replaceChildren(...found.map((f) => {
        const li = document.createElement('li');
        const a = Object.assign(document.createElement('a'), { href: f.href });
        a.append(Object.assign(document.createElement('b'), { textContent: f.title }), Object.assign(document.createElement('small'), { textContent: f.about }));
        li.append(a);
        return li;
      }));
    }, 160);
  });
  root.addEventListener('click', (e) => { if (!(e.target as Element).closest?.('.seek')) hits?.replaceChildren(); });
  root.querySelector('.vote')?.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    const row = b?.parentElement;
    if (!b || !row) return;
    vote(row.dataset.vote!, b.value === 'yes');
    row.replaceChildren(Object.assign(document.createElement('b'), { textContent: b.value === 'yes' ? 'Good to know, thank you.' : 'Thank you. We will look at this article again.' }));
  });
};
