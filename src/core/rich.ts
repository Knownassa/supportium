// A small, safe subset of Markdown. It returns data, not HTML, so nothing a model
// or a visitor writes can ever become markup.

export type Inline = { t: 'text' | 'bold' | 'code' | 'em' | 'del'; v: string } | { t: 'link'; v: string; href: string };
export type Tone = 'quote' | 'note' | 'tip' | 'warning';
export type Block =
  | { t: 'p'; in: Inline[] }
  | { t: 'h'; in: Inline[]; level: number }
  | { t: 'ul' | 'ol'; items: Inline[][]; /** How far each item is set in. */ depth?: number[]; start?: number }
  | { t: 'pre'; v: string }
  | { t: 'img'; src: string; alt: string }
  | { t: 'quote'; tone: Tone; in: Inline[][] }
  | { t: 'hr' };

/** Where a picture may come from. */
const PICTURE = /^((?:blob:)?https?:\/\/|\/(?!\/)|data:image\/(jpeg|png|webp|gif);base64,)/;

const inline = (s: string): Inline[] => {
  const out: Inline[] = [];
  const add = (v: string) => {
    const last = out.at(-1);
    if (last?.t === 'text') last.v += v;
    else out.push({ t: 'text', v });
  };
  const re = /\\([\\`*_{}[\]()#+\-.!>~|])|\*\*(.+?)\*\*|`([^`]+)`|!?\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)(?:\s+"[^"]*")?\)|~~(.+?)~~|(?<![\w*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\w*])|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?*])/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > last) add(s.slice(last, m.index));
    if (m[1]) add(m[1]);
    else if (m[2]) out.push({ t: 'bold', v: m[2].replace(/\\(?=[*_`~[\]])/g, '') });
    else if (m[3]) out.push({ t: 'code', v: m[3] });
    else if (m[4]) out.push({ t: 'link', v: m[4].replace(/\*\*/g, ''), href: m[5] });
    else if (m[6]) out.push({ t: 'del', v: m[6] });
    else if (m[7]) out.push({ t: 'em', v: m[7] });
    else out.push({ t: 'link', v: m[8], href: m[8] });
    last = m.index + m[0].length;
  }
  if (last < s.length) add(s.slice(last));
  return out;
};

export const rich = (text: string): Block[] => {
  const out: Block[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ t: 'p', in: inline(para.map((l) => l.replace(/ {2,}$|\\$/, '')).join('\n')) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      flush();
      const code: string[] = [];
      while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
      out.push({ t: 'pre', v: code.join('\n') });
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      out.push({ t: 'hr' });
      continue;
    }
    const picture = line.match(/^\s*!\[([^\]]*)\]\((\S+?)(?:\s+"[^"]*")?\)\s*$/);
    if (picture && PICTURE.test(picture[2])) {
      flush();
      out.push({ t: 'img', alt: picture[1], src: picture[2] });
      continue;
    }
    if (/^\s*>/.test(line)) {
      flush();
      const said: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) said.push(lines[i].replace(/^\s*> ?/, ''));
      i--;
      const tone = /^\\?\[!(note|tip|warning)\\?\]\s*$/i.exec(said[0])?.[1].toLowerCase() as Tone | undefined;
      if (tone) said.shift();
      const parts = said.join('\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
      if (parts.length) out.push({ t: 'quote', tone: tone ?? 'quote', in: parts.map(inline) });
      continue;
    }
    const item = line.match(/^(\s*)(?:([-*•+])|(\d+)[.)])\s+(.*)$/);
    if (item) {
      flush();
      const t = item[2] ? 'ul' : 'ol';
      const depth = Math.min(3, Math.floor(item[1].replace(/\t/g, '    ').length / 2));
      const prev = out.at(-1);
      // A list inside a list stays part of it. One of another kind, on the same level, is a new one.
      if (prev && (prev.t === t || (depth > 0 && (prev.t === 'ul' || prev.t === 'ol'))) && 'items' in prev) {
        prev.items.push(inline(item[4]));
        prev.depth?.push(depth);
        if (depth && !prev.depth) prev.depth = prev.items.map((_, j) => (j === prev.items.length - 1 ? depth : 0));
      } else out.push({ t, items: [inline(item[4])], ...(item[3] && Number(item[3]) > 1 && { start: Number(item[3]) }) });
      continue;
    }
    const head = line.match(/^(#{1,4})\s+(.*)$/);
    if (head) {
      flush();
      out.push({ t: 'h', in: inline(head[2]), level: head[1].length });
      continue;
    }
    if (!line.trim()) flush();
    else para.push(line);
  }
  flush();
  return out;
};

/** The words alone, for a preview or a search. */
export const plainText = (text: string) =>
  text
    .replace(/^\s*!\[([^\]]*)\]\([^)]*\)\s*$/gm, '$1')
    .replace(/^\s*>\s*\[!\w+\]\s*$/gm, '')
    .replace(/^[ \t]*(?:#{1,4}|>)[ \t]+/gm, '')
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|~~|`/g, '')
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, '$1')
    .trim();
