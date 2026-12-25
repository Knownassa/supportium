// Packs the website into one HTML file: the landing page, the example shop and its
// dashboard. dist-site/index.html can be put on any static host.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import react from '@vitejs/plugin-react';
import { build } from 'vite';
import { landing } from '../src/site/landing.ts';
import { copyPdfParts, PDF_WORKER } from './pdf-parts.ts';

const out = (await build({
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  // What reads PDF files is large, so the demo fetches it when someone opens one.
  plugins: [react(), { name: 'pdf-later', enforce: 'pre', load: (id) => (/dashboard\/pdf\.ts$/.test(id) ? "export const openPdf = async (data) => { const at = new URL('/pdf/', location.href).href; const { openPages } = await import(/* @vite-ignore */ at + 'pages.js'); return openPages(data, at + 'worker.mjs', at); };" : null) }],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: { write: false, assetsInlineLimit: 1e8, cssCodeSplit: false, lib: { entry: 'src/site/main.tsx', formats: ['iife'], name: 'Site', fileName: () => 'site.js' } },
})) as unknown as { output: { fileName: string; code?: string; source?: string }[] }[];
const files = out[0].output;
const js = files.find((f) => f.fileName.endsWith('.js'))!.code!.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const css = String(files.find((f) => f.fileName.endsWith('.css'))!.source);
const icon = `data:image/svg+xml,${encodeURIComponent(readFileSync('public/favicon.svg', 'utf8').trim())}`;
const html = `<!DOCTYPE html>
<html lang="en" data-view="home">
<head>
<meta charset="utf-8">
<title>Supportium</title>
<meta name="description" content="An open source support bot for your website. It answers from your knowledge base, shows people where to press with a cursor of its own, and tells you what to write down next.">
<meta property="og:title" content="Supportium">
<meta property="og:description" content="An open source support bot that points at the answer.">
<link rel="icon" type="image/svg+xml" href="${icon}">
<meta name="theme-color" content="#071c21">
<meta name="claude:search" content="Website and working demo of Supportium, an open source support chatbot. A dark teal and lime landing page with a large robot face, a scrolling scene that shows how a bot answers, points with a second cursor and learns, and a live bot in the corner. It opens an example photo print shop as a customer sees it, and the owner's dashboard with bots, visitors, knowledge base and skills. Similar to a help desk or live chat product page.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>${css}</style>
</head>
<body>
<div id="landing">${landing}</div>
<div id="app" hidden></div>
<script>${js}</script>
</body>
</html>
`;
mkdirSync('dist-site', { recursive: true });
writeFileSync('dist-site/index.html', html);
await build({ configFile: false, publicDir: false, logLevel: 'warn', build: { outDir: 'dist-site/pdf', emptyOutDir: true, lib: { entry: 'src/dashboard/pages.ts', formats: ['es'], fileName: () => 'pages.js' } } });
copyFileSync(PDF_WORKER, 'dist-site/pdf/worker.mjs');
copyPdfParts('dist-site/pdf');
console.log(`dist-site/index.html, ${Math.round(html.length / 1024)} KB`);
// The official website has more pages than this repository holds.
const more = resolve('website-docs/build.ts');
if (existsSync(more)) await (await import(pathToFileURL(more).href)).buildDocs({ out: 'dist-site/docs', icon });
