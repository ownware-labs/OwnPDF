import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { pdfjsFiles, serviceWorker } from './build/offline.ts';

export default defineConfig({
  // Relative addresses, so the app works in any folder of any static host.
  base: './',
  plugins: [react(), pdfjsFiles(), serviceWorker()],
  worker: { format: 'es' },
  build: { target: 'es2023', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, modulePreload: { polyfill: false } },
  server: { port: 5230, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5231, strictPort: true, host: '127.0.0.1' },
});
