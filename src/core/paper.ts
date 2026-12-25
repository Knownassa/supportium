// Turns a document into articles: what it says, in the plain form that articles have, cut where its headings are.

import { MOST_ROWS, type Piece } from './office.ts';

/** One run of letters on a page of a PDF. y grows upwards. */
export interface Ink { text: string; x: number; y: number; width: number; size: number }
export interface Part { title: string; body: string }

/** The longest an article may be. */
const LONGEST = 60_000;
const MOST = 60;
/** Word's own bullets come as letters of a symbol font. */
const BULLET = /^\s*(?:[•◦▪●■‣∙·*–—-]\s+|[\uf000-\uf0ff]\s*)(?=\S)/;

const median = (all: number[]) => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;

interface Line { text: string; x: number; y: number; size: number; /** How many letters have that size. */ most: number; end: number }

/** Puts the letters of one page into lines, in the order the file has them. */
const toLines = (page: Ink[]): Line[] => {
  const lines: Line[] = [];
  for (const i of page) {
    // An empty run is the gap between two others, and its width says nothing.
    if (!i.text.trim()) continue;
    const last = lines.at(-1);
    const gap = last ? i.x - last.end : 0;
    if (last && Math.abs(last.y - i.y) < Math.max(last.size, i.size) * 0.5 && gap > -i.size) {
      // A wide gap is the next cell of a table.
      last.text += gap > i.size * 1.2 && !BULLET.test(`${last.text} x`) ? ` | ${i.text.trimStart()}` : (gap > i.size * 0.12 && !/\s$/.test(last.text) && !/^\s/.test(i.text) ? ' ' : '') + i.text;
      last.end = i.x + i.width;
      if (i.text.length > last.most) { last.size = i.size; last.most = i.text.length; }
    } else lines.push({ text: i.text, x: i.x, y: i.y, size: i.size, most: i.text.length, end: i.x + i.width });
  }
  return lines.map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() })).filter((l) => l.text);
};

/** The words of a PDF as pieces: headings by the size of their letters, lines joined into paragraphs. */
export const fromPages = (pages: Ink[][]): Piece[] => {
  const all = pages.map(toLines);
  // What stands at the top or the bottom of nearly every page is not part of the text.
  const edges = new Map<string, number>();
  const plain = (s: string) => s.replace(/\d+/g, '#');
  // Such a line stands apart from the text, alone or with one other.
  const apart = (p: Line[]) => { const n = p.findIndex((l, i) => i + 1 < p.length && Math.abs(l.y - p[i + 1].y) > l.size * 1.7); return n === 0 || n === 1 ? p.slice(0, n + 1) : []; };
  const edge = (p: Line[]) => new Set((p.length < 6 ? [] : [...apart(p), ...apart(p.toReversed())]).map((l) => `${plain(l.text)}@${Math.round(l.y / 6)}`));
  for (const p of all) for (const k of edge(p)) edges.set(k, (edges.get(k) ?? 0) + 1);
  const often = Math.max(3, all.length * 0.6);
  const kept = all.map((p) => {
    const at = edge(p);
    return p.filter((l) => {
      const k = `${plain(l.text)}@${Math.round(l.y / 6)}`;
      return !(at.has(k) && edges.get(k)! >= often) && !/^(page\s*)?\d{1,4}(\s*(of|\/)\s*\d{1,4})?$/i.test(l.text);
    });
  });
  // The size most of the letters have is the size of the text.
  const normal = median(kept.flat().flatMap((l) => Array(Math.ceil(l.text.length / 10)).fill(l.size)));
  const pieces: Piece[] = [];
  let open: { t: 'text' | 'item' | 'head'; v: string; last: Line } | null = null;
  const close = () => { if (open) pieces.push({ t: open.t, v: open.v }); open = null; };
  for (const [n, page] of kept.entries()) {
    const right = Math.max(0, ...page.filter((l) => l.size <= normal * 1.1).map((l) => l.end));
    for (const l of page) {
      const now = open as { t: 'text' | 'item' | 'head'; v: string; last: Line } | null;
      const head = l.size > normal * 1.12 && l.text.length < 140 && !l.text.includes(' | ');
      const item = BULLET.test(l.text);
      const before = now?.last;
      const down = before ? before.y - l.y : 0;
      const near = !!before && Math.abs(l.size - before.size) < 1 && (down > 0 ? down < l.size * 1.75 : n > 0 && page[0] === l && !/[.!?:]$/.test(before.text));
      // A line that stopped early was the end of its paragraph.
      const full = !!before && (head || before.end > right - Math.max(60, right * 0.18) || /[-‐]$/.test(before.text));
      if (now && near && full && !item && head === (now.t === 'head') && !l.text.includes(' | ') && !before!.text.includes(' | ')) {
        now.v = /\p{Ll}[-‐]$/u.test(now.v) && /^\p{Ll}/u.test(l.text) ? now.v.replace(/[-‐]$/, '') + l.text : `${now.v} ${l.text}`;
        now.last = l;
      } else {
        close();
        open = { t: head ? 'head' : item ? 'item' : 'text', v: item ? l.text.replace(BULLET, '') : l.text, last: l };
      }
    }
  }
  close();
  // Lines with as many cells as the one before are the rows of a table.
  const out: Piece[] = [];
  for (const p of pieces) {
    const cells = p.t === 'text' && p.v.includes(' | ') ? p.v.split(' | ') : null;
    const last = out.at(-1);
    if (!cells) out.push(p);
    else if (last?.t === 'table' && last.rows[0].length === cells.length) last.rows.push(cells);
    else out.push({ t: 'table', rows: [cells] });
  }
  return out;
};

