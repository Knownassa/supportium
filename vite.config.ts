import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: { rollupOptions: { input: ['index.html', 'example.html'] } },
  server: { port: 4101, strictPort: true, proxy: { '/api': { target: 'http://localhost:4100', changeOrigin: false } } },
});
