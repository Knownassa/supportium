// PDF files are read by a part of the dashboard that only loads when someone opens one.
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { openPages } from './pages.ts';

export const openPdf = (data: Uint8Array) => openPages(data, worker, `${import.meta.env.BASE_URL}pdf/`);
