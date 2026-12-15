import { resolve } from 'node:path';
import { defineConfig } from 'vite';

/** Local quiz simulator. Served only in development, never part of dist/. */
export default defineConfig({
  root: resolve(import.meta.dirname, 'simulator'),
  cacheDir: resolve(import.meta.dirname, 'node_modules/.vite-simulator'),
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
});
