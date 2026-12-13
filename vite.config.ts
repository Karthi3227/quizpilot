import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const root = import.meta.dirname;

/** Copies the root manifest.json into dist so it is the single source of truth. */
function emitManifest(): Plugin {
  return {
    name: 'quizpilot-emit-manifest',
    buildStart() {
      this.addWatchFile(resolve(root, 'manifest.json'));
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: readFileSync(resolve(root, 'manifest.json'), 'utf8'),
      });
    },
  };
}

/**
 * Builds the extension pages (popup, side panel) and the module service worker.
 * The content script is built separately (vite.content.config.ts) because
 * injected scripts must be a single file without ES imports.
 */
export default defineConfig({
  root: resolve(root, 'src'),
  publicDir: resolve(root, 'public'),
  plugins: [react(), tailwindcss(), emitManifest()],
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    rolldownOptions: {
      input: {
        popup: resolve(root, 'src/popup/index.html'),
        sidepanel: resolve(root, 'src/sidepanel/index.html'),
        'service-worker': resolve(root, 'src/background/service-worker.ts'),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'service-worker'
            ? 'background/service-worker.js'
            : 'assets/[name]-[hash].js',
      },
    },
  },
});
