import { defineConfig, type Plugin } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Dev server only: POST /__screenshot?name=<name> with a PNG body saves it to
 * docs/screenshots/<name>.png. Used by the livery preview's captureAll().
 */
function screenshotSink(): Plugin {
  return {
    name: 'screenshot-sink',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__screenshot', (req, res) => {
        const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
        if (req.method !== 'POST' || !/^[a-z0-9-]+$/.test(name)) {
          res.statusCode = 400;
          res.end('bad request');
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          const dir = resolve(import.meta.dirname, 'docs/screenshots');
          mkdirSync(dir, { recursive: true });
          writeFileSync(resolve(dir, `${name}.png`), Buffer.concat(chunks));
          res.end('ok');
        });
      });
    },
  };
}

// Static build for GitHub Pages: relative base so it works under /<repo>/.
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [screenshotSink()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        preview: resolve(import.meta.dirname, 'livery-preview.html'),
        track: resolve(import.meta.dirname, 'track-preview.html'),
        race: resolve(import.meta.dirname, 'race.html'),
      },
    },
  },
});
