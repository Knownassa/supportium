// Looks inside a file before anyone else can open it. What a file is goes by its bytes, never by its name.
// Pictures come out as a clean copy: only the picture itself, without where it was taken or anything hidden behind it.

import { Refuse } from './check.ts';
import type { FileKind } from './types.ts';

export const MAX_FILE = 10 * 1024 * 1024;
/** Most files on one message, and in one chat. */
export const PER_MESSAGE = 5;
export const PER_CHAT = 40;

export interface Clean {
  kind: FileKind;
  type: string;
  name: string;
  data: Uint8Array;
  width?: number;
  height?: number;
}

const bad = (why: string) => new Refuse(422, why);
const HIDDEN = 'This file was stopped, because something that can run is hidden in it.';
const BROKEN = 'This file is damaged, so it could not be checked.';

const latin = (b: Uint8Array, from = 0, to = b.length) => {
  let s = '';
  for (let i = from; i < Math.min(to, b.length); i += 8192) s += String.fromCharCode(...b.subarray(i, Math.min(i + 8192, to, b.length)));
  return s;
};
const starts = (b: Uint8Array, ...bytes: number[]) => bytes.every((x, i) => b[i] === x);
const word = (b: Uint8Array, at: number, s: string) => latin(b, at, at + s.length) === s;
const be = (b: Uint8Array, at: number, n: number) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + (b[at + i] ?? 0); return v; };
const le = (b: Uint8Array, at: number, n: number) => { let v = 0; for (let i = n - 1; i >= 0; i--) v = v * 256 + (b[at + i] ?? 0); return v; };
const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

/** Unpacks at most max bytes, so that a small file cannot become an endless one. */
const unpack = async (data: Uint8Array, how: 'deflate' | 'deflate-raw', max: number) => {
  const out: Uint8Array[] = [];
  let size = 0;
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream(how)).getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) throw bad('This file unpacks into far more than it should, so it was stopped.');
      out.push(value);
    }
  } catch (e) {
    if (e instanceof Refuse) throw e;
    // Some programs leave a line break after the packed part. What came out before it is whole.
    if (!size) throw bad(BROKEN);
  } finally {
    void reader.cancel().catch(() => {});
  }
  return join(out);
};

// ------------------------------------------------------------- pictures

const PIXELS = 60e6;
const sized = (width: number, height: number) => {
  if (!width || !height) throw bad(BROKEN);
  if (width * height > PIXELS) throw bad('This picture is too large to open safely. Send a smaller one.');
  return { width, height };
};

/** Which way up a photo is, from the notes a phone writes into it. */
const turned = (b: Uint8Array, at: number, end: number) => {
  if (!word(b, at, 'Exif\0\0')) return 1;
  const t = at + 6;
  const read = word(b, t, 'II') ? le : be;
  const dir = t + read(b, t + 4, 4);
  for (let i = 0; i < Math.min(64, read(b, dir, 2)); i++) {
    const e = dir + 2 + i * 12;
    if (e + 12 > end) break;
    if (read(b, e, 2) === 0x112) return Math.min(8, Math.max(1, read(b, e + 8, 2)));
  }
  return 1;
};

const jpeg = (b: Uint8Array) => {
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let size: { width: number; height: number } | undefined;
  let up = 1;
  let at = 2;
  while (at < b.length) {
    if (b[at] !== 0xff) throw bad(BROKEN);
    while (b[at + 1] === 0xff) at++;
    const mark = b[at + 1];
    if (mark === 0xd9) break;
    const end = at + 2 + be(b, at + 2, 2);
    if (end > b.length || end < at + 4) throw bad(BROKEN);
    if (mark === 0xe1) up = turned(b, at + 4, end) === 1 ? up : turned(b, at + 4, end);
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) size = sized(be(b, at + 7, 2), be(b, at + 5, 2));
    // Notes, places and thumbnails go. Colour profiles stay, because the picture looks wrong without them.
    if (mark < 0xe0 || [0xe0, 0xe2, 0xee].includes(mark)) keep.push(b.subarray(at, end));
    at = end;
    if (mark !== 0xda) continue;
    // The picture itself, up to the next real mark.
    const from = at;
    while (at < b.length && !(b[at] === 0xff && b[at + 1] !== 0 && b[at + 1] !== 0xff && !(b[at + 1] >= 0xd0 && b[at + 1] <= 0xd7))) at++;
    keep.push(b.subarray(from, Math.min(at, b.length)));
  }
  if (!size) throw bad(BROKEN);
  if (up > 1) keep.splice(1, 0, Uint8Array.from([0xff, 0xe1, 0, 34, ...[...'Exif\0\0MM'].map((c) => c.charCodeAt(0)), 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, up, 0, 0, 0, 0, 0, 0]));
  return { data: join([...keep, Uint8Array.from([0xff, 0xd9])]), ...size };
};