const safe = (s: string) => s.replace(/^(\s*)(#{1,6}\s|>|---)/gm, '$1\\$2');
/** Each row says what its cells are, so that one row alone still makes sense to a bot. */
const table = (rows: string[][]) => {
  const flat = (c: string | undefined) => (c ?? '').replace(/\s+/g, ' ').trim();
  const [top, ...rest] = rows;
  const named = rest.length > 0 && top.filter((c) => flat(c)).length > 1 && top.every((c) => flat(c).length < 40 && !/^[\d.,\s%$€৳-]+$/.test(flat(c) || 'x'));
  return (named ? rest : rows).slice(0, MOST_ROWS).map((r) => {
    const cells = r.map((c, i) => (flat(c) ? (named && flat(top[i]) ? `${flat(top[i]).replace(/:$/, '')}: ${flat(c)}` : flat(c)) : '')).filter(Boolean);
    return cells.length ? `- ${cells.join(named ? ', ' : ' | ')}` : '';
  }).filter(Boolean).join('\n');
};

const NAMELESS = /^(sheet|slide|tabelle|blatt|hoja|feuil)\s*\d+$/i;

/** Cuts a document at its headings. name stands over whatever comes before the first one. */
export const toParts = (name: string, pieces: Piece[]): Part[] => {
  const parts: Part[] = [];
  let title = '';
  let body: string[] = [];
  let was = '';
  const close = () => {
    const text = body.join('').trim();
    if (text) parts.push({ title: title || name, body: text });
    return !text;
  };
  const start = (next: string, sheet = false) => {
    const empty = close();
    // A heading right under another one belongs to it.
    title = empty && title && !sheet && !NAMELESS.test(title) && title !== next ? `${title}: ${next}` : next;
    body = [];
    was = '';
  };
  for (const p of pieces) {
    if (p.t === 'part') { start(NAMELESS.test(p.v) ? (/^slide/i.test(p.v) ? p.v : '') : p.v, true); continue; }
    if (p.t === 'head') { start(p.v.replace(/\s+/g, ' ').trim()); continue; }
    if (p.t === 'text' && /^(Nothing on this sheet|No words on this slide)\.$/.test(p.v)) continue;
    const text = p.t === 'table' ? table(p.rows) : p.t === 'item' ? `- ${safe(p.v).replace(/\n+/g, ' ')}` : safe(p.v);
    if (!text) continue;
    body.push(`${!body.length ? '' : p.t === 'item' && was === 'item' ? '\n' : '\n\n'}${text}`);
    was = p.t;
  }
  close();
  return parts;
};

const clip = (s: string, most: number) => (s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s);
/** Cuts what is too long for one article, between two paragraphs where that is possible. */
const fit = (p: Part): Part[] => {
  const out: string[] = [];
  let rest = p.body;
  while (rest.length > LONGEST) {
    const at = [rest.lastIndexOf('\n\n', LONGEST), rest.lastIndexOf('\n', LONGEST), rest.lastIndexOf(' ', LONGEST)].find((n) => n > LONGEST / 2) ?? LONGEST;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out.map((body, i) => ({ title: `${clip(p.title, 150)}${i ? ` (${i + 1})` : ''}`, body }));
};

/** The whole document as one article. */
export const asOne = (name: string, parts: Part[]): Part[] => fit({ title: parts.length === 1 ? parts[0].title : name, body: parts.map((p) => (parts.length > 1 && p.title !== name ? `## ${p.title}\n\n${p.body}` : p.body)).join('\n\n') });
/** One article for each heading. Very many headings share the last articles. */
export const asMany = (name: string, parts: Part[]): Part[] => {
  const each = Math.ceil(parts.length / MOST);
  const some = each === 1 ? parts : Array.from({ length: Math.ceil(parts.length / each) }, (_, i) => parts.slice(i * each, i * each + each)).map((g) => ({ title: g[0].title, body: asOne(name, g).map((x) => x.body).join('\n\n') }));
  const known = new Map<string, number>();
  return some.flatMap(fit).map((p) => {
    // Two parts with the same heading would look like one.
    const n = (known.get(p.title) ?? 0) + 1;
    known.set(p.title, n);
    return n > 1 ? { ...p, title: `${p.title} (${n})` } : p;
  });
};
/** Short documents are one article. Longer ones are easier to find in parts. */
export const wantsMany = (parts: Part[]) => parts.length > 1 && parts.reduce((n, p) => n + p.body.length, 0) > 1500;
