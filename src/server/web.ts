import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import type { Listed } from '../core/analytics.ts';
import type { Notice } from '../core/api.ts';
import { RELEASES } from '../core/links.ts';
import type { Skill } from '../core/types.ts';
import { readReleases } from '../core/update.ts';

// Two lists, because a rule for wrapped IPv4 addresses would also match every plain one.
const closed4 = new BlockList();
const closed6 = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) closed4.addSubnet(net, bits, 'ipv4');
// Loopback, addresses that wrap an IPv4 address, private, link-local and multicast.
for (const [net, bits] of [['::', 96], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2002::', 16], ['fc00::', 7], ['fe80::', 9], ['ff00::', 8]] as const) closed6.addSubnet(net, bits, 'ipv6');

/** True for an address that is not on the public internet. */
export const privateIp = (ip: string) => {
  const v4 = ip.replace(/^::ffff:(?=\d+\.)/i, '');
  return isIP(v4) === 4 ? closed4.check(v4, 'ipv4') : closed6.check(ip.replace(/%.*$/, ''), 'ipv6');
};

/** Only public web pages can be imported, also after a redirect. */
export const assertPublic = async (address: string) => {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new Error('That is not a web address.');
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Error('Use a normal https:// address.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!ips.length) throw new Error('That website could not be found.');
  if (ips.some(privateIp)) throw new Error('That address is on a private network.');
  return url;
};

/** An address the owner typed for a service of theirs. On a private network only where one person runs Supportium for themselves. */
export const reachable = async (address: string, anywhere: boolean) => {
  if (anywhere) return new URL(address);
  if (!/^https:/.test(address)) throw new Error('Use an address that starts with https://');
  return assertPublic(address);
};

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…' };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] !== '#') return entities[e.toLowerCase()] ?? m;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  });

// Marks that no page can hold: where words may touch, and where a link begins and ends.
const GAP = '\u0001';
const LINK = '\u0002';
const END = '\u0003';

/** Turns a page into plain text with headings and lists kept. */
export const htmlToText = (html: string) => {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim();
  let main = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|nav|header|footer|form|template|iframe|select)\b[\s\S]*?<\/\1>/gi, ' ');
  main = main.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? main.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ?? main.match(/<body\b[^>]*>([\s\S]*)/i)?.[1] ?? main;
  // Pages often put links and labels side by side with nothing between them. GAP becomes a space between two words, and nothing elsewhere.
  const blocks = decode(
    main
      .replace(/[\s\u0001-\u0003]+/g, ' ')
      .replace(/<(a|button|label|summary|option|dt|dd|th|td|figcaption)\b[^>]*>/gi, (_, t: string) => GAP + (/^a$/i.test(t) ? LINK : ''))
      .replace(/<\/(a|button|label|summary|option|dt|dd|th|td|figcaption)>/gi, (_, t: string) => (/^a$/i.test(t) ? END : '') + GAP)
      .replace(/<\/span>(?=\s*(<[^>]+>\s*)*<span)/gi, GAP)
      .replace(/<h[1-6]\b[^>]*>/gi, '\n\n## ')
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|section|h[1-6]|ul|ol|tr|table|blockquote)>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((l) => l.replace(/(?<=[\p{L}\p{N}.!?)%])[\u0001-\u0003]+(?=[\p{L}\p{N}(])/gu, (m) => (m.includes(GAP) ? m.replace(/\u0002|$/, ' $&') : m)).replaceAll(GAP, '').replace(/\s+/g, ' ').trim());
  // A run of short links is a menu. On a page that has little else, it is what the page is for.
  const menu = blocks.map((l) => l.includes(LINK) && l.length < 160 && !l.replace(/^[-#\s]+/, '').replace(/\u0002[^\u0003]*\u0003/g, '').trim());
  const kept: string[] = [];
  for (let i = 0; i < blocks.length; ) {
    const from = i;
    while (i < blocks.length && (menu[i] || !blocks[i])) i++;
    const run = blocks.slice(from, i);
    if (run.join('').split(LINK).length - 1 < 4) kept.push(...run);
    else kept.push('');
    if (i < blocks.length) kept.push(blocks[i++]);
  }
  const clean = (lines: string[]) => lines
    .join('\n')
    .replace(/[\u0001-\u0003]/g, '')
    .replace(/\n-\s*(?=\n)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const short = clean(kept);
  return { title, body: short.length > 200 ? short : clean(blocks) };
};

/** "Send money | nsave Help" is about sending money. The rest is the name of the website. */
export const ownTitle = (title: string, address: string) => {
  const cut = /^(.{3,}?)\s+[|·•–—-]\s+([^|·•–—]{2,40})$/.exec(title);
  if (!cut || !URL.canParse(address)) return title;
  const host = new URL(address).hostname.replace(/[^a-z0-9]/gi, '').toLowerCase();
  const names = cut[2].toLowerCase().split(/\s+/).map((x) => x.replace(/[^\p{L}\p{N}]/gu, '')).filter((x) => x.length > 2);
  return names.some((x) => host.includes(x) && !/^(help|support|the|www|com|org|docs)$/.test(x)) ? cut[1] : title;
};

/** Fetches the text of a public address, and says where it ended up. */
const fetchText = async (address: string, accept = 'text/html,text/plain') => {
  let url = await assertPublic(address);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'Supportium', accept } });
    const next = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && next) {
      url = await assertPublic(new URL(next, url).href);
      continue;
    }
    if (!res.ok) throw new Error(`That page answered with an error (${res.status}).`);
    const type = res.headers.get('content-type') ?? '';
    if (!/text\/|xml/.test(type)) throw new Error('That address is not a web page.');
    return { url: url.href, type, raw: (await res.text()).slice(0, 3_000_000) };
  }
  throw new Error('That address keeps sending us elsewhere.');
};
export type Fetched = Awaited<ReturnType<typeof fetchText>>;

