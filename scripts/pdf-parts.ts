// What PDF.js fetches while it reads some files: letters and fonts that a PDF may count on without holding them,
// and readers for two kinds of scanned pictures. They are copied beside the built dashboard, under /pdf/.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const from = dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')));
export const PDF_WORKER = join(from, 'build/pdf.worker.min.mjs');

export const copyPdfParts = (to: string) => {
  mkdirSync(join(to, 'wasm'), { recursive: true });
  for (const d of ['cmaps', 'standard_fonts']) cpSync(join(from, d), join(to, d), { recursive: true });
  for (const f of ['jbig2_nowasm_fallback.js', 'openjpeg_nowasm_fallback.js', 'LICENSE_JBIG2', 'LICENSE_OPENJPEG', 'LICENSE_PDFJS_JBIG2', 'LICENSE_PDFJS_OPENJPEG']) cpSync(join(from, 'wasm', f), join(to, 'wasm', f));
};

/** For Vite: puts the parts beside whatever is built. */
export const pdfParts = (): Plugin => {
  let out = '';
  return { name: 'pdf-parts', apply: 'build', configResolved: (c) => { out = resolve(c.root, c.build.outDir); }, closeBundle: () => copyPdfParts(join(out, 'pdf')) };
};
