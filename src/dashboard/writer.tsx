// The page where an article is written. It looks like the article will look, and keeps plain Markdown.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { mergeAttributes } from '@tiptap/core';
import Blockquote from '@tiptap/extension-blockquote';
import Image from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Marked } from 'marked';
import { plainMarkdown } from './markdown.ts';

/** A quote, or a box with a note, a tip or a warning in it. Written the way GitHub writes them. */
const Box = Blockquote.extend({
  addAttributes() {
    return { tone: { default: 'quote', parseHTML: (el) => el.getAttribute('data-tone') ?? 'quote', renderHTML: (a) => ({ 'data-tone': a.tone }) } };
  },
  renderHTML: ({ HTMLAttributes }) => ['blockquote', mergeAttributes(HTMLAttributes), 0],
  parseMarkdown(token, h) {
    const inside = (h.parseBlockChildren ?? h.parseChildren)(token.tokens ?? []);
    const first = inside[0]?.content?.[0];
    const tone = /^\[!(note|tip|warning)\]\s*/i.exec(first?.text ?? '');
    if (tone) {
      first!.text = first!.text!.slice(tone[0].length);
      if (!first!.text) inside[0].content!.shift();
      if (!inside[0].content!.length && inside.length > 1) inside.shift();
    }
    return h.createNode('blockquote', { tone: tone?.[1].toLowerCase() ?? 'quote' }, inside);
  },
  renderMarkdown(node, h) {
    const words = (node.content ?? []).map((c, i) => h.renderChild?.(c, i) ?? h.renderChildren([c])).join('\n\n');
    const tone = node.attrs?.tone && node.attrs.tone !== 'quote' ? `[!${String(node.attrs.tone).toUpperCase()}]\n` : '';
    return `${tone}${words}`.split('\n').map((l) => (l.trim() ? `> ${l}` : '>')).join('\n');
  },
});

const G: Record<string, ReactNode> = {
  bold: <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7V5ZM7 12h7a3.5 3.5 0 0 1 0 7H7v-7Z" strokeWidth="2.2" />,
  italic: <path d="M10.5 5H17M7 19h6.5M14 5l-4 14" />,
  strike: <path d="M4 12h16M16.5 8c-.5-2-2.3-3-4.5-3-2.5 0-4.4 1.2-4.4 3.2 0 1.3.7 2.2 2 2.8M7.3 15.5c.5 2.3 2.4 3.5 4.8 3.5 2.6 0 4.5-1.3 4.5-3.5 0-.6-.1-1-.4-1.5" />,
  code: <path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  h2: <path d="M4 6v12M12 6v12M4 12h8M16 10.5c.3-1.3 1.2-2 2.3-2 1.3 0 2.2.8 2.2 2 0 2-4.5 3.5-4.5 7.5h4.7" />,
  h3: <path d="M4 6v12M12 6v12M4 12h8M16.2 9.8c.4-.9 1.2-1.3 2.1-1.3 1.2 0 2.1.8 2.1 2s-1 2.1-2.4 2.1c1.6 0 2.7.9 2.7 2.5 0 1.5-1.1 2.6-2.6 2.6-1.2 0-2-.5-2.4-1.4" />,
  text: <path d="M5 7V5h14v2M12 5v14M9.5 19h5" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth="2.1" />,
  steps: <path d="M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M3.8 15.2c.2-.8.8-1.2 1.5-1.2.9 0 1.5.5 1.5 1.3 0 1.3-3 1.9-3 3.7h3.1" />,
  note: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.5M12 7.6v.01" />,
  tip: <path d="M9 17.5h6M10 20.5h4M12 4a6 6 0 0 0-3.5 10.9V17h7v-2.1A6 6 0 0 0 12 4Z" />,
  warning: <path d="M12 4 2.8 19.5h18.4L12 4ZM12 10v4.5M12 17v.01" />,
  quote: <path d="M5 17c2.5-.8 4-2.5 4-5.5V7H4v5h3M14 17c2.5-.8 4-2.5 4-5.5V7h-5v5h3" />,
  picture: <path d="M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5ZM3.5 16l4.5-4.5 4 4 3-3 5.5 5M15.5 9v.01" />,
  line: <path d="M4 12h16" />,
  block: <path d="M4 5h16v14H4zM8 10l2 2-2 2M12.5 14.5H16" />,
};
const Glyph = ({ name }: { name: string }) => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{G[name]}</svg>;