export const readPage = async (address: string) => {
  const { type, raw } = await fetchText(address);
  const page = /html/.test(type) ? htmlToText(raw) : { title: '', body: raw.trim() };
  if (page.body.length < 40) throw new Error('That page has no text to read. It may be drawn by scripts.');
  return { ...page, title: ownTitle(page.title, address) };
};

const MOST_PAGES = 60;
/** Words that a helpful page has in its address, at the start of a part of it. */
const HELPFUL = /[/_-](help|faqs?|support|question|ship|deliver|return|refund|warrant|contact|about|pric|payment|how-|guide|terms|polic|privacy|size|service)/i;
const NOT_PAGES = /\.(?!html?$|php$|aspx?$)[a-z0-9]{2,5}$|\/(cart|basket|checkout|login|log-in|sign-?in|sign-?up|register|account|wp-admin|wp-json|feed|tag|tags|author|search)(\/|$)/i;

/** The pages of a website: from its own list if it has one, and from its links if not. */
export const findPages = async (address: string, get: (url: string, accept?: string) => Promise<Fetched> = fetchText) => {
  const home = await get(address);
  const { origin, host } = new URL(home.url);
  const bare = host.replace(/^www\./, '');
  const robots = await get(`${origin}/robots.txt`).then((r) => (/html/.test(r.type) ? '' : r.raw), () => '');
  // Only the rules for everyone. A blank line may stand between a name and its rules.
  const closed: RegExp[] = [];
  let ours = false;
  let named = false;
  for (const line of robots.split('\n')) {
    const [, key, value] = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(line) ?? [];
    if (/^user-agent$/i.test(key ?? '')) {
      ours = (named && ours) || /^(\*|supportium)$/i.test(value.trim());
      named = true;
    } else if (key) {
      named = false;
      // A few stars at most, so that no rule takes long to check.
      if (ours && /^disallow$/i.test(key) && value.trim()) closed.push(new RegExp(`^${value.trim().split(/\*+/).slice(0, 4).join('*').replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\$(?!$)/g, '\\$')}`));
    }
  }
  const found = new Set<string>();
  const add = (link: string, from: string) => {
    if (!URL.canParse(link, from)) return;
    const u = new URL(link, from);
    if (!/^https?:$/.test(u.protocol) || u.host.replace(/^www\./, '') !== bare || NOT_PAGES.test(u.pathname)) return;
    if (closed.some((c) => c.test(u.pathname))) return;
    found.add(`${origin}${u.pathname}`);
  };
  const locs = (xml: string) => [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/gi)].map((m) => decode(m[1]));
  const maps = [...robots.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1]);
  const queue = maps.length ? maps : [`${origin}/sitemap.xml`];
  for (let i = 0; i < Math.min(queue.length, 8) && found.size < 2000; i++) {
    const xml = await get(queue[i], 'application/xml,text/xml').then((r) => r.raw, () => '');
    if (/<sitemapindex/i.test(xml)) queue.push(...locs(xml));
    else for (const l of locs(xml)) add(l, origin);
  }
  const links = (page: Fetched) => { for (const m of page.raw.matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"'#]+)/gi)) add(decode(m[1]), page.url); };
  add(home.url, origin);
  links(home);
  if (found.size < 12) for (const u of [...found].filter((x) => x !== home.url).slice(0, 8)) await get(u).then((p) => /html/.test(p.type) && links(p), () => {});
  const depth = (u: string) => new URL(u).pathname.split('/').filter(Boolean).length;
  // The same page often answers with and without a slash at the end.
  const once = new Map<string, string>();
  for (const u of found) if (!once.has(u.replace(/\/$/, ''))) once.set(u.replace(/\/$/, ''), u);
  // The home page first, then its own language, then what helps a visitor, then the short addresses.
  const tongue = /<html[^>]*\slang\s*=\s*["']?([a-z]{2})/i.exec(home.raw)?.[1].toLowerCase();
  const foreign = (u: string) => {
    const l = /^\/([a-z]{2})(?:[-_][a-z]{2,4})?(?=\/|$)/i.exec(new URL(u).pathname)?.[1].toLowerCase();
    return !!tongue && !!l && l !== tongue;
  };
  const start = new URL(home.url).pathname.replace(/\/$/, '');
  const rank = (u: string) => {
    const { pathname } = new URL(u);
    return pathname.replace(/\/$/, '') === start ? -1 : (foreign(u) ? 1000 : 0) + (HELPFUL.test(pathname) ? 0 : 100) + depth(u);
  };
  return [...once.values()].sort((a, b) => rank(a) - rank(b)).slice(0, MOST_PAGES);
};

/** Runs the request behind a skill. The owner chose the address; visitors only fill in the blanks. */
export const callAction = async (skill: Skill, input: Record<string, string>) => {
  const a = skill.action!;
  const filled = a.url.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(input[k] ?? ''));
  const url = new URL(filled);
  const rest = Object.entries(input).filter(([k]) => !a.url.includes(`{${k}}`));
  if (a.method === 'GET') for (const [k, v] of rest) url.searchParams.set(k, v);
  // The token only ever goes to the one address the owner named for it.
  const secret = process.env.SUPPORTIUM_ACTION_ORIGIN === url.origin ? process.env.SUPPORTIUM_ACTION_TOKEN : undefined;
  const res = await fetch(url, {
    method: a.method,
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
    headers: {
      accept: 'application/json, text/plain',
      ...(a.method === 'POST' && { 'content-type': 'application/json' }),
      ...(secret && { authorization: `Bearer ${secret}` }),
    },
    ...(a.method === 'POST' && { body: JSON.stringify(Object.fromEntries(rest)) }),
  });
  const body = (await res.text()).slice(0, 4000);
  return res.ok ? body || 'Done.' : `It did not go through (${res.status}). ${body.slice(0, 300)}`;
};

/** Each service wants the words under its own name. Anything else gets the whole notice. */
export const noticeBody = (address: string, n: Notice) => {
  const host = new URL(address).hostname;
  if (/(^|\.)discord(app)?\.com$/.test(host)) return { content: n.text, allowed_mentions: { parse: [] } };
  if (/(^|\.)(slack\.com|googleapis\.com)$/.test(host)) return { text: n.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') };
  return n;
};

export const sendNotice = async (address: string, notice: Notice) => {
  const res = await fetch(address, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(noticeBody(address, notice)),
  }).catch(() => {
    throw new Error('That address did not answer.');
  });
  if (!res.ok) throw new Error(`That address refused it (${res.status}).`);
};

/** OpenRouter lists what nearly every model costs. Nothing about this Supportium goes with the question. */
export const PRICE_LIST = 'https://openrouter.ai/api/v1/models';
export const findPrices = async (from = PRICE_LIST): Promise<Listed[]> => {
  const res = await fetch(from, { signal: AbortSignal.timeout(15_000) }).catch(() => { throw new Error('OpenRouter did not answer.'); });
  if (!res.ok) throw new Error('OpenRouter did not send its list.');
  const { data } = (await res.json()) as { data?: { id?: string; name?: string; pricing?: Record<string, unknown> }[] };
  // Listed for one token, and easier to read for a million.
  const each = (v: unknown) => (v === undefined || v === null || !(Number(v) >= 0) ? undefined : Math.round(Number(v) * 1e12) / 1e6);
  return (Array.isArray(data) ? data : []).flatMap((m) => {
    const [cost, out, read, write] = ['prompt', 'completion', 'input_cache_read', 'input_cache_write'].map((k) => each(m.pricing?.[k]));
    return m.id && cost !== undefined && out !== undefined ? [{ id: String(m.id), name: String(m.name ?? m.id), in: cost, out, ...(read !== undefined && { read }), ...(write !== undefined && { write }) }] : [];
  });
};

/** The versions of Supportium that are out. The question says nothing about who asks, or which version runs here. */
export const findReleases = async (from = RELEASES) => {
  const res = await fetch(from, { signal: AbortSignal.timeout(15_000), headers: { accept: 'application/vnd.github+json', 'user-agent': 'Supportium' } }).catch(() => { throw new Error('GitHub did not answer. Try again later.'); });
  if (!res.ok) throw new Error(res.status === 403 || res.status === 429 ? 'GitHub gets too many questions from this server right now. Try again in an hour.' : `GitHub answered with an error (${res.status}).`);
  return readReleases(await res.json().catch(() => null));
};
