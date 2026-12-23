// A tiny, safe subset of Markdown. It returns data, not HTML, so nothing a model
// or a visitor writes can ever become markup.

export type Inline = { t: 'text' | 'bold' | 'code'; v: string } | { t: 'link'; v: string; href: string };
export type Block = { t: 'p' | 'h'; in: Inline[] } | { t: 'ul' | 'ol'; items: Inline[][] } | { t: 'pre'; v: string };

const inline = (s: string): Inline[] => {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > last) out.push({ t: 'text', v: s.slice(last, m.index) });
    if (m[1]) out.push({ t: 'bold', v: m[1] });
    else if (m[2]) out.push({ t: 'code', v: m[2] });
    else if (m[3]) out.push({ t: 'link', v: m[3], href: m[4] });
    else out.push({ t: 'link', v: m[5], href: m[5] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
  return out;
};

export const rich = (text: string): Block[] => {
  const out: Block[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ t: 'p', in: inline(para.join('\n')) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('```')) {
      flush();
      const code: string[] = [];
      while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i]);
      out.push({ t: 'pre', v: code.join('\n') });
      continue;
    }
    const item = line.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/);
    if (item) {
      flush();
      const t = item[1] ? 'ul' : 'ol';
      const prev = out.at(-1);
      if (prev && prev.t === t) prev.items.push(inline(item[3]));
      else out.push({ t, items: [inline(item[3])] });
      continue;
    }
    const head = line.match(/^#{1,4}\s+(.*)$/);
    if (head) {
      flush();
      out.push({ t: 'h', in: inline(head[1]) });
      continue;
    }
    if (!line.trim()) flush();
    else para.push(line);
  }
  flush();
  return out;
};