interface Thing { key: string; name: string; about: string; find: string; run: (e: Editor) => void; on?: (e: Editor) => boolean }
const box = (e: Editor, tone: string) => {
  if (e.isActive('blockquote', { tone })) e.chain().focus().lift('blockquote').run();
  else if (e.isActive('blockquote')) e.chain().focus().updateAttributes('blockquote', { tone }).run();
  else e.chain().focus().wrapIn('blockquote', { tone }).run();
};
const THINGS: Thing[] = [
  { key: 'h2', name: 'Heading', about: 'Starts a new part', find: 'title big h2', run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), on: (e) => e.isActive('heading', { level: 2 }) },
  { key: 'h3', name: 'Small heading', about: 'A part inside a part', find: 'subtitle h3', run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), on: (e) => e.isActive('heading', { level: 3 }) },
  { key: 'steps', name: 'Steps', about: 'Numbered, in order', find: 'number ordered list', run: (e) => e.chain().focus().toggleOrderedList().run(), on: (e) => e.isActive('orderedList') },
  { key: 'list', name: 'List', about: 'Points in any order', find: 'bullet', run: (e) => e.chain().focus().toggleBulletList().run(), on: (e) => e.isActive('bulletList') },
  { key: 'picture', name: 'Picture', about: 'From your device', find: 'image photo screenshot', run: () => {} },
  { key: 'note', name: 'Note', about: 'Good to know', find: 'callout info box', run: (e) => box(e, 'note'), on: (e) => e.isActive('blockquote', { tone: 'note' }) },
  { key: 'tip', name: 'Tip', about: 'A quicker or better way', find: 'callout idea box', run: (e) => box(e, 'tip'), on: (e) => e.isActive('blockquote', { tone: 'tip' }) },
  { key: 'warning', name: 'Warning', about: 'What could go wrong', find: 'callout danger box', run: (e) => box(e, 'warning'), on: (e) => e.isActive('blockquote', { tone: 'warning' }) },
  { key: 'quote', name: 'Quote', about: 'Someone else’s words', find: 'blockquote', run: (e) => box(e, 'quote'), on: (e) => e.isActive('blockquote', { tone: 'quote' }) },
  { key: 'block', name: 'Code', about: 'Kept exactly as it is', find: 'code block', run: (e) => e.chain().focus().toggleCodeBlock().run(), on: (e) => e.isActive('codeBlock') },
  { key: 'line', name: 'Line', about: 'Between two parts', find: 'divider rule', run: (e) => e.chain().focus().setHorizontalRule().run() },
];
const BAR = ['h2', 'h3', 'steps', 'list', 'picture', 'note', 'tip', 'warning'];

/** A picture, small enough for the page and for the database. */
const shrink = async (file: File) => {
  const read = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(b); });
  if (/^image\/(png|jpeg|webp|gif)$/.test(file.type) && file.size < 330_000) return read(file);
  const img = await createImageBitmap(file).catch(() => { throw new Error('That picture could not be opened. Try a JPG or a PNG.'); });
  for (const [side, quality] of [[1600, 0.86], [1280, 0.8], [1000, 0.72], [800, 0.6]]) {
    const by = Math.min(1, side / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * by), height: Math.round(img.height * by) });
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', quality);
    if (url.length < 480_000) return url;
  }
  throw new Error('That picture is too large. Try a smaller one.');
};

interface WriterProps {
  /** What the article says when it opens. A new value replaces the words. */
  value: string;
  /** Only called after the words really changed. */
  change: (markdown: string) => void;
  /** Keeps a picture and says where it is. Null when it could not. */
  keep: (data: string) => Promise<string | null>;
  problem: (e: unknown) => void;
}

