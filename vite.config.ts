import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { passOnWorker, withoutOffice } from './build/android.ts';
import { pdfjsFiles, serviceWorker } from './build/offline.ts';

// The Office tools need these. On a host that cannot send them, the service worker adds them.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' };

// "--mode android" makes the page of the Android app, see android/.
export default defineConfig(({ mode }) => ({
  // Relative addresses, so the app works in any folder of any static host.
  base: './',
  plugins: [react(), pdfjsFiles(), mode === 'android' ? [withoutOffice(), passOnWorker()] : serviceWorker()],
  worker: { format: 'es' },
  build: { outDir: mode === 'android' ? 'dist-android' : 'dist', target: 'es2023', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, modulePreload: { polyfill: false } },
  server: { port: 5232, strictPort: true, host: '127.0.0.1', headers },
  preview: { port: 5231, strictPort: true, host: '127.0.0.1', headers },
}));
