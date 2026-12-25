// The words in a Word, Excel or PowerPoint file, for reading them here. Pictures, colours and layout are left out,
// and nothing in the file runs.

import { openZip } from './files.ts';

export type Piece = { t: 'head' | 'text' | 'item' | 'part'; v: string } | { t: 'table'; rows: string[][] };
export interface Reading {
  pieces: Piece[];
  /** There is more in the file than is shown. */
  more: boolean;
}
export const MOST_ROWS = 1000;
const MOST_CELLS = 50;
const MOST_PIECES = 4000;

const NAMES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
  if (e[0] !== '#') return NAMES[e] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
});
const attr = (tag: string, name: string) => plain(new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`).exec(tag)?.[1] ?? '');

/** The parts of a packed folder as text, by their name. */
const open = (b: Uint8Array) => {
  const zip = openZip(b);
  const text = async (name: string) => {
    const f = zip.files.find((x) => x.name.toLowerCase() === name.toLowerCase());
    return f ? new TextDecoder().decode(await zip.read(f)) : '';
  };
  /** Which part each link inside another part means. */
  const links = async (of: string) => {
    const cut = of.lastIndexOf('/') + 1;
    const xml = await text(`${of.slice(0, cut)}_rels/${of.slice(cut)}.rels`);
    return new Map([...xml.matchAll(/<Relationship\b([^>]*)>/g)].map(([, a]) => {
      const to = attr(a, 'Target');
      return [attr(a, 'Id'), to.startsWith('/') ? to.slice(1) : new URL(to, `http://x/${of.slice(0, cut)}`).pathname.slice(1)];
    }));
  };
  return { text, links };
};

const word = async (b: Uint8Array): Promise<Reading> => {
  const xml = await open(b).text('word/document.xml');
  const pieces: Piece[] = [];
  let line = '';
  let kind: 'head' | 'text' | 'item' = 'text';
  // A table in a table goes into the cell it stands in.
  let deep = 0;
  let rows: string[][] = [];
  let more = false;
  for (const m of xml.matchAll(/<(\/?)w:(tbl|tr|tc|p|t|tab|br|cr|pStyle|numPr|delText|instrText)\b([^>]*?)(\/?)>([^<]*)/g)) {
    const [, end, tag, a, alone, after] = m;
    if (pieces.length >= MOST_PIECES || rows.length > MOST_ROWS) { more = true; break; }
    if (tag === 't') { if (!end) line += plain(after); }
    else if (tag === 'tab') { if (line) line += '\t'; }
    else if (tag === 'br' || tag === 'cr') line += '\n';
    else if (tag === 'pStyle') { const s = attr(a, 'w:val'); if (/^(heading|title|h\d)/i.test(s)) kind = 'head'; else if (/^list/i.test(s)) kind = 'item'; }
    else if (tag === 'numPr') { if (!end && kind === 'text') kind = 'item'; }
    else if (tag === 'tbl' && !alone) {
      if (!end && ++deep === 1) rows = [];
      if (end && --deep === 0) { if (rows.length) pieces.push({ t: 'table', rows }); rows = []; line = ''; }
    } else if (deep === 1 && tag === 'tr' && !end) rows.push([]);
    else if (deep === 1 && tag === 'tc' && end) { rows.at(-1)?.push(line.trim()); line = ''; }
    else if (tag === 'p' && (end || alone)) {
      if (deep) line += '\n';
      else { if (line.trim()) pieces.push({ t: kind, v: line.trim() }); line = ''; }
      kind = 'text';
    }
  }
  if (rows.length) pieces.push({ t: 'table', rows: rows.slice(0, MOST_ROWS) });
  return { pieces, more };
};