const png = (b: Uint8Array) => {
  const keep: Uint8Array[] = [b.subarray(0, 8)];
  let size: { width: number; height: number } | undefined;
  for (let at = 8; at < b.length;) {
    const end = at + 12 + be(b, at, 4);
    const name = latin(b, at + 4, at + 8);
    if (end > b.length) throw bad(BROKEN);
    if (name === 'IHDR') size = sized(be(b, at + 8, 4), be(b, at + 12, 4));
    if (/^(IHDR|PLTE|IDAT|IEND|tRNS|gAMA|cHRM|sRGB|iCCP|sBIT|bKGD|pHYs|acTL|fcTL|fdAT)$/.test(name)) keep.push(b.subarray(at, end));
    if (name === 'IEND') { if (!size) break; return { data: join(keep), ...size }; }
    at = end;
  }
  throw bad(BROKEN);
};

const gif = (b: Uint8Array) => {
  const size = sized(le(b, 6, 2), le(b, 8, 2));
  const table = (flags: number) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  let at = 13 + table(b[10]);
  const keep = [b.subarray(0, at)];
  const blocks = (from: number) => { while (b[from]) from += b[from] + 1; return from + 1; };
  while (at < b.length) {
    const from = at;
    if (b[at] === 0x3b) return { data: join([...keep, b.subarray(at, at + 1)]), ...size };
    if (b[at] === 0x21) {
      const what = b[at + 1];
      at = blocks(at + 2);
      // Comments go, and so does what other programs keep in here, apart from how often it plays.
      if (what === 0xf9 || (what === 0xff && word(b, from + 3, 'NETSCAPE2.0'))) keep.push(b.subarray(from, at));
    } else if (b[at] === 0x2c) {
      at = blocks(at + 11 + table(b[at + 9]));
      keep.push(b.subarray(from, at));
    } else break;
  }
  throw bad(BROKEN);
};

const webp = (b: Uint8Array) => {
  const keep: Uint8Array[] = [];
  let size: { width: number; height: number } | undefined;
  const end = Math.min(b.length, 8 + le(b, 4, 4));
  for (let at = 12; at + 8 <= end;) {
    const name = latin(b, at, at + 4);
    const next = at + 8 + le(b, at + 4, 4) + (le(b, at + 4, 4) % 2);
    if (next > b.length + 1) throw bad(BROKEN);
    const d = at + 8;
    if (name === 'VP8X') size = sized(le(b, d + 4, 3) + 1, le(b, d + 7, 3) + 1);
    if (name === 'VP8 ') size ??= sized(le(b, d + 6, 2) & 0x3fff, le(b, d + 8, 2) & 0x3fff);
    if (name === 'VP8L') size ??= sized((le(b, d + 1, 2) & 0x3fff) + 1, ((le(b, d + 2, 3) >> 6) & 0x3fff) + 1);
    if (/^(VP8 |VP8L|VP8X|ALPH|ANIM|ANMF|ICCP)$/.test(name)) {
      const part = b.slice(at, Math.min(next, b.length));
      // It no longer says that there are notes inside.
      if (name === 'VP8X') part[8] &= ~0x0c;
      keep.push(part);
    }
    at = next;
  }
  if (!size) throw bad(BROKEN);
  const body = join(keep);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  new DataView(head.buffer).setUint32(4, body.length + 4, true);
  return { data: join([head, body]), ...size };
};

// ------------------------------------------------------------- documents

