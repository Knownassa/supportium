import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { Skill } from '../core/types.ts';

const privateIp = (ip: string) => {
  const v4 = ip.replace(/^::ffff:/i, '');
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || a >= 224;
  }
  return /^(::1?$|f[cd]|fe[89ab]|ff)/i.test(ip);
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

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…' };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] !== '#') return entities[e.toLowerCase()] ?? m;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  });

/** Turns a page into plain text with headings and lists kept. */
export const htmlToText = (html: string) => {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim();
  let main = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|nav|header|footer|form|template|iframe)\b[\s\S]*?<\/\1>/gi, ' ');
  main = main.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? main.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ?? main.match(/<body\b[^>]*>([\s\S]*)/i)?.[1] ?? main;
  const body = decode(
    main
      .replace(/\s+/g, ' ')
      .replace(/<h[1-6]\b[^>]*>/gi, '\n\n## ')
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|section|h[1-6]|ul|ol|tr|table|blockquote)>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n-\s*(?=\n)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, body };
};

export const readPage = async (address: string) => {
  let url = await assertPublic(address);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'Supportium', accept: 'text/html,text/plain' } });
    const next = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && next) {
      url = await assertPublic(new URL(next, url).href);
      continue;
    }
    if (!res.ok) throw new Error(`That page answered with an error (${res.status}).`);
    const type = res.headers.get('content-type') ?? '';
    if (!/text\/|xhtml/.test(type)) throw new Error('That address is not a web page.');
    const raw = (await res.text()).slice(0, 3_000_000);
    const page = /html/.test(type) ? htmlToText(raw) : { title: '', body: raw.trim() };
    if (page.body.length < 40) throw new Error('That page has no text to read. It may be drawn by scripts.');
    return page;
  }
  throw new Error('That address keeps sending us elsewhere.');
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
