// Draws the pages of a PDF. Mozilla's PDF.js reads it in a worker of its own, and nothing in the file can run:
// scripts and forms are left out, and links are only drawn.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import type { Ink } from '../core/paper.ts';

export interface Paper {
  /** The size of each page, in points. */
  sizes: { width: number; height: number }[];
  /** Draws one page into a canvas, this many times as large as it is. Stops when a newer drawing begins. */
  draw(page: number, canvas: HTMLCanvasElement, scale: number): Promise<void>;
  /** The words of a page, for people who hear it read out. */
  words(page: number): Promise<string>;
  /** The same words with their place and size, for telling headings from text. */
  ink(page: number): Promise<Ink[]>;
  close(): void;
}

/** parts is where the fonts and letters lie that a PDF may count on but not hold. */
export const openPages = async (data: Uint8Array, worker: string, parts: string): Promise<Paper> => {
  GlobalWorkerOptions.workerSrc = worker;
  const job = getDocument({
    data, cMapUrl: `${parts}cmaps/`, standardFontDataUrl: `${parts}standard_fonts/`, wasmUrl: `${parts}wasm/`,
    // No WebAssembly, so that the dashboard's own rules can stay as strict as they are.
    useWasm: false, enableXfa: false, stopAtErrors: false, maxImageSize: 60e6,
  });
  const doc = await job.promise;
  const many = Math.min(doc.numPages, 500);
  const sizes: Paper['sizes'] = [];
  for (let i = 1; i <= many; i++) {
    const { width, height } = (await doc.getPage(i)).getViewport({ scale: 1 });
    sizes.push({ width, height });
  }
  const busy = new Map<HTMLCanvasElement, { cancel(): void }>();
  return {
    sizes,
    async draw(n, canvas, scale) {
      busy.get(canvas)?.cancel();
      const page = await doc.getPage(n);
      const sharp = Math.min(globalThis.devicePixelRatio || 1, 2);
      const full = page.getViewport({ scale: scale * sharp });
      // Phones give up on a canvas that is too large.
      const fit = Math.min(1, Math.sqrt(16e6 / (full.width * full.height)));
      const view = fit < 1 ? page.getViewport({ scale: scale * sharp * fit }) : full;
      // Drawn aside first, so that the page does not blink while it gets larger.
      const aside = document.createElement('canvas');
      aside.width = Math.round(view.width);
      aside.height = Math.round(view.height);
      const task = page.render({ canvas: aside, viewport: view });
      busy.set(canvas, task);
      try {
        await task.promise;
      } catch (e) {
        if ((e as Error).name === 'RenderingCancelledException') return;
        throw e;
      }
      if (busy.get(canvas) !== task) return;
      busy.delete(canvas);
      canvas.width = aside.width;
      canvas.height = aside.height;
      canvas.getContext('2d')?.drawImage(aside, 0, 0);
    },
    async words(n) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      return items.map((x) => ('str' in x ? x.str + (x.hasEOL ? '\n' : '') : '')).join('').trim();
    },
    async ink(n) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      return items.flatMap((i) => ('str' in i ? [{ text: i.str, x: i.transform[4], y: i.transform[5], width: i.width, size: Math.hypot(i.transform[2], i.transform[3]) || i.height }] : []));
    },
    close: () => void job.destroy(),
  };
};
