import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { pdfParts } from './scripts/pdf-parts.ts';

export default defineConfig({
  plugins: [react(), pdfParts()],
  build: { rollupOptions: { input: ['index.html', 'example.html'] } },
  server: { port: 4101, strictPort: true, proxy: { '/api': { target: 'http://localhost:4100', changeOrigin: false } } },
});
