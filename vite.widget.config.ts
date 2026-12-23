import { defineConfig } from 'vite';

// The chat for other websites: one plain script, no React.
export default defineConfig({
  publicDir: false,
  build: {
    emptyOutDir: false,
    lib: { entry: 'src/widget/index.ts', formats: ['iife'], name: 'SupportiumWidget', fileName: () => 'widget.js' },
  },
});