const PDF_BAD = /\/(JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA|GoToR|GoToE|ImportData|SubmitForm)(?![A-Za-z0-9])/;
/** Names in a PDF can be written with codes, to hide them from a simple search. */
const named = (s: string) => s.replace(/#([0-9a-f]{2})/gi, (_, x: string) => String.fromCharCode(parseInt(x, 16)));

const pdf = async (b: Uint8Array) => {
  const s = latin(b);
  let rest = '';
  let from = 0;
  let room = 40e6;
  for (const m of s.matchAll(/>>\s*stream\r?\n/g)) {
    if (m.index < from) continue;
    const begin = m.index + m[0].length;
    const about = named(s.slice(Math.max(from, s.lastIndexOf(' obj', m.index)), m.index));
    const end = s.indexOf('endstream', begin);
    if (end < 0) throw bad(BROKEN);
    rest += s.slice(from, begin);
    from = end;
    if (!/\/ObjStm(?![A-Za-z])/.test(about)) continue;
    // Parts of the document can be packed in here, so they are read too.
    if (!/\/Filter\s*\[?\s*\/(FlateDecode|Fl)\s*[\]/>]?/.test(about) || /\/Filter\s*\[\s*\/\w+\s*\/\w+/.test(about)) throw bad('Parts of this PDF are packed in a way that cannot be checked.');
    const inside = await unpack(b.subarray(begin, end), 'deflate', room);
    room -= inside.length;
    rest += latin(inside);
  }
  rest = named(rest + s.slice(from));
  if (/\/Encrypt(?![A-Za-z])/.test(rest)) throw bad('This PDF is locked, so nobody can check what is in it. Send it without a password.');
  if (PDF_BAD.test(rest)) throw bad(HIDDEN);
};

const PROGRAM = /\.(exe|dll|scr|com|bat|cmd|ps1|vbs?|js|jse|wsf|hta|msi|jar|lnk|sh|app|iso|chm|reg)$/i;

/** What is in a packed folder. Nothing is unpacked before read asks for it. */
export const openZip = (b: Uint8Array) => {
  let tail = b.length - 22;
  while (tail >= Math.max(0, b.length - 65_600) && !starts(b.subarray(tail), 0x50, 0x4b, 5, 6)) tail--;
  if (tail < 0 || !starts(b.subarray(tail), 0x50, 0x4b, 5, 6)) throw bad(BROKEN);
  const many = le(b, tail + 10, 2);
  let at = le(b, tail + 16, 4);
  if (many > 5000) throw bad(BROKEN);
  const files: { name: string; how: number; packed: number; at: number }[] = [];
  let whole = 0;
  for (let i = 0; i < many; i++) {
    if (!starts(b.subarray(at), 0x50, 0x4b, 1, 2)) throw bad(BROKEN);
    const long = le(b, at + 28, 2);
    if (le(b, at + 8, 2) & 1) throw bad('This file is locked, so nobody can check what is in it. Send it without a password.');
    whole += le(b, at + 24, 4);
    files.push({ name: latin(b, at + 46, at + 46 + long), how: le(b, at + 10, 2), packed: le(b, at + 20, 4), at: le(b, at + 42, 4) });
    at += 46 + long + le(b, at + 30, 2) + le(b, at + 32, 2);
  }
  if (whole > 300e6 || whole > b.length * 200) throw bad('This file unpacks into far more than it should, so it was stopped.');
  const read = async (f: (typeof files)[number]) => {
    const start = f.at + 30 + le(b, f.at + 26, 2) + le(b, f.at + 28, 2);
    if (!starts(b.subarray(f.at), 0x50, 0x4b, 3, 4) || ![0, 8].includes(f.how)) throw bad(BROKEN);
    const raw = b.subarray(start, start + f.packed);
    return f.how ? unpack(raw, 'deflate-raw', 40e6) : raw;
  };
  return { files, read };
};

/** Word, Excel and PowerPoint files are packed folders. */
const office = async (b: Uint8Array): Promise<'docx' | 'xlsx' | 'pptx'> => {
  const { files, read } = openZip(b);
  const has = (p: RegExp) => files.some((f) => p.test(f.name));
  const kind = has(/^word\/document\d*\.xml$/i) ? 'docx' : has(/^xl\/workbook\.xml$/i) ? 'xlsx' : has(/^ppt\/presentation\.xml$/i) ? 'pptx' : null;
  if (!kind || !has(/^\[Content_Types\]\.xml$/i)) throw bad('Packed files such as ZIP are not taken here. Send what is inside, one by one.');
  if (has(/vbaProject|\/activeX\/|macrosheets|\/embeddings\/(?!.*\.(xlsx|docx|pptx)$)|externalLinks/i) || files.some((f) => PROGRAM.test(f.name) || /(^|\/)\.\.(\/|$)|^\//.test(f.name))) throw bad(HIDDEN);
  for (const f of files) {
    const links = /\.rels$/i.test(f.name);
    if (!links && !/^word\/(document|header|footer)\d*\.xml$/i.test(f.name)) continue;
    const xml = latin(await read(f));
    // A link that a reader presses is fine. Anything the program fetches by itself is not.
    if (links && [...xml.matchAll(/<Relationship\b[^>]*>/gi)].some(([r]) => /TargetMode\s*=\s*["']External/i.test(r) && !/\/hyperlink["']/i.test(r))) throw bad(HIDDEN);
    if (!links && /instrText[^>]*>[^<]*\bDDE(AUTO)?\b/i.test(xml)) throw bad(HIDDEN);
  }
  return kind;
};

// ------------------------------------------------------------- everything else

const EICAR = ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$', 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE'].join('');
const OFFICE = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };

/** A name that cannot pretend to be something else. The ending always says what the file really is. */
export const cleanName = (name: string, ending: string) => {
  const flat = name.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}]/gu, '').replace(/[\\/:*?"<>|%]/g, '-').replace(/\s+/g, ' ').trim().replace(/^[.\s-]+/, '');
  const base = flat.replace(/\.[^. ]{1,8}$/, '').replace(/[. ]+$/, '');
  return `${(PROGRAM.test(base) ? base.replace(/\./g, '-') : base).slice(0, 80) || 'file'}.${ending}`;
};

const NOT_TAKEN = 'This kind of file cannot be sent here. Pictures, voice messages, PDF, Word, Excel, PowerPoint and plain text work.';

/** Says what a file is and gives back a safe copy, or refuses it in words the sender understands. */
export const checkFile = async (b: Uint8Array, name: string): Promise<Clean> => {
  if (!b.length) throw bad('This file is empty.');
  if (b.length > MAX_FILE) throw new Refuse(413, 'This file is too large. The most is 10 MB.');
  const ends = /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? '';
  const head = latin(b, 0, 64);
  const picture = (type: string, ending: string, p: { data: Uint8Array; width: number; height: number }): Clean => ({ kind: 'picture', type, name: cleanName(name, ending), ...p });
  const as = (kind: FileKind, type: string, ending: string): Clean => ({ kind, type, name: cleanName(name, ending), data: b });

  if (starts(b, 0xff, 0xd8, 0xff)) return picture('image/jpeg', 'jpg', jpeg(b));
  if (starts(b, 0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10)) return picture('image/png', 'png', png(b));
  if (/^GIF8[79]a/.test(head)) return picture('image/gif', 'gif', gif(b));
  if (/^RIFF[\s\S]{4}WEBP/.test(head)) return picture('image/webp', 'webp', webp(b));

  // Programs, whatever they are called.
  if (/^(MZ|\x7fELF|#!|\xca\xfe\xba\xbe|[\xce\xcf]\xfa\xed\xfe|MSCF|L\0\0\0\x01\x14\x02)/.test(head)) throw bad('Programs cannot be sent here.');
  if (/^(Rar!|7z\xbc\xaf|\x1f\x8b|BZh)/.test(head)) throw bad('Packed files such as ZIP are not taken here. Send what is inside, one by one.');
  if (starts(b, 0xd0, 0xcf, 0x11, 0xe0)) throw bad('Old Office files can hide programs. Save it as .docx, .xlsx or .pptx, or as a PDF.');
  const all = latin(b);
  if (all.includes(EICAR)) throw bad('This file was stopped, because it is a virus or a virus test.');

  if (/^PK\x03\x04/.test(head)) {
    const kind = await office(b);
    return as('document', OFFICE[kind], kind);
  }
  const at = all.slice(0, 1024).indexOf('%PDF-');
  if (at === 0) {
    if (/This program cannot be run in|<\?php|<script/i.test(all)) throw bad(HIDDEN);
    await pdf(b);
    return as('document', 'application/pdf', 'pdf');
  }

  const sound = starts(b, 0x1a, 0x45, 0xdf, 0xa3) && /webm/.test(all.slice(0, 80)) ? ['audio/webm', 'webm']
    : /^OggS/.test(head) ? ['audio/ogg', 'ogg']
    : /^RIFF[\s\S]{4}WAVE/.test(head) ? ['audio/wav', 'wav']
    : /^[\s\S]{4}ftyp(M4A|M4B|isom|iso[2-9]|mp4[12]|dash)/.test(head) ? ['audio/mp4', 'm4a']
    : /^ID3/.test(head) || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2) ? ['audio/mpeg', 'mp3'] : null;
  if (sound) {
    if (/V_VP[89]|V_AV1|V_MPEG|vide[\s\S]{12}|avc1/.test(all.slice(0, 400_000))) throw bad('Videos cannot be sent here yet. Send a picture or a voice message.');
    if (/This program cannot be run in|<\?php|<script/i.test(all)) throw bad(HIDDEN);
    return as('voice', sound[0], sound[1]);
  }

  // What is left can only be plain text.
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    throw bad(NOT_TAKEN);
  }
  if (!['txt', 'log', 'csv', 'md'].includes(ends) || /[\0-\x08\x0e-\x1a\x1c-\x1f]/.test(text) || /^\s*<(!doctype|html|svg|\?xml|script)/i.test(text)) throw bad(NOT_TAKEN);
  if (ends === 'csv' && /(^|[,;\t\n"])\s*[=+@-][^,;\n]*(cmd|powershell|mshta|rundll|DDE|WEBSERVICE|IMPORT(XML|DATA|HTML)|\|)/i.test(text)) throw bad(HIDDEN);
  return as('text', ends === 'csv' ? 'text/csv' : 'text/plain', ends);
};