export const Writer = ({ value, change, keep, problem }: WriterProps) => {
  const frame = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const said = useRef({ from: '', to: value });
  const live = useRef({ change, keep, problem });
  live.current = { change, keep, problem };
  const [slash, setSlash] = useState<{ q: string; from: number; x: number; y: number; up: boolean } | null>(null);
  const [at, setAt] = useState(0);
  const [linking, setLinking] = useState<string | null>(null);
  const [busy, setBusy] = useState(0);
  const menu = useRef<{ keys: (e: KeyboardEvent) => boolean }>({ keys: () => false });

  const pictures = async (e: Editor, files: File[]) => {
    for (const f of files) {
      setBusy((n) => n + 1);
      try {
        const src = await live.current.keep(await shrink(f));
        // The name of the file is a start for people who cannot see the picture.
        if (src) e.chain().focus().setImage({ src, alt: f.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').replace(/^(img|image|screenshot|dsc)?[\s\d.at]*$/i, '') }).run();
      } catch (x) {
        live.current.problem(x);
      }
      setBusy((n) => n - 1);
    }
  };
  const images = (list?: FileList | null) => [...(list ?? [])].filter((f) => f.type.startsWith('image/'));

  const extensions = useMemo(() => [
    StarterKit.configure({ underline: false, blockquote: false, heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true, defaultProtocol: 'https', protocols: ['mailto'] } }),
    Box,
    Image,
    Placeholder.configure({ placeholder: ({ node }) => (node.type.name === 'heading' ? 'Heading' : 'Write the answer, or press / for steps, pictures and more') }),
    // Words that look like HTML stay words.
    Markdown.configure({ marked: new Marked({ tokenizer: { html: () => undefined, tag: () => undefined } }) as never }),
  ], []);
  const editor = useEditor({
    extensions,
    content: value,
    contentType: 'markdown',
    injectCSS: false,
    immediatelyRender: true,
    editorProps: {
      attributes: { class: 'prose', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Article', spellcheck: 'true' },
      handleKeyDown: (_, e) => menu.current.keys(e),
      handlePaste: (_, e) => { const f = images(e.clipboardData?.files); if (!f.length || !editor) return false; void pictures(editor, f); return true; },
      handleDrop: (v, e) => {
        const f = images((e as DragEvent).dataTransfer?.files);
        if (!f.length || !editor) return false;
        e.preventDefault();
        const p = v.posAtCoords({ left: (e as DragEvent).clientX, top: (e as DragEvent).clientY });
        if (p) editor.commands.setTextSelection(p.pos);
        void pictures(editor, f);
        return true;
      },
    },
    onCreate: ({ editor: e }) => { said.current = { from: plainMarkdown(e.getMarkdown()), to: value }; },
    onUpdate: ({ editor: e }) => {
      const now = plainMarkdown(e.getMarkdown());
      // Back to where it started, so nothing has changed, even if we would write it a little differently.
      const out = now === said.current.from ? said.current.to : now;
      written.current = out;
      live.current.change(out);
    },
  });
  // The words from outside: an undo of everything, or a better version from the model.
  const written = useRef(value);
  useEffect(() => {
    if (!editor || value === written.current) return;
    written.current = value;
    editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false });
    said.current = { from: plainMarkdown(editor.getMarkdown()), to: value };
  }, [value, editor]);

  const place = (pos: number) => {
    const c = editor!.view.coordsAtPos(pos);
    const f = frame.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(c.left - f.left, f.width - 270)), y: c.bottom - f.top + 8, top: c.top - f.top, up: c.bottom > innerHeight - 330 && c.top > 340 };
  };
  const now = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      picked: !e.state.selection.empty && !e.isActive('image') && !e.isActive('codeBlock') && e.isFocused, from: e.state.selection.from, to: e.state.selection.to,
      image: e.isActive('image') ? (e.getAttributes('image') as { alt: string }) : null,
      on: THINGS.filter((t) => e.isFocused && t.on?.(e)).map((t) => t.key).join(), marks: ['bold', 'italic', 'strike', 'code', 'link'].filter((m) => e.isActive(m)).join(), href: String(e.getAttributes('link').href ?? ''),
      before: e.isFocused && e.state.selection.empty && e.state.selection.$from.parent.type.name === 'paragraph' ? e.state.selection.$from.parent.textBetween(0, e.state.selection.$from.parentOffset, undefined, '\ufffc') : '',
    }),
  });
  const shut = useRef(-1);
  useEffect(() => {
    const q = /^\/([\p{L} ]{0,18})$/u.exec(now.before)?.[1];
    const from = now.from - now.before.length;
    if (q === undefined) { shut.current = -1; setSlash(null); } else if (shut.current !== from) { setSlash({ q, from, ...place(now.from) }); setAt(0); }
  }, [now.before, now.from]);
  useEffect(() => { if (!now.picked && !now.image) setLinking(null); }, [now.picked, !!now.image]);

  const run = (t: Thing) => (t.key === 'picture' ? file.current?.click() : t.run(editor));
  const hits = slash ? THINGS.filter((t) => `${t.name} ${t.find}`.toLowerCase().includes(slash.q.trim().toLowerCase())) : [];
  const take = (t: Thing) => { editor.chain().focus().deleteRange({ from: slash!.from, to: editor.state.selection.from }).run(); setSlash(null); run(t); };
  menu.current.keys = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k' && !editor.state.selection.empty) { e.preventDefault(); e.stopPropagation(); setLinking(now.href); return true; }
    if (!slash || !hits.length) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { setAt((at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length); return true; }
    if (e.key === 'Enter' || e.key === 'Tab') { take(hits[at] ?? hits[0]); return true; }
    if (e.key === 'Escape') { shut.current = slash.from; setSlash(null); return true; }
    return false;
  };
  const link = () => {
    const href = linking!.trim();
    const c = editor.chain().focus().extendMarkRange('link');
    if (!href) c.unsetLink().run();
    else c.setLink({ href: /^(https?:|mailto:)/.test(href) ? href : href.includes('@') && !href.includes('/') ? `mailto:${href}` : `https://${href}` }).run();
    setLinking(null);
  };
  const tool = (key: string, name: string, on: boolean, press: () => void) => <button key={key} type="button" aria-label={name} title={name} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={press}><Glyph name={key} /></button>;
  const marks = [['bold', 'Bold', 'toggleBold'], ['italic', 'Italic', 'toggleItalic'], ['strike', 'Crossed out', 'toggleStrike'], ['code', 'Code', 'toggleCode']] as const;
  const has = (k: string) => now.marks.split(',').includes(k);
  const over = now.picked || linking !== null ? (() => { const a = place(now.from); const b = place(now.to); return { x: a.x, y: a.top < 60 ? b.y : a.top - 54 }; })() : null;
  return (
    <div className="writer" ref={frame}>
      <div className="tools2" role="toolbar" aria-label="What to add">
        {THINGS.filter((t) => BAR.includes(t.key)).map((t) => tool(t.key, t.name, now.on.split(',').includes(t.key), () => run(t)))}
        <span className="inphone">{marks.slice(0, 2).map(([k, name, cmd]) => tool(k, name, has(k), () => editor.chain().focus()[cmd]().run()))}</span>
        {busy > 0 && <i role="status">Adding the picture</i>}
      </div>
      <EditorContent editor={editor} />
      {over && <div className="bubblebar" style={{ left: over.x, top: over.y }} role="toolbar" aria-label="How the words look">
        {linking === null ? <>{marks.map(([k, name, cmd]) => tool(k, name, has(k), () => editor.chain().focus()[cmd]().run()))}{tool('link', 'Link', has('link'), () => setLinking(now.href))}</>
          : <form onSubmit={(e) => { e.preventDefault(); link(); }}><input aria-label="Address of the link" placeholder="https://" value={linking} autoFocus onChange={(e) => setLinking(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setLinking(null); editor.commands.focus(); } }} /><button type="submit">{linking.trim() || !now.href ? 'Link' : 'Remove'}</button></form>}
      </div>}
      {now.image && <div className="alt"><label htmlFor="alt">What it shows</label><input id="alt" value={now.image.alt ?? ''} placeholder="For people who cannot see it, and for your bots" maxLength={200} onChange={(e) => editor.commands.updateAttributes('image', { alt: e.target.value.replace(/[[\]\n]/g, '') })} /><button type="button" onClick={() => editor.chain().focus().deleteSelection().run()}>Remove</button></div>}
      {slash && !!hits.length && <div className="slash" role="listbox" aria-label="What to add" style={slash.up ? { left: slash.x, bottom: `calc(100% - ${slash.y - 42}px)` } : { left: slash.x, top: slash.y }}>
        {hits.map((t, i) => <button key={t.key} type="button" role="option" aria-selected={i === at} ref={(el) => { if (i === at) el?.scrollIntoView?.({ block: 'nearest' }); }} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setAt(i)} onClick={() => take(t)}><Glyph name={t.key} /><span><b>{t.name}</b><i>{t.about}</i></span></button>)}
      </div>}
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { void pictures(editor, images(e.target.files)); e.target.value = ''; }} />
    </div>
  );
};
export default Writer;
