import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname;

/** Content script: one self-contained IIFE, appended to the existing dist. */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(root, 'dist'),
    emptyOutDir: false,
    sourcemap: false,
    lib: {
      entry: resolve(root, 'src/content/content.ts'),
      formats: ['iife'],
      name: 'QuizPilotContent',
      fileName: () => 'content/content.js',
    },
  },
});
