// Packs the in-browser demo into one HTML file: dist-demo/index.html
import { mkdirSync, writeFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const out = (await build({
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: { write: false, assetsInlineLimit: 1e8, cssCodeSplit: false, lib: { entry: 'src/demo/demo.tsx', formats: ['iife'], name: 'Demo', fileName: () => 'demo.js' } },
})) as unknown as { output: { fileName: string; code?: string; source?: string }[] }[];
const files = out[0].output;
const js = files.find((f) => f.fileName.endsWith('.js'))!.code!.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const css = String(files.find((f) => f.fileName.endsWith('.css'))!.source);
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Supportium demo</title>
<meta name="claude:search" content="A working demo of Supportium, an open source support chatbot. One side is an example photo print shop with a chat, where bots answer questions, hand over to each other and point at things on the page with a second cursor. The other side is the owner's dashboard, with an inbox, knowledge base, skills and drafts to approve. Dark teal and lime. Similar to a help desk or live chat widget.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>${css}</style>
</head>
<body>
<div id="app"></div>
<script>${js}</script>
</body>
</html>
`;
mkdirSync('dist-demo', { recursive: true });
writeFileSync('dist-demo/index.html', html);
console.log(`dist-demo/index.html, ${Math.round(html.length / 1024)} KB`);