/** The words of one shared piece of text. What says how to pronounce it is left out. */
const words = (xml: string) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([^<]*)<\/t>/g)].map((m) => plain(m[1])).join('');
const column = (ref: string) => [...(/^[A-Z]+/.exec(ref)?.[0] ?? '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
/** Excel keeps a day as the number of days since the end of 1899, and marks it as a day in its styles. */
const day = (n: number, old: boolean) => {
  const d = new Date(Math.round((n + (old ? 1462 : 0) - 25569) * 86400) * 1000);
  if (Number.isNaN(d.getTime())) return String(n);
  const s = d.toISOString();
  return n < 1 ? s.slice(11, 16) : n % 1 ? `${s.slice(0, 10)} ${s.slice(11, 16)}` : s.slice(0, 10);
};

const sheets = async (b: Uint8Array): Promise<Reading> => {
  const { text, links } = open(b);
  const [book, to, shared, styles] = await Promise.all([text('xl/workbook.xml'), links('xl/workbook.xml'), text('xl/sharedStrings.xml'), text('xl/styles.xml')]);
  const strings = [...shared.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => words(m[1] ?? ''));
  const custom = new Map([...styles.matchAll(/<numFmt\b([^>]*)>/g)].map(([, a]) => [attr(a, 'numFmtId'), attr(a, 'formatCode')]));
  const isDay = [...(/<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(styles)?.[0] ?? '').matchAll(/<xf\b([^>]*)>/g)].map(([, a]) => {
    const id = attr(a, 'numFmtId');
    const how = custom.get(id);
    return how === undefined ? (Number(id) >= 14 && Number(id) <= 22) || (Number(id) >= 45 && Number(id) <= 47) : /[dmyhs]/i.test(how.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, ''));
  });
  const old = /<workbookPr\b[^>]*date1904\s*=\s*"(1|true)"/.test(book);
  const pieces: Piece[] = [];
  let more = false;
  const all = [...book.matchAll(/<sheet\b([^>]*)>/g)].map(([, a]) => ({ name: attr(a, 'name'), part: to.get(attr(a, 'r:id')) ?? '', hidden: /hidden/i.test(attr(a, 'state')) }));
  for (const s of all.slice(0, 30)) {
    const xml = await text(s.part);
    const rows: string[][] = [];
    let wide = false;
    for (const [, , inside = ''] of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      if (rows.length >= MOST_ROWS) { more = true; break; }
      const row: string[] = [];
      for (const [, a, body = ''] of inside.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const at = attr(a, 'r') ? column(attr(a, 'r')) : row.length;
        if (at >= MOST_CELLS) { wide = true; continue; }
        const v = /<v\b[^>]*>([^<]*)<\/v>/.exec(body)?.[1] ?? '';
        const type = attr(a, 't');
        while (row.length < at) row.push('');
        row[at] = type === 's' ? strings[Number(v)] ?? '' : type === 'inlineStr' ? words(body) : type === 'b' ? (v === '1' ? 'Yes' : 'No') : (type && type !== 'n') || !v ? plain(v) : isDay[Number(attr(a, 's') || 0)] ? day(Number(v), old) : String(Number(Number(v).toPrecision(12)));
      }
      if (row.some(Boolean)) rows.push(row);
    }
    more ||= wide;
    pieces.push({ t: 'part', v: s.hidden ? `${s.name} (hidden in Excel)` : s.name });
    pieces.push(rows.length ? { t: 'table', rows } : { t: 'text', v: 'Nothing on this sheet.' });
  }
  return { pieces, more: more || all.length > 30 };
};

const slides = async (b: Uint8Array): Promise<Reading> => {
  const { text, links } = open(b);
  const [deck, to] = await Promise.all([text('ppt/presentation.xml'), links('ppt/presentation.xml')]);
  const all = [...(/<p:sldIdLst\b[\s\S]*?<\/p:sldIdLst>/.exec(deck)?.[0] ?? '').matchAll(/<p:sldId\b([^>]*)>/g)].map(([, a]) => to.get(attr(a, 'r:id')) ?? '');
  const pieces: Piece[] = [];
  for (const [i, part] of all.slice(0, 300).entries()) {
    const xml = await text(part);
    const said = [...xml.matchAll(/<a:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/a:p>)/g)].map((m) => [...(m[1] ?? '').matchAll(/<a:t\b[^>]*>([^<]*)<\/a:t>|<a:br\b/g)].map((x) => (x[1] === undefined ? '\n' : plain(x[1]))).join('').trim()).filter(Boolean);
    pieces.push({ t: 'part', v: `Slide ${i + 1}` }, ...said.map((v, j): Piece => ({ t: j ? 'text' : 'head', v })));
    if (!said.length) pieces.push({ t: 'text', v: 'No words on this slide.' });
  }
  return { pieces, more: all.length > 300 };
};

/** Reads an Office file by what checkFile said it is. */
export const readOffice = (b: Uint8Array, type: string): Promise<Reading> => (/spreadsheetml/.test(type) ? sheets(b) : /presentationml/.test(type) ? slides(b) : word(b));

/** Rows of a CSV file, also with commas and line breaks inside quotes. */
export const readCsv = (text: string): { rows: string[][]; more: boolean } => {
  const head = text.slice(0, 5000).split('\n', 1)[0].replace(/"[^"]*"/g, '');
  const by = [',', ';', '\t'].map((c) => ({ c, n: head.split(c).length })).sort((a, b) => b.n - a.n)[0].c;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const end = () => { row.push(cell); cell = ''; };
  const s = text.replace(/^\ufeff/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === by) end();
    else if (c === '\n') {
      end();
      if (row.some(Boolean)) rows.push(row.slice(0, MOST_CELLS));
      row = [];
      if (rows.length >= MOST_ROWS) return { rows, more: s.slice(i + 1).trim() !== '' };
    } else if (c !== '\r') cell += c;
  }
  end();
  if (row.some(Boolean)) rows.push(row.slice(0, MOST_CELLS));
  return { rows, more: false };
};
