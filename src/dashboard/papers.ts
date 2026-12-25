// Reads a document right here in the browser, so that the file itself never has to go anywhere.
import { checkFile, MAX_FILE } from '../core/files.ts';
import { readCsv, readOffice, type Piece } from '../core/office.ts';
import { fromPages, toParts, type Part } from '../core/paper.ts';

export const READS = '.pdf,.docx,.xlsx,.pptx,.csv,.md,.txt';
const LARGEST = 4 * MAX_FILE;

/** Text files keep the form they have. "# Name" at the top is the title. */
const fromText = (name: string, text: string): Part[] => {
  const parts: Part[] = [];
  let title = '';
  let body: string[] = [];
  let code = false;
  const close = () => { const t = body.join('\n').trim(); if (t) parts.push({ title: title || name, body: t }); body = []; };
  for (const l of text.replace(/^\ufeff/, '').replace(/\r/g, '').split('\n')) {
    if (/^\s*(```|~~~)/.test(l)) code = !code;
    const head = !code && /^#{1,2}\s+(.+?)\s*#*$/.exec(l);
    if (head) { close(); title = head[1]; } else body.push(l);
  }
  close();
  return parts;
};

export const readPaper = async (f: File): Promise<{ name: string; parts: Part[] }> => {
  const name = f.name.replace(/\.\w+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 150) || 'Document';
  const kind = /\.(\w+)$/.exec(f.name)?.[1].toLowerCase() ?? '';
  if (f.size > LARGEST) throw new Error('This file is too large to read here. The most is 40 MB.');
  const data = new Uint8Array(await f.arrayBuffer());
  let pieces: Piece[] = [];
  if (kind === 'pdf') {
    const { openPdf } = await import('./pdf.ts');
    const pdf = await openPdf(data).catch(() => { throw new Error('This PDF could not be opened. It may need a password.'); });
    try {
      const pages = [];
      for (let i = 1; i <= pdf.sizes.length; i++) pages.push(await pdf.ink(i));
      pieces = fromPages(pages);
    } finally {
      pdf.close();
    }
    if (!pieces.length) throw new Error('This PDF holds pictures of text and no text, so there is nothing to read.');
  } else if (/^(docx|xlsx|pptx)$/.test(kind)) {
    const clean = data.length <= MAX_FILE ? await checkFile(data, f.name) : null;
    if (!clean) throw new Error('This file is too large to read here. The most is 10 MB.');
    pieces = (await readOffice(clean.data, clean.type)).pieces;
  } else if (kind === 'csv') pieces = [{ t: 'table', rows: readCsv(new TextDecoder().decode(data)).rows }];
  else if (/^(md|txt|markdown|text)$/.test(kind)) {
    if (data.subarray(0, 4000).includes(0)) throw new Error('This does not look like a text file.');
    const parts = fromText(name, new TextDecoder().decode(data));
    if (!parts.length) throw new Error('This file is empty.');
    return { name, parts };
  } else throw new Error('This kind of file cannot be read. PDF, Word, Excel, PowerPoint, CSV and text files work.');
  const parts = toParts(name, pieces);
  if (!parts.length) throw new Error('There is no text in this file.');
  return { name, parts };
};
