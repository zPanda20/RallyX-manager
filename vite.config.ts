import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Static build for GitHub Pages: relative base so it works under /<repo>/.
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        preview: resolve(import.meta.dirname, 'livery-preview.html'),
      },
    },
  },
});
